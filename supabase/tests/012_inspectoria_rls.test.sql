-- Inspectoría area-level RLS (design D4): select isolation per table, zero client writes,
-- hidden secrets/raw/payload columns, and area/line consistency for every writer.
begin;

create extension if not exists pgtap with schema extensions;

select plan(73);

-- ---------------------------------------------------------------------------
-- Fixtures (as postgres): org A (Inspectoría + Obras), org B (Inspectoría B); personas per role
-- ---------------------------------------------------------------------------
insert into public.organizations (id, name, slug) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'Org A', 'org-a'),
  ('bbbbbbbb-0000-4000-8000-000000000001', 'Org B', 'org-b');

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-0000000000a1', 'a.admin@users.org-a.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000a2', 'a.insp@users.org-a.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000a3', 'a.obras@users.org-a.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000a4', 'a.inactive@users.org-a.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000a5', 'a.lead@users.org-a.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000a7', 'a.support@users.org-a.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000b1', 'b.op@users.org-b.invalid', 'authenticated', 'authenticated');

insert into public.profiles (id, org_id, full_name, role, is_active, username) values
  ('00000000-0000-4000-8000-0000000000a1', 'aaaaaaaa-0000-4000-8000-000000000001', 'Admin A', 'admin', true, 'a.admin'),
  ('00000000-0000-4000-8000-0000000000a2', 'aaaaaaaa-0000-4000-8000-000000000001', 'Op Insp', 'operator', true, 'a.insp'),
  ('00000000-0000-4000-8000-0000000000a3', 'aaaaaaaa-0000-4000-8000-000000000001', 'Op Obras', 'operator', true, 'a.obras'),
  ('00000000-0000-4000-8000-0000000000a4', 'aaaaaaaa-0000-4000-8000-000000000001', 'Inactivo', 'operator', true, 'a.inactive'),
  ('00000000-0000-4000-8000-0000000000a5', 'aaaaaaaa-0000-4000-8000-000000000001', 'Lead Insp', 'area_lead', true, 'a.lead'),
  ('00000000-0000-4000-8000-0000000000a7', 'aaaaaaaa-0000-4000-8000-000000000001', 'Soporte A', 'support', true, 'a.support'),
  ('00000000-0000-4000-8000-0000000000b1', 'bbbbbbbb-0000-4000-8000-000000000001', 'Op B', 'operator', true, 'b.op');

insert into public.areas (id, org_id, name, slug) values
  ('a0000000-0000-4000-8000-00000000000a', 'aaaaaaaa-0000-4000-8000-000000000001', 'Inspectoría', 'inspectoria'),
  ('a0000000-0000-4000-8000-00000000000b', 'aaaaaaaa-0000-4000-8000-000000000001', 'Obras', 'obras'),
  ('b0000000-0000-4000-8000-00000000000a', 'bbbbbbbb-0000-4000-8000-000000000001', 'Inspectoría B', 'inspectoria');

insert into public.area_members (area_id, user_id) values
  ('a0000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-0000000000a2'),
  ('a0000000-0000-4000-8000-00000000000b', '00000000-0000-4000-8000-0000000000a3'),
  ('a0000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-0000000000a4'),
  ('a0000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-0000000000a5'),
  ('b0000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-0000000000b1');

update public.profiles set is_active = false where id = '00000000-0000-4000-8000-0000000000a4';

insert into public.org_settings (org_id) values
  ('aaaaaaaa-0000-4000-8000-000000000001'),
  ('bbbbbbbb-0000-4000-8000-000000000001');

insert into public.whatsapp_lines (id, org_id, area_id, name, display_phone, evolution_instance) values
  ('11000000-0000-4000-8000-00000000000a', 'aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a', 'Insp', '+540000000001', 'rls-insp'),
  ('11000000-0000-4000-8000-00000000000b', 'aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000b', 'Obras', '+540000000002', 'rls-obras'),
  ('12000000-0000-4000-8000-00000000000a', 'bbbbbbbb-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-00000000000a', 'B', '+540000000003', 'rls-b');

