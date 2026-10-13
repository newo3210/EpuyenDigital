-- Bot operations functions (design D5, spec bot-operations-panel): panel RPCs check role/area,
-- lock, verify state and append bot_config_events in the same transaction; service-only helpers.
begin;

create extension if not exists pgtap with schema extensions;

select plan(72);

-- ---------------------------------------------------------------------------
-- Fixtures (as postgres): org A (Inspectoría + Obras), org B; admin, member, Obras member, lead, admin B
-- ---------------------------------------------------------------------------
insert into public.organizations (id, name, slug) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'Org A', 'org-a'),
  ('bbbbbbbb-0000-4000-8000-000000000001', 'Org B', 'org-b');

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-0000000000a1', 'a.admin@users.org-a.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000a2', 'a.insp@users.org-a.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000a3', 'a.obras@users.org-a.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000a5', 'a.lead@users.org-a.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000b1', 'b.admin@users.org-b.invalid', 'authenticated', 'authenticated');

insert into public.profiles (id, org_id, full_name, role, is_active, username) values
  ('00000000-0000-4000-8000-0000000000a1', 'aaaaaaaa-0000-4000-8000-000000000001', 'Admin A', 'admin', true, 'a.admin'),
  ('00000000-0000-4000-8000-0000000000a2', 'aaaaaaaa-0000-4000-8000-000000000001', 'Op Insp', 'operator', true, 'a.insp'),
  ('00000000-0000-4000-8000-0000000000a3', 'aaaaaaaa-0000-4000-8000-000000000001', 'Op Obras', 'operator', true, 'a.obras'),
  ('00000000-0000-4000-8000-0000000000a5', 'aaaaaaaa-0000-4000-8000-000000000001', 'Lead Insp', 'area_lead', true, 'a.lead'),
  ('00000000-0000-4000-8000-0000000000b1', 'bbbbbbbb-0000-4000-8000-000000000001', 'Admin B', 'admin', true, 'b.admin');

insert into public.areas (id, org_id, name, slug) values
  ('a0000000-0000-4000-8000-00000000000a', 'aaaaaaaa-0000-4000-8000-000000000001', 'Inspectoría', 'inspectoria'),
  ('a0000000-0000-4000-8000-00000000000b', 'aaaaaaaa-0000-4000-8000-000000000001', 'Obras', 'obras'),
  ('b0000000-0000-4000-8000-00000000000a', 'bbbbbbbb-0000-4000-8000-000000000001', 'Inspectoría B', 'inspectoria');

insert into public.area_members (area_id, user_id) values
  ('a0000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-0000000000a2'),
  ('a0000000-0000-4000-8000-00000000000b', '00000000-0000-4000-8000-0000000000a3'),
  ('a0000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-0000000000a5');

insert into public.org_settings (org_id, send_mode, updated_at) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'dry_run', '2026-01-01T00:00:00Z');

insert into public.whatsapp_lines (id, org_id, area_id, name, display_phone, evolution_instance) values
  ('11000000-0000-4000-8000-00000000000a', 'aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a', 'Insp', '+540000000001', 'ops-insp'),
  ('11000000-0000-4000-8000-00000000000b', 'aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000b', 'Obras', '+540000000002', 'ops-obras'),
  ('12000000-0000-4000-8000-00000000000a', 'bbbbbbbb-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-00000000000a', 'B', '+540000000003', 'ops-b');

insert into public.whatsapp_line_secrets (line_id, webhook_secret_hash) values
  ('11000000-0000-4000-8000-00000000000a', repeat('a', 64)),
  ('12000000-0000-4000-8000-00000000000a', repeat('b', 64));

