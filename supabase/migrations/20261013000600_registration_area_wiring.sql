-- Registration area wiring (design D2/D3, spec areas-membership + pet-registration-conversation):
-- completion functions carry the line's area, link the citizen to that area once, and record
-- the privacy notice version sent at completion. Functions are rebuilt with search_path = ''.

-- ---------------------------------------------------------------------------
-- complete_animal_registration - new required p_area_id; old signature dropped
-- ---------------------------------------------------------------------------
drop function public.complete_animal_registration(
  uuid, uuid, text, text, text, text, text, text, text, text, text, numeric, numeric, text
);

create function public.complete_animal_registration(
  p_org_id uuid,
  p_citizen_id uuid,
  p_area_id uuid,
  p_name text,
  p_species text,
  p_sex text,
  p_breed_color text,
  p_size text,
  p_age_stage text,
  p_sterilized text,
  p_rabies_status text,
  p_microchip text default null,
  p_latitude numeric default null,
  p_longitude numeric default null,
  p_neighborhood text default null
)
returns table (
  animal_id uuid,
  municipal_id text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_year int;
  v_seq int;
  v_code text;
  v_municipal_id text;
  v_animal_id uuid;
  v_norm text;
begin
  if p_species not in ('dog', 'cat', 'other') then
    raise exception 'INVALID_SPECIES';
  end if;

  v_year := extract(year from (now() at time zone 'America/Argentina/Buenos_Aires'))::int;
  v_norm := upper(regexp_replace(coalesce(p_neighborhood, ''), '[^A-Za-z0-9]', '', 'g'));

  select nc.code into v_code
  from public.neighborhood_codes nc
  where nc.org_id = p_org_id
    and (
      nc.neighborhood_normalized = lower(trim(coalesce(p_neighborhood, '')))
      or nc.code = left(v_norm, 4)
    )
  limit 1;

  if v_code is null then
    v_code := 'EPU';
  end if;

  insert into public.animal_id_counters (org_id, year, last_seq)
  values (p_org_id, v_year, 0)
  on conflict (org_id, year) do nothing;

  select c.last_seq into v_seq
  from public.animal_id_counters c
  where c.org_id = p_org_id and c.year = v_year
  for update;

  v_seq := v_seq + 1;

  update public.animal_id_counters c
  set last_seq = v_seq
  where c.org_id = p_org_id and c.year = v_year;

  v_municipal_id := v_code || '-' || v_year::text || '-' || lpad(v_seq::text, 5, '0');

  insert into public.animals (
    org_id, area_id, citizen_id, name, species, sex, breed_color, size, age_stage,
    sterilized, rabies_status, microchip, municipal_id, latitude, longitude, status
  ) values (
    p_org_id, p_area_id, p_citizen_id, p_name, p_species, p_sex, p_breed_color, p_size, p_age_stage,
    p_sterilized, p_rabies_status, p_microchip, v_municipal_id, p_latitude, p_longitude, 'active'
  )
  returning id into v_animal_id;

  -- Citizen-area link (once) and privacy notice version sent with the confirmation.
  insert into public.citizen_areas (citizen_id, area_id, org_id)
  values (p_citizen_id, p_area_id, p_org_id)
  on conflict (citizen_id, area_id) do nothing;

  update public.citizens c
  set privacy_notice_version = coalesce(
    (select s.privacy_notice_version from public.org_settings s where s.org_id = p_org_id),
    'v1'
  )
  where c.id = p_citizen_id;

  animal_id := v_animal_id;
  municipal_id := v_municipal_id;
  return next;
end;
$$;

revoke all on function public.complete_animal_registration(
  uuid, uuid, uuid, text, text, text, text, text, text, text, text, text, numeric, numeric, text
) from public, anon, authenticated;
grant execute on function public.complete_animal_registration(
  uuid, uuid, uuid, text, text, text, text, text, text, text, text, text, numeric, numeric, text
) to service_role;

-- ---------------------------------------------------------------------------
-- upsert_registration_session - area follows the line (trigger); citizen linked on first contact
-- ---------------------------------------------------------------------------
create or replace function public.upsert_registration_session(
  p_id uuid,
  p_org_id uuid,
  p_line_id uuid,
  p_phone text,
  p_step text,
  p_payload jsonb,
  p_expires_at timestamptz
)
returns public.registration_sessions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.registration_sessions;
  v_citizen uuid;
begin
  perform pg_advisory_xact_lock(hashtext(p_line_id::text || ':' || p_phone));

  select * into v_row
  from public.registration_sessions rs
  where rs.line_id = p_line_id and rs.phone_normalized = p_phone
  for update;

  if found then
    update public.registration_sessions rs
    set step = p_step,
        payload = p_payload,
        expires_at = p_expires_at,
        lock_version = rs.lock_version + 1
    where rs.id = v_row.id
    returning * into v_row;
  else
    insert into public.registration_sessions (
      id, org_id, line_id, phone_normalized, step, payload, expires_at
    ) values (
      coalesce(p_id, gen_random_uuid()),
      p_org_id, p_line_id, p_phone, p_step, p_payload, p_expires_at
    )
    returning * into v_row;
  end if;

  v_citizen := nullif(p_payload ->> 'citizenId', '')::uuid;
  if v_citizen is not null then
    insert into public.citizen_areas (citizen_id, area_id, org_id)
    values (v_citizen, v_row.area_id, v_row.org_id)
    on conflict (citizen_id, area_id) do nothing;
  end if;

  return v_row;
end;
$$;

revoke all on function public.upsert_registration_session(
  uuid, uuid, uuid, text, text, jsonb, timestamptz
) from public, anon, authenticated;
grant execute on function public.upsert_registration_session(
  uuid, uuid, uuid, text, text, jsonb, timestamptz
) to service_role;

-- ---------------------------------------------------------------------------
-- finalize_registration_completion - passes the session area; photos inherit it from the animal
-- ---------------------------------------------------------------------------
create or replace function public.finalize_registration_completion(
  p_session_id uuid,
  p_citizen_id uuid,
  p_payload jsonb,
  p_photos jsonb default '[]'::jsonb
)
returns table (
  animal_id uuid,
  municipal_id text,
  already_done boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.registration_sessions%rowtype;
  v_existing text;
  v_animal_id uuid;
  v_municipal_id text;
  v_photo jsonb;
  v_line uuid;
  v_phone text;
begin
  select rs.line_id, rs.phone_normalized into v_line, v_phone
  from public.registration_sessions rs
  where rs.id = p_session_id;

  if v_line is null then
    raise exception 'SESSION_NOT_FOUND';
  end if;

  perform pg_advisory_xact_lock(hashtext(v_line::text || ':' || v_phone));

  select * into v_session
  from public.registration_sessions rs
  where rs.id = p_session_id
  for update;

  if not found then
    raise exception 'SESSION_NOT_FOUND';
  end if;

  v_existing := v_session.payload ->> 'completedAnimalId';
  if v_existing is not null and length(v_existing) > 0 then
    animal_id := v_existing::uuid;
    municipal_id := coalesce(v_session.payload ->> 'completedMunicipalId', '');
    already_done := true;
    return next;
    return;
  end if;

  select c.animal_id, c.municipal_id
  into v_animal_id, v_municipal_id
  from public.complete_animal_registration(
    v_session.org_id,
    p_citizen_id,
    v_session.area_id,
    p_payload ->> 'animalName',
    p_payload ->> 'species',
    p_payload ->> 'sex',
    p_payload ->> 'breedColor',
    p_payload ->> 'size',
    p_payload ->> 'ageStage',
    p_payload ->> 'sterilized',
    p_payload ->> 'rabiesStatus',
    p_payload ->> 'microchip',
    nullif(p_payload ->> 'latitude', '')::numeric,
    nullif(p_payload ->> 'longitude', '')::numeric,
    p_payload ->> 'neighborhood'
  ) as c;

  for v_photo in select * from jsonb_array_elements(coalesce(p_photos, '[]'::jsonb))
  loop
    insert into public.animal_photos (
      org_id, animal_id, kind, storage_path, message_id
    ) values (
      v_session.org_id,
      v_animal_id,
      coalesce(v_photo ->> 'kind', 'animal'),
      v_photo ->> 'storage_path',
      nullif(v_photo ->> 'message_id', '')::uuid
    );
  end loop;

  update public.registration_sessions rs
  set
    step = 'done',
    payload = coalesce(p_payload, v_session.payload) || jsonb_build_object(
      'completedAnimalId', v_animal_id::text,
      'completedMunicipalId', v_municipal_id,
      'citizenId', p_citizen_id::text
    ),
    lock_version = rs.lock_version + 1,
    processing_owner = null,
    processing_until = null
  where rs.id = p_session_id;

  animal_id := v_animal_id;
  municipal_id := v_municipal_id;
  already_done := false;
  return next;
end;
$$;

revoke all on function public.finalize_registration_completion(uuid, uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.finalize_registration_completion(uuid, uuid, jsonb, jsonb) to service_role;

-- ---------------------------------------------------------------------------
-- Area columns tightened now that every writer sets them
-- ---------------------------------------------------------------------------
alter table public.animals alter column area_id set not null;
alter table public.animal_photos alter column area_id set not null;