insert into public.whatsapp_line_secrets (line_id, webhook_secret_hash) values
  ('11000000-0000-4000-8000-00000000000a', repeat('a', 64)),
  ('12000000-0000-4000-8000-00000000000a', repeat('b', 64));

insert into public.citizens (id, org_id, full_name) values
  ('c0000000-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'Vecina Insp'),
  ('c0000000-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001', 'Vecino Obras'),
  ('c0000000-0000-4000-8000-000000000003', 'aaaaaaaa-0000-4000-8000-000000000001', 'Vecino Sin Area'),
  ('c0000000-0000-4000-8000-000000000004', 'bbbbbbbb-0000-4000-8000-000000000001', 'Vecina B');

insert into public.citizen_phones (org_id, citizen_id, phone_normalized) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001', '5490000000001'),
  ('aaaaaaaa-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000002', '5490000000002'),
  ('aaaaaaaa-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000003', '5490000000003'),
  ('bbbbbbbb-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000004', '5490000000004');

insert into public.citizen_areas (citizen_id, area_id, org_id) values
  ('c0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a', 'aaaaaaaa-0000-4000-8000-000000000001'),
  ('c0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-00000000000b', 'aaaaaaaa-0000-4000-8000-000000000001'),
  ('c0000000-0000-4000-8000-000000000004', 'b0000000-0000-4000-8000-00000000000a', 'bbbbbbbb-0000-4000-8000-000000000001');

insert into public.animals (id, org_id, area_id, citizen_id, name, species, sex, breed_color, size, age_stage, sterilized, rabies_status, municipal_id) values
  ('d0000000-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a', 'c0000000-0000-4000-8000-000000000001', 'Luna', 'dog', 'female', 'negra', 'medium', 'adulto', 'yes', 'up_to_date', 'EPU-2026-90001'),
  ('d0000000-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000b', 'c0000000-0000-4000-8000-000000000002', 'Toby', 'dog', 'male', 'marron', 'large', 'adulto', 'no', 'pending', 'EPU-2026-90002'),
  ('d0000000-0000-4000-8000-000000000004', 'bbbbbbbb-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-00000000000a', 'c0000000-0000-4000-8000-000000000004', 'Michi', 'cat', 'female', 'gris', 'small', 'adulto', 'yes', 'pending', 'EPU-2026-90004');

insert into public.animal_photos (org_id, animal_id, kind, storage_path) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', 'animal', 'aaaaaaaa-0000-4000-8000-000000000001/a0000000-0000-4000-8000-00000000000a/p1.jpg'),
  ('aaaaaaaa-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000002', 'animal', 'aaaaaaaa-0000-4000-8000-000000000001/a0000000-0000-4000-8000-00000000000b/p2.jpg'),
  ('bbbbbbbb-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000004', 'animal', 'bbbbbbbb-0000-4000-8000-000000000001/b0000000-0000-4000-8000-00000000000a/p4.jpg');

insert into public.registration_sessions (org_id, line_id, phone_normalized, step) values
  ('aaaaaaaa-0000-4000-8000-000000000001', '11000000-0000-4000-8000-00000000000a', '5490000000001', 'animal_name'),
  ('aaaaaaaa-0000-4000-8000-000000000001', '11000000-0000-4000-8000-00000000000b', '5490000000002', 'animal_name'),
  ('bbbbbbbb-0000-4000-8000-000000000001', '12000000-0000-4000-8000-00000000000a', '5490000000004', 'animal_name');

insert into public.messages (org_id, line_id, external_id, direction, phone_normalized, kind, body, raw) values
  ('aaaaaaaa-0000-4000-8000-000000000001', '11000000-0000-4000-8000-00000000000a', 'm-insp', 'inbound', '5490000000001', 'text', 'hola', '{"k":"insp"}'),
  ('aaaaaaaa-0000-4000-8000-000000000001', '11000000-0000-4000-8000-00000000000b', 'm-obras', 'inbound', '5490000000002', 'text', 'hola', '{"k":"obras"}'),
  ('bbbbbbbb-0000-4000-8000-000000000001', '12000000-0000-4000-8000-00000000000a', 'm-b', 'inbound', '5490000000004', 'text', 'hola', '{"k":"b"}');

insert into public.jobs (org_id, area_id, job_type, payload) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a', 'process_inbound', '{"phone":"5490000000001"}'),
  ('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000b', 'process_inbound', '{"phone":"5490000000002"}'),
  ('aaaaaaaa-0000-4000-8000-000000000001', null, 'send_outbound', '{"phone":"5490000000003"}'),
  ('bbbbbbbb-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-00000000000a', 'process_inbound', '{"phone":"5490000000004"}');

insert into public.neighborhood_codes (org_id, neighborhood_normalized, code) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'centro-rls', 'CRLS');