insert into public.jobs (id, org_id, area_id, job_type, payload, status, attempts, error) values
  ('e1000000-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a', 'download_media', '{}', 'failed', 5, 'MEDIA_DOWNLOAD_FAILED'),
  ('e1000000-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a', 'send_outbound', '{}', 'done', 1, null),
  ('e1000000-0000-4000-8000-000000000003', 'aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000b', 'send_outbound', '{}', 'failed', 5, 'SEND_FAILED'),
  ('e1000000-0000-4000-8000-000000000004', 'aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a', 'send_outbound', '{}', 'pending', 0, null),
  ('e1000000-0000-4000-8000-000000000005', 'aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a', 'process_inbound', '{}', 'processing', 1, null);

insert into public.registration_sessions (id, org_id, line_id, phone_normalized, step, updated_at, processing_owner, processing_until) values
  ('5e000000-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', '11000000-0000-4000-8000-00000000000a', '5490000000001', 'photos', now() - interval '45 minutes', null, null),
  ('5e000000-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001', '11000000-0000-4000-8000-00000000000a', '5490000000002', 'animal_name', now(), null, null),
  ('5e000000-0000-4000-8000-000000000003', 'aaaaaaaa-0000-4000-8000-000000000001', '11000000-0000-4000-8000-00000000000a', '5490000000003', 'done', now() - interval '2 hours', null, null),
  ('5e000000-0000-4000-8000-000000000004', 'aaaaaaaa-0000-4000-8000-000000000001', '11000000-0000-4000-8000-00000000000a', '5490000000004', 'document', now() - interval '1 minute', 'w1', now() - interval '30 seconds'),
  ('5e000000-0000-4000-8000-000000000005', 'aaaaaaaa-0000-4000-8000-000000000001', '11000000-0000-4000-8000-00000000000b', '5490000000005', 'photos', now() - interval '45 minutes', null, null);

