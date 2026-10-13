-- Areas and memberships: per-org slugs, org-consistent members, RLS helpers, admin-only writes (spec areas-membership)
begin;

create extension if not exists pgtap with schema extensions;

select plan(37);

-- ---------------------------------------------------------------------------
-- Fixtures (as postgres): org A (Inspectoría + Obras), org B (one area); admin, members, lead, inactive member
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
  ('00000000-0000-4000-8000-0000000000a6', 'a.off@users.org-a.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000b1', 'b.op@users.org-b.invalid', 'authenticated', 'authenticated');

insert into public.profiles (id, org_id, full_name, role, is_active, username) values
  ('00000000-0000-4000-8000-0000000000a1', 'aaaaaaaa-0000-4000-8000-000000000001', 'Admin A', 'admin', true, 'a.admin'),
  ('00000000-0000-4000-8000-0000000000a2', 'aaaaaaaa-0000-4000-8000-000000000001', 'Op Insp', 'operator', true, 'a.insp'),
  ('00000000-0000-4000-8000-0000000000a3', 'aaaaaaaa-0000-4000-8000-000000000001', 'Op Obras', 'operator', true, 'a.obras'),
  ('00000000-0000-4000-8000-0000000000a4', 'aaaaaaaa-0000-4000-8000-000000000001', 'Inactivo', 'operator', true, 'a.inactive'),
  ('00000000-0000-4000-8000-0000000000a5', 'aaaaaaaa-0000-4000-8000-000000000001', 'Lead Insp', 'area_lead', true, 'a.lead'),
  ('00000000-0000-4000-8000-0000000000a6', 'aaaaaaaa-0000-4000-8000-000000000001', 'Apagado', 'operator', false, 'a.off'),
  ('00000000-0000-4000-8000-0000000000b1', 'bbbbbbbb-0000-4000-8000-000000000001', 'Op B', 'operator', true, 'b.op');

insert into public.areas (id, org_id, name, slug) values
  ('a0000000-0000-4000-8000-00000000000a', 'aaaaaaaa-0000-4000-8000-000000000001', 'Inspectoría', 'inspectoria'),
  ('a0000000-0000-4000-8000-00000000000b', 'aaaaaaaa-0000-4000-8000-000000000001', 'Obras', 'obras'),
  ('b0000000-0000-4000-8000-00000000000a', 'bbbbbbbb-0000-4000-8000-000000000001', 'Inspectoría B', 'inspectoria');

insert into public.area_members (area_id, user_id, is_lead) values
  ('a0000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-0000000000a2', false),
  ('a0000000-0000-4000-8000-00000000000b', '00000000-0000-4000-8000-0000000000a3', true),
  ('a0000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-0000000000a4', false),
  ('a0000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-0000000000a5', false),
  ('b0000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-0000000000b1', false);

update public.profiles set is_active = false where id = '00000000-0000-4000-8000-0000000000a4';

-- ---------------------------------------------------------------------------
-- Schema and constraints
-- ---------------------------------------------------------------------------
select has_table('public', 'areas', 'areas table exists');
select has_table('public', 'area_members', 'area_members table exists');
select has_table('public', 'citizen_areas', 'citizen_areas table exists');

select throws_ok(
  $$insert into public.areas (org_id, name, slug) values ('aaaaaaaa-0000-4000-8000-000000000001', 'Otra', 'inspectoria')$$,
  '23505', null,
  'slug is unique per organization'
);
select throws_ok(
  $$insert into public.areas (org_id, name, slug) values ('aaaaaaaa-0000-4000-8000-000000000001', 'Mal', 'Inspectoría')$$,
  '23514', null,
  'slug pattern is enforced'
);
select throws_ok(
  $$insert into public.areas (org_id, name, slug, color) values ('aaaaaaaa-0000-4000-8000-000000000001', 'Color', 'color', 'red')$$,
  '23514', null,
  'color must be a lowercase hex value'
);
select throws_ok(
  $$insert into public.area_members (area_id, user_id) values ('a0000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-0000000000b1')$$,
  'P0001', 'AREA_MEMBER_ORG_MISMATCH',
  'cross-organization membership is rejected'
);
select throws_ok(
  $$insert into public.area_members (area_id, user_id) values ('a0000000-0000-4000-8000-00000000000b', '00000000-0000-4000-8000-0000000000a6')$$,
  'P0001', 'AREA_MEMBER_INACTIVE',
  'inactive profile cannot be added as member'
);

select ok(
  (select bool_and(p.prosecdef and p.provolatile = 's' and p.proconfig @> array['search_path=""'])
   from pg_proc p
   where p.pronamespace = 'public'::regnamespace
     and p.proname in ('current_area_ids', 'is_area_member', 'is_area_lead')),
  'area helpers are security definer, stable, search_path empty'
);
select is(
  (select count(*)::int from pg_proc where pronamespace = 'public'::regnamespace and proname in ('current_area_ids', 'is_area_member', 'is_area_lead')),
  3,
  'three area helpers exist'
);
select ok(
  not has_function_privilege('anon', 'public.is_area_member(uuid)', 'execute'),
  'anon cannot execute is_area_member'
);

