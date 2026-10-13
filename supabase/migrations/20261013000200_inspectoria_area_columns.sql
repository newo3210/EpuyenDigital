-- Inspectoría area columns (design D2/D3/D6/D10): area_id on line-scoped tables with
-- consistency triggers, message origin/delivery checks, line observability, hashed webhook
-- secrets, worker heartbeats, append-only bot config events, and list-page indexes.

-- ---------------------------------------------------------------------------
-- WhatsApp lines - owning area (same org) plus connection/webhook observability
-- ---------------------------------------------------------------------------
alter table public.whatsapp_lines
  add column area_id uuid not null,
  add column connection_state text not null default 'unknown'
    check (connection_state in ('connected', 'connecting', 'disconnected', 'unknown')),
  add column connection_checked_at timestamptz,
  add column last_webhook_at timestamptz,
  add column last_webhook_rejected_at timestamptz,
  add column last_webhook_rejected_code text
    check (last_webhook_rejected_code is null or last_webhook_rejected_code ~ '^[A-Z_]{1,64}$'),
  add constraint whatsapp_lines_area_org_fkey foreign key (area_id, org_id)
    references public.areas (id, org_id);

create index whatsapp_lines_area_idx on public.whatsapp_lines (area_id);

-- ---------------------------------------------------------------------------
-- Line secrets - SHA-256 hex hashes only; previous hash valid until its expiry
-- ---------------------------------------------------------------------------
alter table public.whatsapp_line_secrets
  drop column webhook_secret,
  add column webhook_secret_hash text
    check (webhook_secret_hash is null or webhook_secret_hash ~ '^[0-9a-f]{64}$'),
  add column previous_secret_hash text
    check (previous_secret_hash is null or previous_secret_hash ~ '^[0-9a-f]{64}$'),
  add column previous_secret_expires_at timestamptz,
  add constraint whatsapp_line_secrets_previous_pair
    check ((previous_secret_hash is null) = (previous_secret_expires_at is null));

-- ---------------------------------------------------------------------------
-- Org settings - last admin who changed them
-- ---------------------------------------------------------------------------
alter table public.org_settings
  add column updated_by uuid references public.profiles (id) on delete set null;

-- ---------------------------------------------------------------------------
-- Area columns - not null where the line defines the area; animals/photos tightened in registration wiring
-- ---------------------------------------------------------------------------
alter table public.messages
  add column area_id uuid not null,
  add constraint messages_area_org_fkey foreign key (area_id, org_id)
    references public.areas (id, org_id);

alter table public.registration_sessions
  add column area_id uuid not null,
  add constraint registration_sessions_area_org_fkey foreign key (area_id, org_id)
    references public.areas (id, org_id);

alter table public.animals
  add column area_id uuid,
  add constraint animals_area_org_fkey foreign key (area_id, org_id)
    references public.areas (id, org_id);

alter table public.animal_photos
  add column area_id uuid,
  add constraint animal_photos_area_org_fkey foreign key (area_id, org_id)
    references public.areas (id, org_id);

alter table public.jobs
  add column area_id uuid,
  add constraint jobs_area_org_fkey foreign key (area_id, org_id)
    references public.areas (id, org_id);

-- ---------------------------------------------------------------------------
-- Messages - origin, delivery status, redacted error code, WhatsApp push name (raw stays hidden)
-- ---------------------------------------------------------------------------
alter table public.messages
  add column origin text,
  add column error_code text
    check (error_code is null or char_length(error_code) <= 64),
  add column push_name text
    check (push_name is null or char_length(push_name) <= 100),
  add constraint messages_delivery_status_check
    check (
      delivery_status is null
      or (direction = 'outbound' and delivery_status in ('sent', 'simulated', 'blocked', 'failed'))
    ),
  add constraint messages_origin_direction_check
    check (
      (direction = 'inbound' and origin = 'citizen')
      or (direction = 'outbound' and origin in ('bot', 'handset'))
    );