insert into public.citizens (id, org_id, full_name) values
  ('c0000000-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'Vecina Uno Registrada');
insert into public.citizen_phones (org_id, citizen_id, phone_normalized) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001', '5490000000001');
insert into public.citizen_areas (citizen_id, area_id, org_id) values
  ('c0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a', 'aaaaaaaa-0000-4000-8000-000000000001');

insert into public.messages (org_id, line_id, external_id, direction, phone_normalized, kind, body, push_name, created_at, delivery_status) values
  ('aaaaaaaa-0000-4000-8000-000000000001', '11000000-0000-4000-8000-00000000000a', 't1-in', 'inbound', '5490000000001', 'text', 'hola', 'Uno', now() - interval '50 minutes', null),
  ('aaaaaaaa-0000-4000-8000-000000000001', '11000000-0000-4000-8000-00000000000a', 't1-out', 'outbound', '5490000000001', 'text', 'Bienvenida', null, now() - interval '49 minutes', 'simulated'),
  ('aaaaaaaa-0000-4000-8000-000000000001', '11000000-0000-4000-8000-00000000000a', 't2-in', 'inbound', '5490000000002', 'text', 'buenas', 'Dos', now() - interval '5 minutes', null),
  ('aaaaaaaa-0000-4000-8000-000000000001', '11000000-0000-4000-8000-00000000000a', 't9-in', 'inbound', '5490000000009', 'image', null, null, now() - interval '1 minute', null),
  ('aaaaaaaa-0000-4000-8000-000000000001', '11000000-0000-4000-8000-00000000000b', 't5-in', 'inbound', '5490000000005', 'text', 'obras', null, now() - interval '2 minutes', null);

-- ---------------------------------------------------------------------------
-- area_bot_health (invoker: RLS filters what the caller sees)
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a2","role":"authenticated"}', true);
set local role authenticated;

select is(
  public.area_bot_health('a0000000-0000-4000-8000-00000000000a') -> 'jobs',
  '{"pending": 1, "processing": 1, "failed": 1}'::jsonb,
  'health counts pending/processing/failed jobs of the area'
);
select is(
  public.area_bot_health('a0000000-0000-4000-8000-00000000000a') -> 'sessions_by_step',
  '{"photos": 1, "animal_name": 1, "document": 1}'::jsonb,
  'health groups open sessions by step (done excluded)'
);
select results_eq(
  $$select (s ->> 'id')::uuid from jsonb_array_elements(public.area_bot_health('a0000000-0000-4000-8000-00000000000a') -> 'stuck_sessions') as s$$,
  $$values ('5e000000-0000-4000-8000-000000000001'::uuid), ('5e000000-0000-4000-8000-000000000004'::uuid)$$,
  'stuck sessions: idle over 30 minutes or expired lease, oldest first'
);
select is(
  (public.area_bot_health('a0000000-0000-4000-8000-00000000000a') -> 'stuck_sessions' -> 0 ->> 'step'),
  'photos',
  'stuck session reports its step'
);

reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a3","role":"authenticated"}', true);
set local role authenticated;
select is(
  public.area_bot_health('a0000000-0000-4000-8000-00000000000a') -> 'jobs',
  '{"pending": 0, "processing": 0, "failed": 0}'::jsonb,
  'non-member sees zero counts for a foreign area'
);
reset role;

-- ---------------------------------------------------------------------------
-- list_area_threads (invoker)
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a2","role":"authenticated"}', true);
set local role authenticated;

select results_eq(
  $$select phone_normalized from public.list_area_threads('a0000000-0000-4000-8000-00000000000a', 25, 0)$$,
  $$values ('5490000000009'::text), ('5490000000002'::text), ('5490000000001'::text)$$,
  'threads ordered by most recent message first'
);
select is(
  (select citizen_name from public.list_area_threads('a0000000-0000-4000-8000-00000000000a', 25, 0) where phone_normalized = '5490000000001'),
  'Vecina Uno Registrada',
  'thread shows the citizen full name when known'
);
select is(
  (select push_name from public.list_area_threads('a0000000-0000-4000-8000-00000000000a', 25, 0) where phone_normalized = '5490000000002'),
  'Dos',
  'thread exposes the latest push name'
);
select is(
  (select open_step from public.list_area_threads('a0000000-0000-4000-8000-00000000000a', 25, 0) where phone_normalized = '5490000000001'),
  'photos',
  'thread shows the open registration step'
);
select is(
  (select last_message_direction from public.list_area_threads('a0000000-0000-4000-8000-00000000000a', 25, 0) where phone_normalized = '5490000000001'),
  'outbound',
  'thread shows the direction of the last message'
);
select results_eq(
  $$select phone_normalized from public.list_area_threads('a0000000-0000-4000-8000-00000000000a', 1, 1)$$,
  $$values ('5490000000002'::text)$$,
  'threads paginate with limit and offset'
);

reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
set local role authenticated;
select is_empty(
  $$select 1 from public.list_area_threads('a0000000-0000-4000-8000-00000000000a', 25, 0)$$,
  'other organization admin sees no threads'
);
reset role;

-- ---------------------------------------------------------------------------
-- set_bot_send_mode
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a2","role":"authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$select public.set_bot_send_mode('production', '2026-01-01T00:00:00Z')$$,
  'P0001', 'FORBIDDEN',
  'operator cannot change the send mode'
);
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$select public.set_bot_send_mode('allowlist', '2026-01-01T00:00:00Z')$$,
  'P0001', 'INVALID_SEND_MODE',
  'allowlist cannot be set from the panel'
);
select throws_ok(
  $$select public.set_bot_send_mode('production', '2025-12-31T00:00:00Z')$$,
  'P0001', 'STALE_SETTINGS',
  'stale expected updated_at is rejected'
);
select lives_ok(
  $$select public.set_bot_send_mode('production', '2026-01-01T00:00:00Z')$$,
  'admin switches to production with the current updated_at'
);
select throws_ok(
  $$select public.set_bot_send_mode('dry_run', '2026-01-01T00:00:00Z')$$,
  'P0001', 'STALE_SETTINGS',
  'reusing the old updated_at after a change is stale'
);
reset role;

