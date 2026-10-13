-- Inspectoría RLS (design D4): area members read their areas, admins read the whole org,
-- clients never write these tables (service role and SQL functions only). Sensitive columns
-- (messages.raw, jobs.payload) and line secrets are not granted to any client role.

-- ---------------------------------------------------------------------------
-- Grants - reset to nothing for client roles, then grant read access table by table
-- ---------------------------------------------------------------------------
revoke all on
  public.org_settings,
  public.whatsapp_lines,
  public.whatsapp_line_secrets,
  public.citizens,
  public.citizen_phones,
  public.citizen_areas,
  public.animals,
  public.animal_photos,
  public.neighborhood_codes,
  public.animal_id_counters,
  public.registration_sessions,
  public.messages,
  public.jobs,
  public.worker_heartbeats,
  public.bot_config_events
from anon, authenticated;

grant select on
  public.org_settings,
  public.whatsapp_lines,
  public.citizens,
  public.citizen_phones,
  public.citizen_areas,
  public.animals,
  public.animal_photos,
  public.registration_sessions,
  public.worker_heartbeats,
  public.bot_config_events
to authenticated;

-- Column grants - every column except the raw Evolution payload / job payload.
grant select (
  id, org_id, line_id, area_id, external_id, direction, phone_normalized, kind, body,
  media_url, media_mime, storage_path, latitude, longitude, delivery_status, origin,
  error_code, push_name, created_at
) on public.messages to authenticated;

grant select (
  id, org_id, area_id, job_type, status, attempts, max_attempts, available_at, locked_at,
  error, created_at, updated_at
) on public.jobs to authenticated;

alter table public.worker_heartbeats enable row level security;
alter table public.bot_config_events enable row level security;

-- ---------------------------------------------------------------------------
-- Org-level reads - settings and worker heartbeats of the caller's organization
-- ---------------------------------------------------------------------------
create policy org_settings_select on public.org_settings
  for select to authenticated
  using (org_id = public.current_org_id());

create policy worker_heartbeats_select on public.worker_heartbeats
  for select to authenticated
  using (org_id = public.current_org_id());

-- ---------------------------------------------------------------------------
-- Area-scoped reads - rows whose area is one of the caller's areas (admins: all org areas)
-- ---------------------------------------------------------------------------
create policy whatsapp_lines_select on public.whatsapp_lines
  for select to authenticated
  using (area_id in (select public.current_area_ids()));

create policy citizen_areas_select on public.citizen_areas
  for select to authenticated
  using (area_id in (select public.current_area_ids()));

create policy animals_select on public.animals
  for select to authenticated
  using (area_id in (select public.current_area_ids()));

create policy animal_photos_select on public.animal_photos
  for select to authenticated
  using (area_id in (select public.current_area_ids()));

create policy registration_sessions_select on public.registration_sessions
  for select to authenticated
  using (area_id in (select public.current_area_ids()));

create policy messages_select on public.messages
  for select to authenticated
  using (area_id in (select public.current_area_ids()));

create policy jobs_select on public.jobs
  for select to authenticated
  using (
    area_id in (select public.current_area_ids())
    or (
      area_id is null
      and org_id = public.current_org_id()
      and public.current_user_role() = 'admin'
    )
  );

-- ---------------------------------------------------------------------------
-- Citizens - org-wide records: admins see all, members see citizens linked to their areas
-- ---------------------------------------------------------------------------
create policy citizens_select on public.citizens
  for select to authenticated
  using (
    org_id = public.current_org_id()
    and (
      public.current_user_role() = 'admin'
      or exists (
        select 1 from public.citizen_areas ca
        where ca.citizen_id = citizens.id
          and ca.area_id in (select public.current_area_ids())
      )
    )
  );

create policy citizen_phones_select on public.citizen_phones
  for select to authenticated
  using (
    org_id = public.current_org_id()
    and (
      public.current_user_role() = 'admin'
      or exists (
        select 1 from public.citizen_areas ca
        where ca.citizen_id = citizen_phones.citizen_id
          and ca.area_id in (select public.current_area_ids())
      )
    )
  );

-- ---------------------------------------------------------------------------
-- Bot config events - admins of the org, or leads of the event's area
-- ---------------------------------------------------------------------------
create policy bot_config_events_select on public.bot_config_events
  for select to authenticated
  using (
    org_id = public.current_org_id()
    and (
      public.current_user_role() = 'admin'
      or (area_id is not null and public.is_area_lead(area_id))
    )
  );
