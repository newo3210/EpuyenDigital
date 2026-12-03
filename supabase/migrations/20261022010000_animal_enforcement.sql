-- Animal enforcement (inspectoria-pet-enforcement): attention calls, infractions,
-- rabies cards, persisted counters, deceased status. DB owns every transition.

-- ---------------------------------------------------------------------------
-- animals - deceased status, death stamp, registered counters, last rabies date
-- ---------------------------------------------------------------------------
alter table public.animals
  drop constraint if exists animals_status_check;

alter table public.animals
  add constraint animals_status_check
  check (status in ('active', 'inactive', 'deceased'));

alter table public.animals
  add column deceased_on date,
  add column deceased_recorded_at timestamptz,
  add column deceased_recorded_by uuid references public.profiles(id),
  add column attention_call_count int not null default 0,
  add column infraction_count int not null default 0,
  add column last_rabies_on date;

alter table public.animals
  add constraint animals_deceased_on_consistency
  check ((status = 'deceased') = (deceased_on is not null));

alter table public.animals
  add constraint animals_attention_call_count_nonneg check (attention_call_count >= 0);

alter table public.animals
  add constraint animals_infraction_count_nonneg check (infraction_count >= 0);

-- ---------------------------------------------------------------------------
-- Event tables
-- ---------------------------------------------------------------------------
create table public.animal_attention_calls (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  area_id uuid not null references public.areas(id),
  animal_id uuid not null references public.animals(id) on delete cascade,
  citizen_id uuid not null references public.citizens(id),
  recorded_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  voided_at timestamptz,
  voided_by uuid references public.profiles(id),
  void_reason text,
  constraint animal_attention_calls_void_consistency check (
    (voided_at is null and voided_by is null and void_reason is null)
    or (
      voided_at is not null
      and voided_by is not null
      and char_length(btrim(void_reason)) between 2 and 200
    )
  )
);

create index animal_attention_calls_animal_idx
  on public.animal_attention_calls (animal_id, created_at desc);