select results_eq(
  $$select send_mode, updated_by from public.org_settings where org_id = 'aaaaaaaa-0000-4000-8000-000000000001'$$,
  $$values ('production'::text, '00000000-0000-4000-8000-0000000000a1'::uuid)$$,
  'send mode and updated_by persisted'
);
select results_eq(
  $$select actor_id, area_id, details from public.bot_config_events where event_type = 'send_mode_changed'$$,
  $$values ('00000000-0000-4000-8000-0000000000a1'::uuid, null::uuid, '{"from": "dry_run", "to": "production"}'::jsonb)$$,
  'send mode change appends one event with old and new mode'
);
select is(
  (select allowlist_phones from public.org_settings where org_id = 'aaaaaaaa-0000-4000-8000-000000000001'),
  '{}'::text[],
  'allowlist untouched by the switch'
);

-- ---------------------------------------------------------------------------
-- rotate_line_webhook_secret
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a2","role":"authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$select public.rotate_line_webhook_secret('11000000-0000-4000-8000-00000000000a')$$,
  'P0001', 'FORBIDDEN',
  'operator cannot rotate secrets'
);
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$select public.rotate_line_webhook_secret('12000000-0000-4000-8000-00000000000a')$$,
  'P0001', 'LINE_NOT_FOUND',
  'admin cannot rotate a line of another organization'
);
select is(
  char_length(set_config('test.secret', public.rotate_line_webhook_secret('11000000-0000-4000-8000-00000000000a'), true)),
  43,
  'rotation returns the plaintext once (32 bytes base64url)'
);
select lives_ok(
  $$select public.rotate_line_webhook_secret('11000000-0000-4000-8000-00000000000b')$$,
  'admin rotates a line that had no secret yet'
);
reset role;

select ok(current_setting('test.secret') ~ '^[A-Za-z0-9_-]{43}$', 'secret is base64url without padding');
select is(
  (select webhook_secret_hash from public.whatsapp_line_secrets where line_id = '11000000-0000-4000-8000-00000000000a'),
  encode(sha256(convert_to(current_setting('test.secret'), 'UTF8')), 'hex'),
  'only the SHA-256 hex hash of the new secret is stored'
);
select results_eq(
  $$select previous_secret_hash, previous_secret_expires_at from public.whatsapp_line_secrets where line_id = '11000000-0000-4000-8000-00000000000a'$$,
  $$values (repeat('a', 64), now() + interval '24 hours')$$,
  'previous hash kept for 24 hours'
);
select ok(
  not exists (
    select 1 from public.bot_config_events e
    where e.details::text like '%' || current_setting('test.secret') || '%'
  ),
  'event rows never contain the plaintext secret'
);
select is(
  (select area_id from public.bot_config_events where event_type = 'webhook_secret_rotated' and details ->> 'line_id' = '11000000-0000-4000-8000-00000000000a'),
  'a0000000-0000-4000-8000-00000000000a'::uuid,
  'rotation event carries the line area'
);
select results_eq(
  $$select previous_secret_hash is null, webhook_secret_hash is not null from public.whatsapp_line_secrets where line_id = '11000000-0000-4000-8000-00000000000b'$$,
  $$values (true, true)$$,
  'first rotation on a line stores a hash and no previous hash'
);

-- ---------------------------------------------------------------------------
-- consume_previous_secret (service role only)
-- ---------------------------------------------------------------------------
select ok(
  not has_function_privilege('authenticated', 'public.consume_previous_secret(uuid)', 'execute'),
  'authenticated cannot consume previous secrets'
);
select lives_ok(
  $$select public.consume_previous_secret('11000000-0000-4000-8000-00000000000a')$$,
  'service role consumes the previous secret'
);
select results_eq(
  $$select previous_secret_hash, previous_secret_expires_at from public.whatsapp_line_secrets where line_id = '11000000-0000-4000-8000-00000000000a'$$,
  $$values (null::text, null::timestamptz)$$,
  'previous hash cleared after first use of the new secret'
);

