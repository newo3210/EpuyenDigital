-- Animal enforcement: counters, deceased freeze, RLS, RPCs (design D2–D4b, D8)
begin;

create extension if not exists pgtap with schema extensions;

select plan(42);

-- ---------------------------------------------------------------------------
-- Fixtures (as postgres): org A (Inspectoría + Obras), org B; admin, member, Obras, org B
-- ---------------------------------------------------------------------------
insert into public.organizations (id, name, slug) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'Org A', 'org-a'),
  ('bbbbbbbb-0000-4000-8000-000000000001', 'Org B', 'org-b');

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-0000000000a1', 'a.admin@users.org-a.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000a2', 'a.insp@users.org-a.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000a3', 'a.obras@users.org-a.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000b1', 'b.op@users.org-b.invalid', 'authenticated', 'authenticated');

insert into public.profiles (id, org_id, full_name, role, is_active, username) values
  ('00000000-0000-4000-8000-0000000000a1', 'aaaaaaaa-0000-4000-8000-000000000001', 'Admin A', 'admin', true, 'a.admin'),
  ('00000000-0000-4000-8000-0000000000a2', 'aaaaaaaa-0000-4000-8000-000000000001', 'Op Insp', 'operator', true, 'a.insp'),
  ('00000000-0000-4000-8000-0000000000a3', 'aaaaaaaa-0000-4000-8000-000000000001', 'Op Obras', 'operator', true, 'a.obras'),
  ('00000000-0000-4000-8000-0000000000b1', 'bbbbbbbb-0000-4000-8000-000000000001', 'Op B', 'operator', true, 'b.op');

insert into public.areas (id, org_id, name, slug) values
  ('a0000000-0000-4000-8000-00000000000a', 'aaaaaaaa-0000-4000-8000-000000000001', 'Inspectoría', 'inspectoria'),
  ('a0000000-0000-4000-8000-00000000000b', 'aaaaaaaa-0000-4000-8000-000000000001', 'Obras', 'obras'),
  ('b0000000-0000-4000-8000-00000000000a', 'bbbbbbbb-0000-4000-8000-000000000001', 'Inspectoría B', 'inspectoria');

insert into public.area_members (area_id, user_id) values
  ('a0000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-0000000000a2'),
  ('a0000000-0000-4000-8000-00000000000b', '00000000-0000-4000-8000-0000000000a3'),
  ('b0000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-0000000000b1');