insert into public.animal_id_counters (org_id, year, last_seq) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 2026, 3);

insert into public.worker_heartbeats (org_id, worker_id, version) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'pc-a', 'test'),
  ('bbbbbbbb-0000-4000-8000-000000000001', 'pc-b', 'test');

-- ---------------------------------------------------------------------------
-- Area/line consistency and column checks (every writer, including trusted roles)
-- ---------------------------------------------------------------------------
select is(
  (select area_id from public.messages where external_id = 'm-insp'),
  'a0000000-0000-4000-8000-00000000000a'::uuid,
  'message without area_id inherits the line area'
);
select is(
  (select origin from public.messages where external_id = 'm-insp'),
  'citizen',
  'inbound message defaults to origin citizen'
);
select is(
  (select area_id from public.registration_sessions where phone_normalized = '5490000000002'),
  'a0000000-0000-4000-8000-00000000000b'::uuid,
  'session without area_id inherits the line area'
);
select is(
  (select area_id from public.animal_photos where storage_path like '%/p1.jpg'),
  'a0000000-0000-4000-8000-00000000000a'::uuid,
  'animal photo without area_id inherits the animal area'
);
select throws_ok(
  $$insert into public.messages (org_id, line_id, area_id, external_id, direction, phone_normalized, kind) values ('aaaaaaaa-0000-4000-8000-000000000001', '11000000-0000-4000-8000-00000000000a', 'a0000000-0000-4000-8000-00000000000b', 'm-mismatch', 'inbound', '5490000000001', 'text')$$,
  'P0001', 'AREA_LINE_MISMATCH',
  'message area different from its line area is rejected'
);
select throws_ok(
  $$insert into public.registration_sessions (org_id, line_id, area_id, phone_normalized, step) values ('aaaaaaaa-0000-4000-8000-000000000001', '11000000-0000-4000-8000-00000000000a', 'a0000000-0000-4000-8000-00000000000b', '5490000000009', 'animal_name')$$,
  'P0001', 'AREA_LINE_MISMATCH',
  'session area different from its line area is rejected'
);
select throws_ok(
  $$insert into public.animal_photos (org_id, area_id, animal_id, kind, storage_path) values ('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000b', 'd0000000-0000-4000-8000-000000000001', 'animal', 'x.jpg')$$,
  'P0001', 'AREA_ANIMAL_MISMATCH',
  'photo area different from its animal area is rejected'
);
select throws_ok(
  $$insert into public.whatsapp_lines (org_id, area_id, name, display_phone, evolution_instance) values ('aaaaaaaa-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-00000000000a', 'Cruzada', '+540000000009', 'rls-cross')$$,
  '23503', null,
  'line cannot reference an area of another organization'
);
select throws_ok(
  $$insert into public.whatsapp_lines (org_id, name, display_phone, evolution_instance) values ('aaaaaaaa-0000-4000-8000-000000000001', 'Sin area', '+540000000008', 'rls-noarea')$$,
  '23502', null,
  'line without area is rejected'
);
select throws_ok(
  $$insert into public.jobs (org_id, job_type, payload) values ('aaaaaaaa-0000-4000-8000-000000000001', 'analyze_traits', '{}')$$,
  '23514', null,
  'analyze_traits job type is no longer accepted'
);
select lives_ok(
  $$insert into public.jobs (org_id, job_type, payload) values ('aaaaaaaa-0000-4000-8000-000000000001', 'complete_registration', '{}')$$,
  'complete_registration job type is accepted'
);
select throws_ok(
  $$insert into public.messages (org_id, line_id, external_id, direction, phone_normalized, kind, delivery_status) values ('aaaaaaaa-0000-4000-8000-000000000001', '11000000-0000-4000-8000-00000000000a', 'm-bad-status', 'outbound', '5490000000001', 'text', 'dry_run')$$,
  '23514', null,
  'unknown delivery_status is rejected'
);
select throws_ok(
  $$insert into public.messages (org_id, line_id, external_id, direction, phone_normalized, kind, origin) values ('aaaaaaaa-0000-4000-8000-000000000001', '11000000-0000-4000-8000-00000000000a', 'm-bad-origin', 'inbound', '5490000000001', 'text', 'handset')$$,
  '23514', null,
  'inbound message cannot have origin handset'
);
select lives_ok(
  $$insert into public.messages (org_id, line_id, external_id, direction, phone_normalized, kind, origin, delivery_status) values ('aaaaaaaa-0000-4000-8000-000000000001', '11000000-0000-4000-8000-00000000000a', 'm-handset', 'outbound', '5490000000001', 'text', 'handset', 'sent')$$,
  'outbound handset message with delivery_status sent is accepted'
);
select hasnt_column('public', 'whatsapp_line_secrets', 'webhook_secret', 'plaintext webhook secret column is gone');
select has_column('public', 'whatsapp_line_secrets', 'webhook_secret_hash', 'webhook secret hash column exists');
select throws_ok(
  $$update public.whatsapp_line_secrets set webhook_secret_hash = 'plaintext' where line_id = '11000000-0000-4000-8000-00000000000a'$$,
  '23514', null,
  'webhook secret hash must be a sha256 hex digest'
);