-- ---------------------------------------------------------------------------
-- retry_failed_job
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a2","role":"authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$select public.retry_failed_job('e1000000-0000-4000-8000-000000000001')$$,
  'P0001', 'FORBIDDEN',
  'plain operator cannot retry jobs'
);
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a5","role":"authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$select public.retry_failed_job('e1000000-0000-4000-8000-000000000002')$$,
  'P0001', 'JOB_NOT_FAILED',
  'retrying a done job raises JOB_NOT_FAILED'
);
select throws_ok(
  $$select public.retry_failed_job('e1000000-0000-4000-8000-000000000003')$$,
  'P0001', 'FORBIDDEN',
  'lead cannot retry jobs of another area'
);
select lives_ok(
  $$select public.retry_failed_job('e1000000-0000-4000-8000-000000000001')$$,
  'lead retries a failed job of its area'
);
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$select public.retry_failed_job('e1000000-0000-4000-8000-0000000000ff')$$,
  'P0001', 'JOB_NOT_FOUND',
  'unknown job raises JOB_NOT_FOUND'
);
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$select public.retry_failed_job('e1000000-0000-4000-8000-000000000003')$$,
  'P0001', 'JOB_NOT_FOUND',
  'admin of another organization gets JOB_NOT_FOUND'
);
reset role;

select results_eq(
  $$select status, attempts, available_at, error from public.jobs where id = 'e1000000-0000-4000-8000-000000000001'$$,
  $$values ('pending'::text, 0, now(), null::text)$$,
  'retried job is pending with attempts reset and available now'
);
select results_eq(
  $$select actor_id, area_id from public.bot_config_events where event_type = 'job_retried'$$,
  $$values ('00000000-0000-4000-8000-0000000000a5'::uuid, 'a0000000-0000-4000-8000-00000000000a'::uuid)$$,
  'retry appends one event with actor and area'
);

-- ---------------------------------------------------------------------------
-- reset_registration_session
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a2","role":"authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$select public.reset_registration_session('5e000000-0000-4000-8000-000000000001', 'photos')$$,
  'P0001', 'FORBIDDEN',
  'plain operator cannot reset sessions'
);
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a5","role":"authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$select public.reset_registration_session('5e000000-0000-4000-8000-000000000001', 'document')$$,
  'P0001', 'STALE_STEP',
  'unexpected step raises STALE_STEP'
);
select throws_ok(
  $$select public.reset_registration_session('5e000000-0000-4000-8000-000000000005', 'photos')$$,
  'P0001', 'FORBIDDEN',
  'lead cannot reset sessions of another area'
);
select throws_ok(
  $$select public.reset_registration_session('5e000000-0000-4000-8000-0000000000ff', 'photos')$$,
  'P0001', 'SESSION_NOT_FOUND',
  'unknown session raises SESSION_NOT_FOUND'
);
select lives_ok(
  $$select public.reset_registration_session('5e000000-0000-4000-8000-000000000004', 'document')$$,
  'lead resets a stuck session of its area'
);
reset role;

select results_eq(
  $$select expires_at, processing_owner, processing_until from public.registration_sessions where id = '5e000000-0000-4000-8000-000000000004'$$,
  $$values (now(), null::text, null::timestamptz)$$,
  'reset expires the session and clears the lease'
);
select is(
  (select count(*)::int from public.bot_config_events where event_type = 'session_reset' and details ->> 'session_id' = '5e000000-0000-4000-8000-000000000004'),
  1,
  'reset appends one event'
);

-- ---------------------------------------------------------------------------
-- bot_config_events visibility and append-only guard
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a5","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.bot_config_events), 3, 'lead reads the events of its area only');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a2","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.bot_config_events), 0, 'plain operator reads no events');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.bot_config_events), 5, 'admin reads every event of the org');
select throws_ok($$delete from public.bot_config_events$$, '42501', null, 'admin cannot delete events through the API');
select throws_ok(
  $$insert into public.bot_config_events (org_id, event_type) values ('aaaaaaaa-0000-4000-8000-000000000001', 'session_reset')$$,
  '42501', null,
  'admin cannot insert events directly'
);
reset role;

