-- Bot operations functions (design D5, spec bot-operations-panel). Panel RPCs are security
-- definer: they check org/role/area, lock the row, verify the expected state and append a
-- bot_config_events row in the same transaction. Read models are invoker (RLS filters).
-- Service-role helpers back the webhook and the worker.

-- ---------------------------------------------------------------------------
-- set_bot_send_mode - admin-only emergency switch between production and dry_run
-- ---------------------------------------------------------------------------
create function public.set_bot_send_mode(p_send_mode text, p_expected_updated_at timestamptz)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid := public.current_org_id();
  v_settings public.org_settings%rowtype;
  v_from text;
  v_updated_at timestamptz;
begin
  if v_org is null or public.current_user_role() is distinct from 'admin' then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;

  if p_send_mode is null or p_send_mode not in ('production', 'dry_run') then
    raise exception 'INVALID_SEND_MODE' using errcode = 'P0001';
  end if;

  select * into v_settings from public.org_settings s where s.org_id = v_org for update;

  if not found then
    if p_expected_updated_at is not null then
      raise exception 'STALE_SETTINGS' using errcode = 'P0001';
    end if;
    v_from := 'dry_run';
    insert into public.org_settings (org_id, send_mode, updated_by)
    values (v_org, p_send_mode, auth.uid())
    returning updated_at into v_updated_at;
  else
    if v_settings.updated_at is distinct from p_expected_updated_at then
      raise exception 'STALE_SETTINGS' using errcode = 'P0001';
    end if;
    v_from := v_settings.send_mode;
    update public.org_settings s
    set send_mode = p_send_mode, updated_by = auth.uid()
    where s.org_id = v_org
    returning s.updated_at into v_updated_at;
  end if;

  insert into public.bot_config_events (org_id, area_id, actor_id, event_type, details)
  values (v_org, null, auth.uid(), 'send_mode_changed', jsonb_build_object('from', v_from, 'to', p_send_mode));

  return v_updated_at;
end;
$$;