-- ---------------------------------------------------------------------------
-- Inspectoría member (operator)
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a2","role":"authenticated"}', true);
set local role authenticated;

select is((select count(*)::int from public.org_settings), 1, 'member: own org settings only');
select is((select count(*)::int from public.whatsapp_lines), 1, 'member: Inspectoría line only');
select is((select count(*)::int from public.citizens), 1, 'member: citizens linked to Inspectoría only');
select is((select count(*)::int from public.citizen_phones), 1, 'member: phones of visible citizens only');
select is((select count(*)::int from public.citizen_areas), 1, 'member: Inspectoría citizen links only');
select is((select count(*)::int from public.animals), 1, 'member: Inspectoría animals only');
select is((select count(*)::int from public.animal_photos), 1, 'member: Inspectoría photos only');
select is((select count(*)::int from public.registration_sessions), 1, 'member: Inspectoría sessions only');
select is((select count(id)::int from public.messages), 2, 'member: Inspectoría messages only');
select is((select count(id)::int from public.jobs), 1, 'member: Inspectoría jobs only (no org-level jobs)');
select is((select count(*)::int from public.worker_heartbeats), 1, 'member: own org heartbeats only');
select throws_ok($$select raw from public.messages$$, '42501', null, 'member cannot read messages.raw');
select throws_ok($$select payload from public.jobs$$, '42501', null, 'member cannot read jobs.payload');
select throws_ok($$select * from public.whatsapp_line_secrets$$, '42501', null, 'member cannot read line secrets');
select throws_ok($$select * from public.neighborhood_codes$$, '42501', null, 'member cannot read neighborhood codes');
select throws_ok($$select * from public.animal_id_counters$$, '42501', null, 'member cannot read id counters');
select throws_ok(
  $$insert into public.messages (org_id, line_id, external_id, direction, phone_normalized, kind) values ('aaaaaaaa-0000-4000-8000-000000000001', '11000000-0000-4000-8000-00000000000a', 'm-client', 'outbound', '5490000000001', 'text')$$,
  '42501', null,
  'member cannot insert messages'
);
select throws_ok($$update public.citizens set full_name = 'X'$$, '42501', null, 'member cannot update citizens');
select throws_ok($$delete from public.jobs$$, '42501', null, 'member cannot delete jobs');
select throws_ok($$update public.org_settings set send_mode = 'production'$$, '42501', null, 'member cannot update org settings');
select throws_ok($$update public.whatsapp_lines set name = 'X'$$, '42501', null, 'member cannot update lines');
select throws_ok($$update public.animals set name = 'X'$$, '42501', null, 'member cannot update animals');
select throws_ok($$delete from public.registration_sessions$$, '42501', null, 'member cannot delete sessions');
select throws_ok(
  $$insert into public.citizen_areas (citizen_id, area_id, org_id) values ('c0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-00000000000a', 'aaaaaaaa-0000-4000-8000-000000000001')$$,
  '42501', null,
  'member cannot link citizens to areas'
);
select throws_ok($$insert into public.worker_heartbeats (org_id, worker_id) values ('aaaaaaaa-0000-4000-8000-000000000001', 'fake')$$, '42501', null, 'member cannot write heartbeats');