set local role service_role;
select throws_ok($$delete from public.bot_config_events$$, 'P0001', 'APPEND_ONLY', 'service role cannot delete events');
select throws_ok($$update public.bot_config_events set details = '{}'$$, 'P0001', 'APPEND_ONLY', 'service role cannot update events');
reset role;

select is((select count(*)::int from public.bot_config_events), 5, 'events intact after tamper attempts');

-- ---------------------------------------------------------------------------
-- Service-only helpers: stamp_webhook, heartbeats, connection state, fail_job_final
-- ---------------------------------------------------------------------------
select ok(
  not has_function_privilege('authenticated', 'public.stamp_webhook(uuid, boolean, text)', 'execute'),
  'authenticated cannot stamp webhooks'
);
select is(
  public.stamp_webhook('11000000-0000-4000-8000-00000000000a', false, 'UNAUTHORIZED'),
  true,
  'first rejected webhook is stamped'
);
select is(
  public.stamp_webhook('11000000-0000-4000-8000-00000000000a', false, 'SECRET_NOT_CONFIGURED'),
  false,
  'second rejected webhook within a minute is throttled'
);
select results_eq(
  $$select last_webhook_rejected_at, last_webhook_rejected_code from public.whatsapp_lines where id = '11000000-0000-4000-8000-00000000000a'$$,
  $$values (now(), 'UNAUTHORIZED'::text)$$,
  'throttled stamp leaves the first code'
);
select is(
  public.stamp_webhook('11000000-0000-4000-8000-00000000000a', true, null),
  true,
  'accepted webhook is stamped'
);

select lives_ok(
  $$select public.record_worker_heartbeat('pc-1', 'aaaaaaaa-0000-4000-8000-000000000001', '1.0.0')$$,
  'service role records a heartbeat'
);
select lives_ok(
  $$select public.record_worker_heartbeat('pc-1', 'aaaaaaaa-0000-4000-8000-000000000001', '1.0.1')$$,
  'heartbeat upserts on the same worker'
);
select results_eq(
  $$select count(*)::int, max(version) from public.worker_heartbeats where worker_id = 'pc-1'$$,
  $$values (1, '1.0.1'::text)$$,
  'one heartbeat row per worker with the latest version'
);
select ok(
  not has_function_privilege('authenticated', 'public.record_worker_heartbeat(text, uuid, text)', 'execute'),
  'authenticated cannot record heartbeats'
);

select lives_ok(
  $$select public.record_line_connection_state('11000000-0000-4000-8000-00000000000a', 'connected')$$,
  'service role records the connection state'
);
select results_eq(
  $$select connection_state, connection_checked_at from public.whatsapp_lines where id = '11000000-0000-4000-8000-00000000000a'$$,
  $$values ('connected'::text, now())$$,
  'connection state and check time stored'
);
select throws_ok(
  $$select public.record_line_connection_state('11000000-0000-4000-8000-00000000000a', 'open')$$,
  '23514', null,
  'unknown connection state rejected'
);

select lives_ok(
  $$select public.fail_job_final('e1000000-0000-4000-8000-000000000004', 'SEND_FAILED')$$,
  'service role fails a job permanently'
);
select results_eq(
  $$select status, error, locked_at from public.jobs where id = 'e1000000-0000-4000-8000-000000000004'$$,
  $$values ('failed'::text, 'SEND_FAILED'::text, null::timestamptz)$$,
  'failed job stores the redacted error'
);
select ok(
  not has_function_privilege('authenticated', 'public.fail_job_final(uuid, text)', 'execute'),
  'authenticated cannot fail jobs'
);
select ok(
  not has_function_privilege('anon', 'public.set_bot_send_mode(text, timestamptz)', 'execute'),
  'anon cannot call panel functions'
);

select * from finish();

rollback;
