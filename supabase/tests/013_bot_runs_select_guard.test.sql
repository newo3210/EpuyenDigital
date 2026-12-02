-- Operator JWT cannot read operator-audience bot_runs by table SELECT.
begin;

create extension if not exists pgtap with schema extensions;

select plan(8);

insert into public.organizations (id, name, slug) values
  ('ffffffff-0000-4000-8000-0000000000ce', 'Org Runs', 'org-runs');

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-0000000000c4', 'runs.admin@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000c5', 'runs.lead@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000c6', 'runs.op@test.local', 'authenticated', 'authenticated');

insert into public.profiles (id, org_id, full_name, role, is_active) values
  ('00000000-0000-4000-8000-0000000000c4', 'ffffffff-0000-4000-8000-0000000000ce', 'Admin Runs', 'admin', true),
  ('00000000-0000-4000-8000-0000000000c5', 'ffffffff-0000-4000-8000-0000000000ce', 'Lead Runs', 'area_lead', true),
  ('00000000-0000-4000-8000-0000000000c6', 'ffffffff-0000-4000-8000-0000000000ce', 'Op Runs', 'operator', true);

insert into public.areas (id, org_id, name) values
  ('00000000-0000-4000-8000-0000000000d3', 'ffffffff-0000-4000-8000-0000000000ce', 'Accion Social');

insert into public.area_members (area_id, user_id, is_lead) values
  ('00000000-0000-4000-8000-0000000000d3', '00000000-0000-4000-8000-0000000000c5', true),
  ('00000000-0000-4000-8000-0000000000d3', '00000000-0000-4000-8000-0000000000c6', false);

insert into public.org_settings (org_id) values ('ffffffff-0000-4000-8000-0000000000ce');

insert into public.whatsapp_lines (id, org_id, name, display_phone, evolution_instance, status, default_area_id) values
  ('00000000-0000-4000-8000-0000000000e2', 'ffffffff-0000-4000-8000-0000000000ce', 'Linea Runs', '+5491100000089', 'runs-line', 'disconnected', '00000000-0000-4000-8000-0000000000d3');

insert into public.conversations (id, org_id, line_id, phone_normalized, area_id) values
  ('00000000-0000-4000-8000-0000000000f2', 'ffffffff-0000-4000-8000-0000000000ce', '00000000-0000-4000-8000-0000000000e2', '5492944000089', '00000000-0000-4000-8000-0000000000d3');

insert into public.bot_runs (org_id, conversation_id, decision, answer, sources, audience, actor_user_id) values
  (
    'ffffffff-0000-4000-8000-0000000000ce',
    '00000000-0000-4000-8000-0000000000f2',
    'answered',
    'respuesta ciudadana',
    '[]'::jsonb,
    'citizen',
    null
  ),
  (
    'ffffffff-0000-4000-8000-0000000000ce',
    '00000000-0000-4000-8000-0000000000f2',
    'answered',
    'borrador interno secreto',
    '[{"excerpt":"procedimiento interno"}]'::jsonb,
    'operator',
    '00000000-0000-4000-8000-0000000000c4'
  ),
  (
    'ffffffff-0000-4000-8000-0000000000ce',
    '00000000-0000-4000-8000-0000000000f2',
    'answered',
    'borrador del referente',
    '[{"excerpt":"nota del referente"}]'::jsonb,
    'operator',
    '00000000-0000-4000-8000-0000000000c5'
  );

select ok(
  not has_table_privilege('authenticated', 'public.bot_runs', 'SELECT'),
  'authenticated has no SELECT on bot_runs'
);

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c6","role":"authenticated"}', true);
set local role authenticated;

select throws_ok(
  $$select answer, sources from public.bot_runs where audience = 'operator'$$,
  '42501',
  'permission denied for table bot_runs',
  'JWT operator cannot select operator-audience bot_runs directly'
);

select is(
  (select count(*)::integer from public.list_bot_runs('00000000-0000-4000-8000-0000000000f2') where result_answer = 'respuesta ciudadana'),
  1,
  'thread RPC still returns the citizen run'
);

select is(
  (select count(*)::integer from public.list_bot_runs('00000000-0000-4000-8000-0000000000f2') where result_answer like 'borrador%'),
  0,
  'thread RPC hides operator drafts'
);

select is(
  (select count(*)::integer from public.list_operator_assistant_runs('00000000-0000-4000-8000-0000000000f2')),
  0,
  'another operator who can open the thread does not receive assistant drafts'
);

reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c5","role":"authenticated"}', true);
set local role authenticated;

select is(
  (select result_answer from public.list_operator_assistant_runs('00000000-0000-4000-8000-0000000000f2')),
  'borrador del referente',
  'area lead reads only their own assistant draft'
);

reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c4","role":"authenticated"}', true);
set local role authenticated;

select is(
  (select count(*)::integer from public.list_operator_assistant_runs('00000000-0000-4000-8000-0000000000f2')),
  2,
  'admin reads operator drafts through the RPC'
);

select is(
  (select count(*)::integer from public.list_bot_runs('00000000-0000-4000-8000-0000000000f2') where result_answer like 'borrador%'),
  0,
  'admin thread RPC still hides operator drafts'
);

select * from finish();
rollback;