-- ---------------------------------------------------------------------------
-- rotate_line_webhook_secret - admin-only; stores hashes, returns the plaintext exactly once
-- ---------------------------------------------------------------------------
create function public.rotate_line_webhook_secret(p_line_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid := public.current_org_id();
  v_area uuid;
  v_secret text;
  v_hash text;
begin
  if v_org is null or public.current_user_role() is distinct from 'admin' then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;

  select l.area_id into v_area
  from public.whatsapp_lines l
  where l.id = p_line_id and l.org_id = v_org
  for update;

  if not found then
    raise exception 'LINE_NOT_FOUND' using errcode = 'P0001';
  end if;

  v_secret := rtrim(translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/', '-_'), '=');
  v_hash := encode(sha256(convert_to(v_secret, 'UTF8')), 'hex');

  insert into public.whatsapp_line_secrets as s (line_id, webhook_secret_hash)
  values (p_line_id, v_hash)
  on conflict (line_id) do update
  set previous_secret_hash = s.webhook_secret_hash,
      previous_secret_expires_at = case
        when s.webhook_secret_hash is null then null
        else now() + interval '24 hours'
      end,
      webhook_secret_hash = excluded.webhook_secret_hash;

  insert into public.bot_config_events (org_id, area_id, actor_id, event_type, details)
  values (v_org, v_area, auth.uid(), 'webhook_secret_rotated', jsonb_build_object('line_id', p_line_id));

  return v_secret;
end;
$$;

-- ---------------------------------------------------------------------------
-- retry_failed_job - admin or lead of the job area; failed -> pending
-- ---------------------------------------------------------------------------
create function public.retry_failed_job(p_job_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid := public.current_org_id();
  v_area uuid;
  v_status text;
  v_type text;
begin
  if v_org is null then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;

  select j.area_id, j.status, j.job_type into v_area, v_status, v_type
  from public.jobs j
  where j.id = p_job_id and j.org_id = v_org
  for update;

  if not found then
    raise exception 'JOB_NOT_FOUND' using errcode = 'P0001';
  end if;

  if not (
    public.current_user_role() = 'admin'
    or (v_area is not null and public.is_area_lead(v_area))
  ) then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;

  if v_status <> 'failed' then
    raise exception 'JOB_NOT_FAILED' using errcode = 'P0001';
  end if;

  update public.jobs j
  set status = 'pending', attempts = 0, available_at = now(), locked_at = null, error = null
  where j.id = p_job_id;

  insert into public.bot_config_events (org_id, area_id, actor_id, event_type, details)
  values (v_org, v_area, auth.uid(), 'job_retried', jsonb_build_object('job_id', p_job_id, 'job_type', v_type));
end;
$$;

-- ---------------------------------------------------------------------------
-- reset_registration_session - admin or lead; expires the session and clears the lease
-- ---------------------------------------------------------------------------
create function public.reset_registration_session(p_session_id uuid, p_expected_step text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid := public.current_org_id();
  v_area uuid;
  v_step text;
begin
  if v_org is null then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;

  select rs.area_id, rs.step into v_area, v_step
  from public.registration_sessions rs
  where rs.id = p_session_id and rs.org_id = v_org
  for update;

  if not found then
    raise exception 'SESSION_NOT_FOUND' using errcode = 'P0001';
  end if;

  if not (public.current_user_role() = 'admin' or public.is_area_lead(v_area)) then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;

  if v_step is distinct from p_expected_step then
    raise exception 'STALE_STEP' using errcode = 'P0001';
  end if;

  update public.registration_sessions rs
  set expires_at = now(), processing_owner = null, processing_until = null
  where rs.id = p_session_id;

  insert into public.bot_config_events (org_id, area_id, actor_id, event_type, details)
  values (v_org, v_area, auth.uid(), 'session_reset', jsonb_build_object('session_id', p_session_id, 'step', v_step));
end;
$$;

-- ---------------------------------------------------------------------------
-- area_bot_health - invoker read model: job counts, open sessions by step, stuck sessions
-- ---------------------------------------------------------------------------
create function public.area_bot_health(p_area_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'jobs', (
      select jsonb_build_object(
        'pending', count(j.id) filter (where j.status = 'pending'),
        'processing', count(j.id) filter (where j.status = 'processing'),
        'failed', count(j.id) filter (where j.status = 'failed')
      )
      from public.jobs j
      where j.area_id = p_area_id
    ),
    'sessions_by_step', coalesce((
      select jsonb_object_agg(s.step, s.total)
      from (
        select rs.step, count(*) as total
        from public.registration_sessions rs
        where rs.area_id = p_area_id and rs.step <> 'done' and rs.expires_at > now()
        group by rs.step
      ) s
    ), '{}'::jsonb),
    'stuck_sessions', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', st.id,
          'phone_normalized', st.phone_normalized,
          'step', st.step,
          'updated_at', st.updated_at,
          'lease_expired', st.lease_expired
        )
        order by st.updated_at
      )
      from (
        select
          rs.id, rs.phone_normalized, rs.step, rs.updated_at,
          (rs.processing_until is not null and rs.processing_until < now()) as lease_expired
        from public.registration_sessions rs
        where rs.area_id = p_area_id
          and rs.step <> 'done'
          and rs.expires_at > now()
          and (
            rs.updated_at < now() - interval '30 minutes'
            or (rs.processing_until is not null and rs.processing_until < now())
          )
        order by rs.updated_at
        limit 50
      ) st
    ), '[]'::jsonb)
  )
$$;

-- ---------------------------------------------------------------------------
-- list_area_threads - invoker read model: one row per (line, phone), newest first
-- ---------------------------------------------------------------------------
create function public.list_area_threads(p_area_id uuid, p_limit int default 25, p_offset int default 0)
returns table (
  line_id uuid,
  phone_normalized text,
  last_message_at timestamptz,
  last_message_body text,
  last_message_kind text,
  last_message_direction text,
  last_message_origin text,
  last_delivery_status text,
  push_name text,
  citizen_name text,
  open_step text
)
language sql
stable
set search_path = ''
as $$
  with last_messages as (
    select distinct on (m.line_id, m.phone_normalized)
      m.org_id, m.line_id, m.phone_normalized, m.created_at, m.body, m.kind,
      m.direction, m.origin, m.delivery_status
    from public.messages m
    where m.area_id = p_area_id
    order by m.line_id, m.phone_normalized, m.created_at desc, m.id desc
  ),
  page as (
    select lm.*
    from last_messages lm
    order by lm.created_at desc, lm.line_id, lm.phone_normalized
    limit least(greatest(coalesce(p_limit, 25), 1), 100)
    offset greatest(coalesce(p_offset, 0), 0)
  )
  select
    p.line_id,
    p.phone_normalized,
    p.created_at,
    p.body,
    p.kind,
    p.direction,
    p.origin,
    p.delivery_status,
    (
      select m2.push_name from public.messages m2
      where m2.line_id = p.line_id and m2.phone_normalized = p.phone_normalized and m2.push_name is not null
      order by m2.created_at desc
      limit 1
    ),
    (
      select c.full_name
      from public.citizen_phones cp
      join public.citizens c on c.id = cp.citizen_id
      where cp.org_id = p.org_id and cp.phone_normalized = p.phone_normalized
      limit 1
    ),
    (
      select rs.step from public.registration_sessions rs
      where rs.line_id = p.line_id and rs.phone_normalized = p.phone_normalized
        and rs.step <> 'done' and rs.expires_at > now()
      limit 1
    )
  from page p
  order by p.created_at desc, p.line_id, p.phone_normalized