-- ---------------------------------------------------------------------------
-- Member of Inspectoría only
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a2","role":"authenticated"}', true);
set local role authenticated;

select results_eq(
  $$select * from public.current_area_ids()$$,
  $$values ('a0000000-0000-4000-8000-00000000000a'::uuid)$$,
  'member of one area gets only that area id'
);
select ok(public.is_area_member('a0000000-0000-4000-8000-00000000000a'), 'member is member of Inspectoría');
select ok(not public.is_area_member('a0000000-0000-4000-8000-00000000000b'), 'member is not member of Obras');
select ok(not public.is_area_lead('a0000000-0000-4000-8000-00000000000a'), 'plain operator is not a lead');
select is(
  (select count(*)::int from public.areas),
  2,
  'operator sees the areas of its own organization only'
);
select throws_ok(
  $$insert into public.areas (org_id, name, slug) values ('aaaaaaaa-0000-4000-8000-000000000001', 'Nueva', 'nueva')$$,
  '42501', null,
  'operator cannot create areas'
);
select throws_ok(
  $$insert into public.area_members (area_id, user_id) values ('a0000000-0000-4000-8000-00000000000b', '00000000-0000-4000-8000-0000000000a2')$$,
  '42501', null,
  'operator cannot add members'
);
select results_eq(
  $$with u as (update public.areas set name = 'Hackeada' returning 1) select count(*)::int from u$$,
  $$values (0)$$,
  'operator updating areas affects zero rows'
);
select results_eq(
  $$with d as (delete from public.area_members returning 1) select count(*)::int from d$$,
  $$values (0)$$,
  'operator deleting memberships affects zero rows'
);

reset role;

-- ---------------------------------------------------------------------------
-- Leads: area_lead role + membership, or explicit is_lead flag
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a5","role":"authenticated"}', true);
set local role authenticated;
select ok(public.is_area_lead('a0000000-0000-4000-8000-00000000000a'), 'area_lead member leads Inspectoría');
select ok(not public.is_area_lead('a0000000-0000-4000-8000-00000000000b'), 'area_lead does not lead areas it is not a member of');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a3","role":"authenticated"}', true);
set local role authenticated;
select ok(public.is_area_lead('a0000000-0000-4000-8000-00000000000b'), 'operator flagged is_lead leads Obras');
reset role;

-- ---------------------------------------------------------------------------
-- Admin with no memberships
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;

select ok(public.is_area_member('a0000000-0000-4000-8000-00000000000a'), 'admin is member of every area of the org');
select results_eq(
  $$select * from public.current_area_ids() order by 1$$,
  $$values ('a0000000-0000-4000-8000-00000000000a'::uuid), ('a0000000-0000-4000-8000-00000000000b'::uuid)$$,
  'admin gets every area id of the org'
);
select ok(not public.is_area_member('b0000000-0000-4000-8000-00000000000a'), 'admin is not member of another org area');
select lives_ok(
  $$insert into public.areas (org_id, name, slug) values ('aaaaaaaa-0000-4000-8000-000000000001', 'Tránsito', 'transito')$$,
  'admin creates an area in its organization'
);
select throws_ok(
  $$insert into public.areas (org_id, name, slug) values ('bbbbbbbb-0000-4000-8000-000000000001', 'Intrusa', 'intrusa')$$,
  '42501', null,
  'admin cannot create an area in another organization'
);
select lives_ok(
  $$insert into public.area_members (area_id, user_id) values ('a0000000-0000-4000-8000-00000000000b', '00000000-0000-4000-8000-0000000000a2')$$,
  'admin adds a member'
);
select throws_ok(
  $$insert into public.area_members (area_id, user_id) values ('b0000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-0000000000b1')$$,
  '42501', null,
  'admin cannot add members to another organization area'
);
select results_eq(
  $$with d as (delete from public.area_members where area_id = 'a0000000-0000-4000-8000-00000000000b' and user_id = '00000000-0000-4000-8000-0000000000a2' returning 1) select count(*)::int from d$$,
  $$values (1)$$,
  'admin removes a member'
);

reset role;

-- ---------------------------------------------------------------------------
-- Inactive member and other organization
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a4","role":"authenticated"}', true);
set local role authenticated;
select ok(not public.is_area_member('a0000000-0000-4000-8000-00000000000a'), 'inactive member is not a member');
select is_empty($$select * from public.current_area_ids()$$, 'inactive member has no area ids');
select is_empty($$select 1 from public.area_members$$, 'inactive member sees no memberships');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
set local role authenticated;
select ok(not public.is_area_member('a0000000-0000-4000-8000-00000000000a'), 'org B operator is not member of org A area');
select is(
  (select count(*)::int from public.areas),
  1,
  'org B operator sees only org B areas'
);
select is(
  (select count(*)::int from public.area_members),
  1,
  'org B operator sees only org B memberships'
);
reset role;

select * from finish();

rollback;