reset role;

-- ---------------------------------------------------------------------------
-- Obras member and Inspectoría lead
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a3","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.citizens), 1, 'Obras member: Obras citizens only');
select is((select count(id)::int from public.messages), 1, 'Obras member: Obras messages only');
select is((select count(*)::int from public.animals), 1, 'Obras member: Obras animals only');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a5","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.whatsapp_lines), 1, 'lead: Inspectoría line only');
select is((select count(id)::int from public.jobs), 1, 'lead: Inspectoría jobs only');
reset role;

-- ---------------------------------------------------------------------------
-- Admin of org A (no memberships)
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.whatsapp_lines), 2, 'admin: every line of the org');
select is((select count(*)::int from public.citizens), 3, 'admin: every citizen of the org, linked or not');
select is((select count(*)::int from public.citizen_phones), 3, 'admin: every phone of the org');
select is((select count(id)::int from public.messages), 3, 'admin: every message of the org');
select is((select count(id)::int from public.jobs), 4, 'admin: area jobs plus org-level jobs');
select is((select count(*)::int from public.animals), 2, 'admin: every animal of the org');
select throws_ok($$select * from public.whatsapp_line_secrets$$, '42501', null, 'admin cannot read line secrets either');
select throws_ok($$select raw from public.messages$$, '42501', null, 'admin cannot read messages.raw');
select throws_ok($$update public.org_settings set send_mode = 'production'$$, '42501', null, 'admin cannot update org settings directly');
reset role;

-- ---------------------------------------------------------------------------
-- Support (no area), inactive member, org B operator, anon
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a7","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.whatsapp_lines), 0, 'support: no lines');
select is((select count(*)::int from public.citizens), 0, 'support: no citizens');
select is((select count(id)::int from public.messages), 0, 'support: no messages');
select is((select count(id)::int from public.jobs), 0, 'support: no jobs');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a4","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.whatsapp_lines), 0, 'inactive: no lines');
select is((select count(*)::int from public.citizens), 0, 'inactive: no citizens');
select is((select count(*)::int from public.org_settings), 0, 'inactive: no org settings');
select is((select count(*)::int from public.worker_heartbeats), 0, 'inactive: no heartbeats');
select is((select count(id)::int from public.messages), 0, 'inactive: no messages');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.whatsapp_lines), 1, 'org B: own line only');
select is((select count(*)::int from public.citizens), 1, 'org B: own citizens only');
select is((select count(id)::int from public.messages), 1, 'org B: own messages only');
select is((select count(id)::int from public.jobs), 1, 'org B: own jobs only');
select is((select count(*)::int from public.animal_photos), 1, 'org B: own photos only');
reset role;

set local role anon;
select throws_ok($$select id from public.messages$$, '42501', null, 'anon cannot read messages');
select throws_ok($$select id from public.citizens$$, '42501', null, 'anon cannot read citizens');
select throws_ok($$select id from public.whatsapp_lines$$, '42501', null, 'anon cannot read lines');
reset role;

select * from finish();

rollback;