$$;

-- ---------------------------------------------------------------------------
-- Service-role helpers - webhook stamps (1-minute throttle), heartbeats, connection state, secrets, jobs
-- ---------------------------------------------------------------------------
create function public.stamp_webhook(p_line_id uuid, p_accepted boolean, p_code text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_accepted then
    update public.whatsapp_lines l
    set last_webhook_at = now()
    where l.id = p_line_id
      and (l.last_webhook_at is null or l.last_webhook_at < now() - interval '1 minute');
  else
    update public.whatsapp_lines l
    set last_webhook_rejected_at = now(), last_webhook_rejected_code = p_code
    where l.id = p_line_id
      and (l.last_webhook_rejected_at is null or l.last_webhook_rejected_at < now() - interval '1 minute');
  end if;
  return found;
end;
$$;

create function public.record_worker_heartbeat(p_worker_id text, p_org_id uuid, p_version text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.worker_heartbeats as h (org_id, worker_id, version, started_at, last_seen_at)
  values (p_org_id, p_worker_id, p_version, now(), now())
  on conflict (org_id, worker_id) do update
  set version = excluded.version,
      last_seen_at = now(),
      started_at = case
        when h.last_seen_at < now() - interval '2 minutes' then now()
        else h.started_at
      end
$$;

create function public.record_line_connection_state(p_line_id uuid, p_state text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.whatsapp_lines l
  set connection_state = p_state, connection_checked_at = now()
  where l.id = p_line_id
$$;

create function public.consume_previous_secret(p_line_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.whatsapp_line_secrets s
  set previous_secret_hash = null, previous_secret_expires_at = null
  where s.line_id = p_line_id and s.previous_secret_hash is not null
$$;

create function public.fail_job_final(p_job_id uuid, p_error text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.jobs j
  set status = 'failed', error = left(p_error, 500), locked_at = null
  where j.id = p_job_id
$$;

-- ---------------------------------------------------------------------------
-- Grants - panel functions for authenticated; helpers for the service role only
-- ---------------------------------------------------------------------------
revoke all on function public.set_bot_send_mode(text, timestamptz) from public, anon;
revoke all on function public.rotate_line_webhook_secret(uuid) from public, anon;
revoke all on function public.retry_failed_job(uuid) from public, anon;
revoke all on function public.reset_registration_session(uuid, text) from public, anon;
revoke all on function public.area_bot_health(uuid) from public, anon;
revoke all on function public.list_area_threads(uuid, int, int) from public, anon;
grant execute on function public.set_bot_send_mode(text, timestamptz) to authenticated, service_role;
grant execute on function public.rotate_line_webhook_secret(uuid) to authenticated, service_role;
grant execute on function public.retry_failed_job(uuid) to authenticated, service_role;
grant execute on function public.reset_registration_session(uuid, text) to authenticated, service_role;
grant execute on function public.area_bot_health(uuid) to authenticated, service_role;
grant execute on function public.list_area_threads(uuid, int, int) to authenticated, service_role;

revoke all on function public.stamp_webhook(uuid, boolean, text) from public, anon, authenticated;
revoke all on function public.record_worker_heartbeat(text, uuid, text) from public, anon, authenticated;
revoke all on function public.record_line_connection_state(uuid, text) from public, anon, authenticated;
revoke all on function public.consume_previous_secret(uuid) from public, anon, authenticated;
revoke all on function public.fail_job_final(uuid, text) from public, anon, authenticated;
grant execute on function public.stamp_webhook(uuid, boolean, text) to service_role;
grant execute on function public.record_worker_heartbeat(text, uuid, text) to service_role;
grant execute on function public.record_line_connection_state(uuid, text) to service_role;
grant execute on function public.consume_previous_secret(uuid) to service_role;
grant execute on function public.fail_job_final(uuid, text) to service_role;
