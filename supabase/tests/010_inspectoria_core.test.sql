-- Inspectoría core: organizations extension, pet registry uniqueness, municipal ID, species check, no vision columns
begin;

create extension if not exists pgtap with schema extensions;

select plan(30);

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

-- Area, line and settings used by the completion functions (privacy notice v2 to prove it is copied).
insert into public.areas (id, org_id, name, slug)
values ('a1111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-111111111111', 'Inspectoría', 'inspectoria');

insert into public.organizations (id, name, slug)
values ('99999999-9999-4999-8999-999999999999', 'Other Org', 'other-org-pgtap');
insert into public.areas (id, org_id, name, slug)
values ('a9999999-9999-4999-8999-999999999999', '99999999-9999-4999-8999-999999999999', 'Otra', 'otra');

insert into public.org_settings (org_id, privacy_notice_version)
values ('11111111-1111-4111-8111-111111111111', 'v2');

insert into public.whatsapp_lines (id, org_id, area_id, name, display_phone, evolution_instance)
values ('13131313-1313-4313-8313-131313131313', '11111111-1111-4111-8111-111111111111', 'a1111111-1111-4111-8111-111111111111', 'Insp', '+540000000001', 'core-pgtap');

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
  'a1111111-1111-4111-8111-111111111111',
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
  'a1111111-1111-4111-8111-111111111111',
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
      org_id, area_id, citizen_id, name, species, sex, breed_color, size, age_stage,
      sterilized, rabies_status, municipal_id, status
    ) values (
      '11111111-1111-4111-8111-111111111111',
      'a1111111-1111-4111-8111-111111111111',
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

-- ---------------------------------------------------------------------------
-- Area wiring on direct completion (design D2 registration_area_wiring)
-- ---------------------------------------------------------------------------
select is(
  (select count(*)::int from public.animals where org_id = '11111111-1111-4111-8111-111111111111' and area_id = 'a1111111-1111-4111-8111-111111111111'),
  2,
  'completed animals carry the area'
);
select is(
  (select count(*)::int from public.citizen_areas where citizen_id = '22222222-2222-4222-8222-222222222222'),
  1,
  'citizen linked to the area exactly once across two completions'
);
select is(
  (select privacy_notice_version from public.citizens where id = '22222222-2222-4222-8222-222222222222'),
  'v2',
  'completion stores the current privacy notice version on the citizen'
);
select ok(
  (select count(distinct municipal_id) = count(*) from public.animals where org_id = '11111111-1111-4111-8111-111111111111'),
  'municipal ids are distinct'
);
select ok(
  exists (
    select 1 from pg_indexes
    where schemaname = 'public' and tablename = 'animals'
      and indexdef ilike '%unique%' and indexdef ilike '%(org_id, municipal_id)%'
  ),
  'unique (org_id, municipal_id) backs concurrent completions'
);
select ok(
  (select pg_get_functiondef(p.oid) ilike '%for update%'
   from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'complete_animal_registration'),
  'counter row is locked FOR UPDATE inside complete_animal_registration'
);
select throws_ok(
  $$select * from public.complete_animal_registration(
      '11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222',
      'a9999999-9999-4999-8999-999999999999',
      'Intrusa', 'dog', 'female', 'x', 'small', 'adulto', 'no', 'pending', null, null, null, null)$$,
  '23503', null,
  'area of another organization is rejected'
);
select hasnt_function(
  'public', 'complete_animal_registration',
  array['uuid', 'uuid', 'text', 'text', 'text', 'text', 'text', 'text', 'text', 'text', 'text', 'numeric', 'numeric', 'text'],
  'old signature without area is dropped'
);
select col_not_null('public', 'animals', 'area_id', 'animals.area_id is not null');
select col_not_null('public', 'animal_photos', 'area_id', 'animal_photos.area_id is not null');

-- ---------------------------------------------------------------------------
-- Session path: upsert links the citizen on first contact; finalize completes once
-- ---------------------------------------------------------------------------
insert into public.citizens (id, org_id, full_name)
values ('33333333-3333-4333-8333-333333333333', '11111111-1111-4111-8111-111111111111', 'Second Citizen');

select lives_ok(
  $$select public.upsert_registration_session(
      '44444444-4444-4444-8444-444444444444', '11111111-1111-4111-8111-111111111111',
      '13131313-1313-4313-8313-131313131313', '5491111111111', 'photos',
      '{"citizenId":"33333333-3333-4333-8333-333333333333"}'::jsonb, now() + interval '1 day')$$,
  'session upsert with a citizen id succeeds'
);
select results_eq(
  $$select area_id from public.citizen_areas where citizen_id = '33333333-3333-4333-8333-333333333333'$$,
  $$values ('a1111111-1111-4111-8111-111111111111'::uuid)$$,
  'session upsert links the citizen to the line area'
);

select lives_ok(
  $$select * from public.finalize_registration_completion(
      '44444444-4444-4444-8444-444444444444', '33333333-3333-4333-8333-333333333333',
      '{"animalName":"Firulais","species":"dog","sex":"male","breedColor":"negro","size":"large","ageStage":"adulto","sterilized":"no","rabiesStatus":"pending","neighborhood":"Centro"}'::jsonb,
      '[{"kind":"animal","storage_path":"11111111-1111-4111-8111-111111111111/a1111111-1111-4111-8111-111111111111/p.jpg"}]'::jsonb)$$,
  'finalize completes the session'
);
select results_eq(
  $$select a.area_id, p.area_id from public.animals a join public.animal_photos p on p.animal_id = a.id where a.name = 'Firulais'$$,
  $$values ('a1111111-1111-4111-8111-111111111111'::uuid, 'a1111111-1111-4111-8111-111111111111'::uuid)$$,
  'finalized animal and photo carry the session area'
);
select is(
  (select already_done from public.finalize_registration_completion(
      '44444444-4444-4444-8444-444444444444', '33333333-3333-4333-8333-333333333333', '{}'::jsonb, '[]'::jsonb)),
  true,
  'second finalize is idempotent'
);
select results_eq(
  $$select (select count(*)::int from public.animals where name = 'Firulais'),
           (select count(*)::int from public.citizen_areas where citizen_id = '33333333-3333-4333-8333-333333333333'),
           (select privacy_notice_version from public.citizens where id = '33333333-3333-4333-8333-333333333333')$$,
  $$values (1, 1, 'v2'::text)$$,
  'one animal, one area link and the privacy version after finalize'
);

select * from finish();

rollback;