create table public.animal_infractions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  area_id uuid not null references public.areas(id),
  animal_id uuid not null references public.animals(id) on delete cascade,
  citizen_id uuid not null references public.citizens(id),
  storage_path text not null,
  mime_type text not null
    check (mime_type in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  original_filename text not null,
  recorded_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create index animal_infractions_animal_idx
  on public.animal_infractions (animal_id, created_at desc);

create table public.animal_rabies_records (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  area_id uuid not null references public.areas(id),
  animal_id uuid not null references public.animals(id) on delete cascade,
  citizen_id uuid not null references public.citizens(id),
  storage_path text not null,
  mime_type text not null
    check (mime_type in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  original_filename text not null,
  vaccinated_on date not null,
  recorded_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create index animal_rabies_records_animal_idx
  on public.animal_rabies_records (animal_id, vaccinated_on desc);

-- Append-only guard - only the table owner (security definer functions) may update/delete.
create function public.enforcement_events_append_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user is distinct from (
    select pg_catalog.pg_get_userbyid(c.relowner) from pg_catalog.pg_class c where c.oid = tg_relid
  ) then
    raise exception 'APPEND_ONLY' using errcode = 'P0001';
  end if;
  return coalesce(new, old);
end;
$$;

create trigger animal_attention_calls_append_only
  before update or delete on public.animal_attention_calls
  for each row execute function public.enforcement_events_append_only();

create trigger animal_infractions_append_only
  before update or delete on public.animal_infractions
  for each row execute function public.enforcement_events_append_only();

create trigger animal_rabies_records_append_only
  before update or delete on public.animal_rabies_records
  for each row execute function public.enforcement_events_append_only();

revoke execute on function public.enforcement_events_append_only() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- RLS + grants - area members read; clients never write
-- ---------------------------------------------------------------------------
revoke all on
  public.animal_attention_calls,
  public.animal_infractions,
  public.animal_rabies_records
from anon, authenticated;

grant select on
  public.animal_attention_calls,
  public.animal_infractions,
  public.animal_rabies_records
to authenticated;

alter table public.animal_attention_calls enable row level security;
alter table public.animal_infractions enable row level security;
alter table public.animal_rabies_records enable row level security;

create policy animal_attention_calls_select on public.animal_attention_calls
  for select to authenticated
  using (area_id in (select public.current_area_ids()));

create policy animal_infractions_select on public.animal_infractions
  for select to authenticated
  using (area_id in (select public.current_area_ids()));

create policy animal_rabies_records_select on public.animal_rabies_records
  for select to authenticated
  using (area_id in (select public.current_area_ids()));

-- ---------------------------------------------------------------------------
-- lock_area_animal - membership + FOR UPDATE; not granted to clients
-- ---------------------------------------------------------------------------
create function public.lock_area_animal(p_animal_id uuid)
returns public.animals
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid := public.current_org_id();
  v_animal public.animals%rowtype;
begin
  if v_org is null or auth.uid() is null then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;

  select * into v_animal
  from public.animals a
  where a.id = p_animal_id and a.org_id = v_org
  for update;

  if not found then
    raise exception 'ANIMAL_NOT_FOUND' using errcode = 'P0001';
  end if;

  if not public.is_area_member(v_animal.area_id) then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;

  return v_animal;
end;
$$;

revoke all on function public.lock_area_animal(uuid) from public, anon, authenticated;
grant execute on function public.lock_area_animal(uuid) to postgres;

-- org_today - calendar date in the organization timezone
create function public.org_today(p_org_id uuid)
returns date
language sql
stable
security definer
set search_path = ''
as $$
  select (timezone(coalesce(o.timezone, 'America/Argentina/Buenos_Aires'), now()))::date
  from public.organizations o
  where o.id = p_org_id
$$;

revoke all on function public.org_today(uuid) from public, anon, authenticated;
grant execute on function public.org_today(uuid) to postgres;

-- ---------------------------------------------------------------------------
-- record_animal_attention_call
-- ---------------------------------------------------------------------------
create function public.record_animal_attention_call(p_animal_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_animal public.animals%rowtype;
  v_id uuid;
begin
  v_animal := public.lock_area_animal(p_animal_id);

  if v_animal.status = 'deceased' then
    raise exception 'ANIMAL_DECEASED' using errcode = 'P0001';
  end if;

  insert into public.animal_attention_calls (
    org_id, area_id, animal_id, citizen_id, recorded_by
  ) values (
    v_animal.org_id, v_animal.area_id, v_animal.id, v_animal.citizen_id, auth.uid()
  )
  returning id into v_id;

  update public.animals
  set attention_call_count = attention_call_count + 1
  where id = v_animal.id;

  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- void_animal_attention_call - org admin only
-- ---------------------------------------------------------------------------
create function public.void_animal_attention_call(p_call_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid := public.current_org_id();
  v_call public.animal_attention_calls%rowtype;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  if v_org is null or public.current_user_role() is distinct from 'admin' then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;

  if char_length(v_reason) < 2 or char_length(v_reason) > 200 then
    raise exception 'INVALID_REASON' using errcode = 'P0001';
  end if;

  select * into v_call
  from public.animal_attention_calls c
  where c.id = p_call_id and c.org_id = v_org
  for update;

  if not found then
    raise exception 'CALL_NOT_FOUND' using errcode = 'P0001';
  end if;

  if v_call.voided_at is not null then
    raise exception 'ALREADY_VOIDED' using errcode = 'P0001';
  end if;

  update public.animal_attention_calls
  set voided_at = now(), voided_by = auth.uid(), void_reason = v_reason
  where id = v_call.id;

  update public.animals
  set attention_call_count = greatest(attention_call_count - 1, 0)
  where id = v_call.animal_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- record_animal_infraction
-- ---------------------------------------------------------------------------
create function public.record_animal_infraction(
  p_animal_id uuid,
  p_storage_path text,
  p_mime_type text,
  p_original_filename text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_animal public.animals%rowtype;
  v_id uuid;
  v_prefix text;
  v_name text := btrim(coalesce(p_original_filename, ''));
begin
  v_animal := public.lock_area_animal(p_animal_id);

  if v_animal.status = 'deceased' then
    raise exception 'ANIMAL_DECEASED' using errcode = 'P0001';
  end if;

  if p_mime_type is null
     or p_mime_type not in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf') then
    raise exception 'INVALID_FILE' using errcode = 'P0001';
  end if;

  if char_length(v_name) < 1 or char_length(v_name) > 80 or v_name like '%/%' or v_name like '%\%' then
    raise exception 'INVALID_FILE' using errcode = 'P0001';
  end if;

  v_prefix := v_animal.org_id::text || '/' || v_animal.area_id::text || '/' || v_animal.id::text || '/infraction/';
  if p_storage_path is null or position(v_prefix in p_storage_path) <> 1 then
    raise exception 'INVALID_FILE' using errcode = 'P0001';
  end if;

  insert into public.animal_infractions (
    org_id, area_id, animal_id, citizen_id, storage_path, mime_type, original_filename, recorded_by
  ) values (
    v_animal.org_id, v_animal.area_id, v_animal.id, v_animal.citizen_id,
    p_storage_path, p_mime_type, v_name, auth.uid()
  )
  returning id into v_id;

  update public.animals
  set infraction_count = infraction_count + 1
  where id = v_animal.id;

  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- record_animal_rabies
-- ---------------------------------------------------------------------------
create function public.record_animal_rabies(
  p_animal_id uuid,
  p_storage_path text,
  p_mime_type text,
  p_original_filename text,
  p_vaccinated_on date
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_animal public.animals%rowtype;
  v_id uuid;
  v_prefix text;
  v_name text := btrim(coalesce(p_original_filename, ''));
  v_today date;
begin
  v_animal := public.lock_area_animal(p_animal_id);

  if v_animal.status = 'deceased' then
    raise exception 'ANIMAL_DECEASED' using errcode = 'P0001';
  end if;

  v_today := public.org_today(v_animal.org_id);
  if p_vaccinated_on is null
     or p_vaccinated_on > v_today
     or p_vaccinated_on < (v_today - 7300) then
    raise exception 'INVALID_DATE' using errcode = 'P0001';
  end if;

  if p_mime_type is null
     or p_mime_type not in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf') then
    raise exception 'INVALID_FILE' using errcode = 'P0001';
  end if;

  if char_length(v_name) < 1 or char_length(v_name) > 80 or v_name like '%/%' or v_name like '%\%' then
    raise exception 'INVALID_FILE' using errcode = 'P0001';
  end if;

  v_prefix := v_animal.org_id::text || '/' || v_animal.area_id::text || '/' || v_animal.id::text || '/rabies/';
  if p_storage_path is null or position(v_prefix in p_storage_path) <> 1 then
    raise exception 'INVALID_FILE' using errcode = 'P0001';
  end if;

  insert into public.animal_rabies_records (
    org_id, area_id, animal_id, citizen_id, storage_path, mime_type, original_filename, vaccinated_on, recorded_by
  ) values (
    v_animal.org_id, v_animal.area_id, v_animal.id, v_animal.citizen_id,
    p_storage_path, p_mime_type, v_name, p_vaccinated_on, auth.uid()
  )
  returning id into v_id;

  update public.animals
  set last_rabies_on = case
        when last_rabies_on is null or p_vaccinated_on > last_rabies_on then p_vaccinated_on
        else last_rabies_on
      end,
      rabies_status = 'up_to_date'
  where id = v_animal.id;

  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- mark_animal_deceased
-- ---------------------------------------------------------------------------
create function public.mark_animal_deceased(
  p_animal_id uuid,
  p_deceased_on date,
  p_expected_status text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_animal public.animals%rowtype;
  v_today date;
begin
  v_animal := public.lock_area_animal(p_animal_id);

  if v_animal.status = 'deceased' then
    raise exception 'ALREADY_DECEASED' using errcode = 'P0001';
  end if;

  if v_animal.status is distinct from 'active' then
    raise exception 'NOT_ACTIVE' using errcode = 'P0001';
  end if;

  if p_expected_status is distinct from v_animal.status then
    raise exception 'STALE_STATUS' using errcode = 'P0001';
  end if;

  v_today := public.org_today(v_animal.org_id);
  if p_deceased_on is null
     or p_deceased_on > v_today
     or p_deceased_on < (v_today - 14610) then
    raise exception 'INVALID_DATE' using errcode = 'P0001';
  end if;

  update public.animals
  set status = 'deceased',
      deceased_on = p_deceased_on,
      deceased_recorded_at = now(),
      deceased_recorded_by = auth.uid()
  where id = v_animal.id;
end;
$$;

revoke all on function public.record_animal_attention_call(uuid) from public, anon;
revoke all on function public.void_animal_attention_call(uuid, text) from public, anon;
revoke all on function public.record_animal_infraction(uuid, text, text, text) from public, anon;
revoke all on function public.record_animal_rabies(uuid, text, text, text, date) from public, anon;
revoke all on function public.mark_animal_deceased(uuid, date, text) from public, anon;

grant execute on function public.record_animal_attention_call(uuid) to authenticated;
grant execute on function public.void_animal_attention_call(uuid, text) to authenticated;
grant execute on function public.record_animal_infraction(uuid, text, text, text) to authenticated;
grant execute on function public.record_animal_rabies(uuid, text, text, text, date) to authenticated;
grant execute on function public.mark_animal_deceased(uuid, date, text) to authenticated;
