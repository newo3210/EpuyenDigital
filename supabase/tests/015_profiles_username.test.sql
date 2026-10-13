-- Profiles username: pattern, case-insensitive uniqueness, immutable for every client (spec operator-auth)
begin;

create extension if not exists pgtap with schema extensions;

select plan(14);

-- ---------------------------------------------------------------------------
-- Fixtures (as postgres): org A admin + two operators
-- ---------------------------------------------------------------------------
insert into public.organizations (id, name, slug) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'Org A', 'org-a');

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-0000000000a1', 'admin@users.org-a.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000a2', 'ana@users.org-a.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000a3', 'juan@users.org-a.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000a4', 'probe@users.org-a.invalid', 'authenticated', 'authenticated');

insert into public.profiles (id, org_id, full_name, role, is_active, username) values
  ('00000000-0000-4000-8000-0000000000a1', 'aaaaaaaa-0000-4000-8000-000000000001', 'Admin A', 'admin', true, 'admin.a'),
  ('00000000-0000-4000-8000-0000000000a2', 'aaaaaaaa-0000-4000-8000-000000000001', 'Ana', 'operator', true, 'ana'),
  ('00000000-0000-4000-8000-0000000000a3', 'aaaaaaaa-0000-4000-8000-000000000001', 'Juan', 'operator', true, 'inspector.juan');

-- ---------------------------------------------------------------------------
-- Schema
-- ---------------------------------------------------------------------------
select has_column('public', 'profiles', 'username', 'profiles has username');
select col_not_null('public', 'profiles', 'username', 'profiles.username is not null');
select ok(
  exists (
    select 1 from pg_indexes
    where schemaname = 'public' and tablename = 'profiles'
      and indexdef ilike '%unique%' and indexdef ilike '%lower(username)%'
  ),
  'unique index on lower(username)'
);

-- ---------------------------------------------------------------------------
-- Pattern ^[a-z0-9][a-z0-9._-]{2,29}$
-- ---------------------------------------------------------------------------
select throws_ok(
  $$insert into public.profiles (id, org_id, full_name, username) values ('00000000-0000-4000-8000-0000000000a4', 'aaaaaaaa-0000-4000-8000-000000000001', 'Probe', 'Ana.Upper')$$,
  '23514', null,
  'uppercase username is rejected'
);
select throws_ok(
  $$insert into public.profiles (id, org_id, full_name, username) values ('00000000-0000-4000-8000-0000000000a4', 'aaaaaaaa-0000-4000-8000-000000000001', 'Probe', 'ab')$$,
  '23514', null,
  'username shorter than 3 characters is rejected'
);
select throws_ok(
  $$insert into public.profiles (id, org_id, full_name, username) values ('00000000-0000-4000-8000-0000000000a4', 'aaaaaaaa-0000-4000-8000-000000000001', 'Probe', '.ana')$$,
  '23514', null,
  'username starting with a symbol is rejected'
);
select throws_ok(
  $$insert into public.profiles (id, org_id, full_name, username) values ('00000000-0000-4000-8000-0000000000a4', 'aaaaaaaa-0000-4000-8000-000000000001', 'Probe', 'a2345678901234567890123456789012')$$,
  '23514', null,
  'username longer than 30 characters is rejected'
);
select throws_ok(
  $$insert into public.profiles (id, org_id, full_name) values ('00000000-0000-4000-8000-0000000000a4', 'aaaaaaaa-0000-4000-8000-000000000001', 'Probe')$$,
  '23502', null,
  'profile without username is rejected'
);
select throws_ok(
  $$insert into public.profiles (id, org_id, full_name, username) values ('00000000-0000-4000-8000-0000000000a4', 'aaaaaaaa-0000-4000-8000-000000000001', 'Probe', 'ana')$$,
  '23505', null,
  'duplicate username is rejected'
);

-- ---------------------------------------------------------------------------
-- No client can change a username (admins included)
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a2","role":"authenticated"}', true);
set local role authenticated;

select throws_ok(
  $$update public.profiles set username = 'ana.nueva' where id = '00000000-0000-4000-8000-0000000000a2'$$,
  'P0001', 'forbidden_column',
  'operator cannot rename own username'
);
select lives_ok(
  $$update public.profiles set full_name = 'Ana Pérez' where id = '00000000-0000-4000-8000-0000000000a2'$$,
  'operator can still update own full_name'
);

reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;

select throws_ok(
  $$update public.profiles set username = 'juan' where id = '00000000-0000-4000-8000-0000000000a3'$$,
  'P0001', 'forbidden_column',
  'admin cannot rename an operator username'
);

reset role;

select is(
  (select username from public.profiles where id = '00000000-0000-4000-8000-0000000000a3'),
  'inspector.juan',
  'username unchanged after client attempts'
);

-- Service role (trusted writer) may set it, e.g. during creation flows.
select lives_ok(
  $$update public.profiles set username = 'inspector.juan2' where id = '00000000-0000-4000-8000-0000000000a3'$$,
  'trusted database role can set a username'
);

select * from finish();

rollback;