-- ---------------------------------------------------------------------------
-- Jobs - known job types only (analyze_traits removed with vision, design D17)
-- ---------------------------------------------------------------------------
alter table public.jobs
  add constraint jobs_job_type_check
    check (job_type in ('process_inbound', 'download_media', 'send_outbound', 'complete_registration'));

-- ---------------------------------------------------------------------------
-- Consistency triggers - area_id follows the line (or animal); a different value is rejected
-- ---------------------------------------------------------------------------
create function public.area_matches_line()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_line_area uuid;
begin
  select l.area_id into v_line_area from public.whatsapp_lines l where l.id = new.line_id;

  if new.area_id is null then
    new.area_id := v_line_area;
  elsif new.area_id is distinct from v_line_area then
    raise exception 'AREA_LINE_MISMATCH' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

create trigger messages_area_matches_line
  before insert or update of line_id, area_id on public.messages
  for each row execute function public.area_matches_line();

create trigger registration_sessions_area_matches_line
  before insert or update of line_id, area_id on public.registration_sessions
  for each row execute function public.area_matches_line();

-- Photo area follows its animal.
create function public.animal_photos_area_matches_animal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_animal_area uuid;
begin
  select a.area_id into v_animal_area from public.animals a where a.id = new.animal_id;

  if new.area_id is null then
    new.area_id := v_animal_area;
  elsif new.area_id is distinct from v_animal_area then
    raise exception 'AREA_ANIMAL_MISMATCH' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

create trigger animal_photos_area_matches_animal
  before insert or update of animal_id, area_id on public.animal_photos
  for each row execute function public.animal_photos_area_matches_animal();

-- Message origin default - inbound rows come from citizens, outbound rows from the bot.
create function public.messages_default_origin()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.origin is null then
    new.origin := case new.direction when 'inbound' then 'citizen' else 'bot' end;
  end if;
  return new;
end;
$$;

create trigger messages_default_origin
  before insert on public.messages
  for each row execute function public.messages_default_origin();

alter table public.messages alter column origin set not null;

revoke execute on function public.area_matches_line() from public, anon, authenticated;
revoke execute on function public.animal_photos_area_matches_animal() from public, anon, authenticated;
revoke execute on function public.messages_default_origin() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Worker heartbeats - one row per worker process, refreshed by the service role
-- ---------------------------------------------------------------------------
create table public.worker_heartbeats (
  org_id uuid not null references public.organizations (id) on delete cascade,
  worker_id text not null check (char_length(worker_id) between 1 and 120),
  version text not null default 'unknown' check (char_length(version) between 1 and 64),
  started_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  primary key (org_id, worker_id)
);

create index worker_heartbeats_org_seen_idx on public.worker_heartbeats (org_id, last_seen_at desc);

-- ---------------------------------------------------------------------------
-- Bot config events - append-only audit of panel operations
-- ---------------------------------------------------------------------------
create table public.bot_config_events (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  area_id uuid,
  actor_id uuid references public.profiles (id) on delete set null,
  event_type text not null
    check (event_type in ('send_mode_changed', 'webhook_secret_rotated', 'job_retried', 'session_reset')),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint bot_config_events_area_org_fkey foreign key (area_id, org_id)
    references public.areas (id, org_id) on delete cascade
);

create index bot_config_events_org_created_idx on public.bot_config_events (org_id, created_at desc);
create index bot_config_events_area_created_idx on public.bot_config_events (area_id, created_at desc);

-- Append-only guard - invoker rights so current_user is the real caller; only the table owner may change rows.
create function public.bot_config_events_append_only()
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

create trigger bot_config_events_append_only
  before update or delete on public.bot_config_events
  for each row execute function public.bot_config_events_append_only();

revoke execute on function public.bot_config_events_append_only() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- List-page indexes - area-scoped panel queries
-- ---------------------------------------------------------------------------
create index messages_area_thread_idx
  on public.messages (area_id, line_id, phone_normalized, created_at desc);
create index animals_area_created_idx on public.animals (area_id, created_at desc);
create index jobs_area_status_updated_idx on public.jobs (area_id, status, updated_at desc);
create index registration_sessions_area_step_idx
  on public.registration_sessions (area_id, step, updated_at);
