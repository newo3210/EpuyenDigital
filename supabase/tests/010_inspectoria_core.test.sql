-- Inspectoría core: organizations extension, pet registry uniqueness, municipal ID, species check, no vision columns
begin;

create extension if not exists pgtap with schema extensions;

select plan(14);

-- ---------------------------------------------------------------------------
-- Organizations extended by the Inspectoría core migration (foundation owns the table)
-- ---------------------------------------------------------------------------
select has_column('public', 'organizations', 'timezone', 'organizations has timezone');
select col_default_is(
  'public', 'organizations', 'timezone', 'America/Argentina/Buenos_Aires'::text,
  'organizations.timezone defaults to America/Argentina/Buenos_Aires'
);
select has_column('public', 'organizations', 'updated_at', 'organizations has updated_at');

select ok(
  (select p.proconfig @> array['search_path=""']
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'set_updated_at'),
  'set_updated_at() keeps the hardened search_path = '''''
);

insert into public.organizations (id, name, slug)
values ('11111111-1111-4111-8111-111111111111', 'Test Org', 'test-org-pgtap');

update public.organizations
set updated_at = '2000-01-01T00:00:00Z'
where id = '11111111-1111-4111-8111-111111111111';

select lives_ok(
  $$update public.organizations set name = 'Test Org Renamed' where id = '11111111-1111-4111-8111-111111111111'$$,
  'service role renames an organization without trigger error'
);
select ok(
  (select updated_at > '2000-01-01T00:00:00Z' from public.organizations where id = '11111111-1111-4111-8111-111111111111'),
  'organization rename stamps updated_at'
);

-- ---------------------------------------------------------------------------
-- Vision traits removed (design D17)
-- ---------------------------------------------------------------------------
select hasnt_column('public', 'animals', 'distinctive_traits', 'animals has no distinctive_traits column');
select hasnt_column('public', 'animals', 'traits_status', 'animals has no traits_status column');

-- ---------------------------------------------------------------------------
-- Citizen phone uniqueness and municipal IDs
-- ---------------------------------------------------------------------------
insert into public.citizens (id, org_id, full_name, document_id, neighborhood, latitude, longitude, privacy_consent_at)
values (
  '22222222-2222-4222-8222-222222222222',
  '11111111-1111-4111-8111-111111111111',
  'Test Citizen',
  '30111222',
  'Centro',
  -42.1,
  -71.3,
  now()
);

insert into public.citizen_phones (org_id, citizen_id, phone_normalized)
values (
  '11111111-1111-4111-8111-111111111111',
  '22222222-2222-4222-8222-222222222222',
  '5499999999999'
);

select throws_ok(
  $$insert into public.citizen_phones (org_id, citizen_id, phone_normalized)
    values (
      '11111111-1111-4111-8111-111111111111',
      '22222222-2222-4222-8222-222222222222',
      '5499999999999'
    )$$,
  '23505',
  null,
  'citizen phone uniqueness per org'
);

insert into public.neighborhood_codes (org_id, neighborhood_normalized, code)
values ('11111111-1111-4111-8111-111111111111', 'centro', 'CENT');

select municipal_id
from public.complete_animal_registration(
  '11111111-1111-4111-8111-111111111111',
  '22222222-2222-4222-8222-222222222222',
  'Luna', 'dog', 'female', 'mestiza', 'medium', 'adulto',
  'yes', 'up_to_date', null, -42.1, -71.3, 'Centro'
);

select ok(
  exists (
    select 1 from public.animals
    where org_id = '11111111-1111-4111-8111-111111111111'
      and municipal_id like 'CENT-%-00001'
  ),
  'municipal id uses CENT prefix and seq 00001'
);

select municipal_id
from public.complete_animal_registration(
  '11111111-1111-4111-8111-111111111111',
  '22222222-2222-4222-8222-222222222222',
  'Michi', 'cat', 'male', 'naranjoso', 'small', 'cachorro',
  'no', 'unknown', null, null, null, 'Paraje Desconocido'
);

select ok(
  exists (
    select 1 from public.animals
    where org_id = '11111111-1111-4111-8111-111111111111'
      and municipal_id like 'EPU-%-00002'
      and rabies_status = 'unknown'
      and latitude is null
  ),
  'unknown barrio falls back to EPU, increments counter, stores rabies unknown without GPS'
);

select throws_ok(
  $$insert into public.animals (
      org_id, citizen_id, name, species, sex, breed_color, size, age_stage,
      sterilized, rabies_status, municipal_id, status
    ) values (
      '11111111-1111-4111-8111-111111111111',
      '22222222-2222-4222-8222-222222222222',
      'Caballo', 'horse', 'male', 'alazan', 'large', 'adulto',
      'no', 'pending', 'EPU-2099-99999', 'active'
    )$$,
  '23514',
  null,
  'species check rejects horse'
);

select is(
  (
    select last_seq from public.animal_id_counters
    where org_id = '11111111-1111-4111-8111-111111111111'
    order by year desc limit 1
  ),
  2,
  'counter incremented twice'
);

select col_has_default('public', 'registration_sessions', 'expires_at', 'session expiry default present');

select * from finish();

rollback;