insert into public.citizens (id, org_id, full_name) values
  ('c0000000-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'Dueño Luna'),
  ('c0000000-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001', 'Dueño Toby'),
  ('c0000000-0000-4000-8000-000000000004', 'bbbbbbbb-0000-4000-8000-000000000001', 'Dueño Michi');

insert into public.citizen_areas (citizen_id, area_id, org_id) values
  ('c0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a', 'aaaaaaaa-0000-4000-8000-000000000001'),
  ('c0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-00000000000b', 'aaaaaaaa-0000-4000-8000-000000000001'),
  ('c0000000-0000-4000-8000-000000000004', 'b0000000-0000-4000-8000-00000000000a', 'bbbbbbbb-0000-4000-8000-000000000001');

insert into public.animals (id, org_id, area_id, citizen_id, name, species, sex, breed_color, size, age_stage, sterilized, rabies_status, municipal_id) values
  ('d0000000-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a', 'c0000000-0000-4000-8000-000000000001', 'Luna', 'dog', 'female', 'negra', 'medium', 'adulto', 'yes', 'pending', 'EPU-2026-90001'),
  ('d0000000-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000b', 'c0000000-0000-4000-8000-000000000002', 'Toby', 'dog', 'male', 'marron', 'large', 'adulto', 'no', 'pending', 'EPU-2026-90002'),
  ('d0000000-0000-4000-8000-000000000004', 'bbbbbbbb-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-00000000000a', 'c0000000-0000-4000-8000-000000000004', 'Michi', 'cat', 'female', 'gris', 'small', 'adulto', 'yes', 'pending', 'EPU-2026-90004');

-- Schema
select has_table('public', 'animal_attention_calls', 'attention calls table exists');
select has_table('public', 'animal_infractions', 'infractions table exists');
select has_table('public', 'animal_rabies_records', 'rabies records table exists');
select has_column('public', 'animals', 'attention_call_count', 'persisted attention counter');
select has_column('public', 'animals', 'infraction_count', 'persisted infraction counter');
select has_column('public', 'animals', 'last_rabies_on', 'last rabies date');
select has_column('public', 'animals', 'deceased_on', 'death date');

-- Inspectoría member: two attention calls persist the counter
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a2","role":"authenticated"}', true);
set local role authenticated;

select lives_ok(
  $$select public.record_animal_attention_call('d0000000-0000-4000-8000-000000000001')$$,
  'member records the first attention call'
);
select lives_ok(
  $$select public.record_animal_attention_call('d0000000-0000-4000-8000-000000000001')$$,
  'member records a second attention call'
);
select is(
  (select attention_call_count from public.animals where id = 'd0000000-0000-4000-8000-000000000001'),
  2,
  'attention_call_count is 2 after two calls'
);
select is(
  (select count(*)::int from public.animal_attention_calls where animal_id = 'd0000000-0000-4000-8000-000000000001' and voided_at is null),
  2,
  'two non-voided call rows exist'
);

select throws_ok(
  $$select public.record_animal_attention_call('d0000000-0000-4000-8000-000000000002')$$,
  'P0001', 'FORBIDDEN',
  'Inspectoría member cannot record on an Obras animal'
);

select throws_ok(
  $$select public.void_animal_attention_call(
    (select id from public.animal_attention_calls where animal_id = 'd0000000-0000-4000-8000-000000000001' limit 1),
    'error de carga'
  )$$,
  'P0001', 'FORBIDDEN',
  'operator cannot void an attention call'
);

select throws_ok(
  $$insert into public.animal_attention_calls (org_id, area_id, animal_id, citizen_id, recorded_by)
    values (
      'aaaaaaaa-0000-4000-8000-000000000001',
      'a0000000-0000-4000-8000-00000000000a',
      'd0000000-0000-4000-8000-000000000001',
      'c0000000-0000-4000-8000-000000000001',
      '00000000-0000-4000-8000-0000000000a2'
    )$$,
  '42501', null,
  'member cannot insert attention calls directly'
);

-- Infraction + rabies
select lives_ok(
  $$select public.record_animal_infraction(
    'd0000000-0000-4000-8000-000000000001',
    'aaaaaaaa-0000-4000-8000-000000000001/a0000000-0000-4000-8000-00000000000a/d0000000-0000-4000-8000-000000000001/infraction/acta.jpg',
    'image/jpeg',
    'acta.jpg'
  )$$,
  'member records an infraction'
);
select is(
  (select infraction_count from public.animals where id = 'd0000000-0000-4000-8000-000000000001'),
  1,
  'infraction_count is 1'
);

select lives_ok(
  $$select public.record_animal_rabies(
    'd0000000-0000-4000-8000-000000000001',
    'aaaaaaaa-0000-4000-8000-000000000001/a0000000-0000-4000-8000-00000000000a/d0000000-0000-4000-8000-000000000001/rabies/ficha.jpg',
    'image/jpeg',
    'ficha.jpg',
    '2026-03-01'
  )$$,
  'member records a rabies card'
);
select is(
  (select last_rabies_on from public.animals where id = 'd0000000-0000-4000-8000-000000000001'),
  '2026-03-01'::date,
  'last_rabies_on is the vaccination date'
);
select is(
  (select rabies_status from public.animals where id = 'd0000000-0000-4000-8000-000000000001'),
  'up_to_date',
  'rabies_status becomes up_to_date'
);

select lives_ok(
  $$select public.record_animal_rabies(
    'd0000000-0000-4000-8000-000000000001',
    'aaaaaaaa-0000-4000-8000-000000000001/a0000000-0000-4000-8000-00000000000a/d0000000-0000-4000-8000-000000000001/rabies/ficha-old.jpg',
    'image/jpeg',
    'ficha-old.jpg',
    '2025-01-01'
  )$$,
  'older rabies card is stored'
);
select is(
  (select last_rabies_on from public.animals where id = 'd0000000-0000-4000-8000-000000000001'),
  '2026-03-01'::date,
  'older card does not move last_rabies_on backwards'
);

select throws_ok(
  $$select public.record_animal_rabies(
    'd0000000-0000-4000-8000-000000000001',
    'aaaaaaaa-0000-4000-8000-000000000001/a0000000-0000-4000-8000-00000000000a/d0000000-0000-4000-8000-000000000001/rabies/future.jpg',
    'image/jpeg',
    'future.jpg',
    '2099-01-01'
  )$$,
  'P0001', 'INVALID_DATE',
  'future vaccination date is rejected'
);

select throws_ok(
  $$select public.record_animal_infraction(
    'd0000000-0000-4000-8000-000000000001',
    'wrong/path.jpg',
    'image/jpeg',
    'acta.jpg'
  )$$,
  'P0001', 'INVALID_FILE',
  'storage path must stay under org/area/animal/infraction'
);

select throws_ok(
  $$select public.mark_animal_deceased(
    'd0000000-0000-4000-8000-000000000001',
    '2099-01-01',
    'active'
  )$$,
  'P0001', 'INVALID_DATE',
  'future death date is rejected'
);

select lives_ok(
  $$select public.mark_animal_deceased(
    'd0000000-0000-4000-8000-000000000001',
    '2026-10-01',
    'active'
  )$$,
  'member marks the animal deceased'
);
select is(
  (select status from public.animals where id = 'd0000000-0000-4000-8000-000000000001'),
  'deceased',
  'status is deceased'
);

select throws_ok(
  $$select public.mark_animal_deceased(
    'd0000000-0000-4000-8000-000000000001',
    '2026-10-02',
    'deceased'
  )$$,
  'P0001', 'ALREADY_DECEASED',
  'second death is rejected'
);

select throws_ok(
  $$select public.record_animal_attention_call('d0000000-0000-4000-8000-000000000001')$$,
  'P0001', 'ANIMAL_DECEASED',
  'deceased animal cannot receive an attention call'
);
select throws_ok(
  $$select public.record_animal_infraction(
    'd0000000-0000-4000-8000-000000000001',
    'aaaaaaaa-0000-4000-8000-000000000001/a0000000-0000-4000-8000-00000000000a/d0000000-0000-4000-8000-000000000001/infraction/late.jpg',
    'image/jpeg',
    'late.jpg'
  )$$,
  'P0001', 'ANIMAL_DECEASED',
  'deceased animal cannot receive an infraction'
);
select throws_ok(
  $$select public.record_animal_rabies(
    'd0000000-0000-4000-8000-000000000001',
    'aaaaaaaa-0000-4000-8000-000000000001/a0000000-0000-4000-8000-00000000000a/d0000000-0000-4000-8000-000000000001/rabies/late.jpg',
    'image/jpeg',
    'late.jpg',
    '2026-04-01'
  )$$,
  'P0001', 'ANIMAL_DECEASED',
  'deceased animal cannot receive a rabies card'
);

select is(
  (select count(*)::int from public.animal_attention_calls where animal_id = 'd0000000-0000-4000-8000-000000000004'),
  0,
  'member does not see org B attention rows'
);
reset role;

-- Admin voids one call
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;

select lives_ok(
  $$select public.void_animal_attention_call(
    (select id from public.animal_attention_calls
     where animal_id = 'd0000000-0000-4000-8000-000000000001' and voided_at is null
     order by created_at limit 1),
    'carga duplicada'
  )$$,
  'admin voids one attention call'
);
select is(
  (select attention_call_count from public.animals where id = 'd0000000-0000-4000-8000-000000000001'),
  1,
  'counter drops to 1 after void'
);
select throws_ok(
  $$select public.void_animal_attention_call(
    (select id from public.animal_attention_calls
     where animal_id = 'd0000000-0000-4000-8000-000000000001' and voided_at is not null
     limit 1),
    'otra vez'
  )$$,
  'P0001', 'ALREADY_VOIDED',
  'already voided call is rejected'
);
select throws_ok(
  $$select public.void_animal_attention_call(
    (select id from public.animal_attention_calls
     where animal_id = 'd0000000-0000-4000-8000-000000000001' and voided_at is null
     limit 1),
    'x'
  )$$,
  'P0001', 'INVALID_REASON',
  'void reason shorter than 2 characters is rejected'
);
reset role;

-- Obras member isolation
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a3","role":"authenticated"}', true);
set local role authenticated;
select is(
  (select count(*)::int from public.animal_attention_calls),
  0,
  'Obras member sees no Inspectoría attention calls'
);
select is(
  (select count(*)::int from public.animal_infractions),
  0,
  'Obras member sees no Inspectoría infractions'
);
reset role;

-- Org B cannot touch org A
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$select public.record_animal_attention_call('d0000000-0000-4000-8000-000000000001')$$,
  'P0001', 'ANIMAL_NOT_FOUND',
  'org B cannot see org A animals'
);
select is((select count(*)::int from public.animal_infractions), 0, 'org B sees no org A infractions');
reset role;

-- Service role cannot delete events (append-only trigger)
set local role service_role;
select throws_ok(
  $$delete from public.animal_attention_calls$$,
  'P0001', 'APPEND_ONLY',
  'service role cannot delete attention calls'
);
select throws_ok(
  $$delete from public.animal_infractions$$,
  'P0001', 'APPEND_ONLY',
  'service role cannot delete infractions'
);
select throws_ok(
  $$update public.animal_rabies_records set original_filename = 'x'$$,
  'P0001', 'APPEND_ONLY',
  'service role cannot update rabies records'
);
reset role;

select * from finish();
rollback;
