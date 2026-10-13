-- animal-media storage: private bucket, MIME/size limits, reads only under {org_id}/{area_id}/ of the caller's areas (design D4)
begin;

create extension if not exists pgtap with schema extensions;

select plan(12);

-- ---------------------------------------------------------------------------
-- Fixtures (as postgres): org A (Inspectoría + Obras), org B; member, admin, inactive, other org
-- ---------------------------------------------------------------------------
insert into public.organizations (id, name, slug) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'Org A', 'org-a'),
  ('bbbbbbbb-0000-4000-8000-000000000001', 'Org B', 'org-b');

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-0000000000a1', 'a.admin@users.org-a.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000a2', 'a.insp@users.org-a.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000a4', 'a.inactive@users.org-a.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000b1', 'b.op@users.org-b.invalid', 'authenticated', 'authenticated');

insert into public.profiles (id, org_id, full_name, role, is_active, username) values
  ('00000000-0000-4000-8000-0000000000a1', 'aaaaaaaa-0000-4000-8000-000000000001', 'Admin A', 'admin', true, 'a.admin'),
  ('00000000-0000-4000-8000-0000000000a2', 'aaaaaaaa-0000-4000-8000-000000000001', 'Op Insp', 'operator', true, 'a.insp'),
  ('00000000-0000-4000-8000-0000000000a4', 'aaaaaaaa-0000-4000-8000-000000000001', 'Inactivo', 'operator', true, 'a.inactive'),
  ('00000000-0000-4000-8000-0000000000b1', 'bbbbbbbb-0000-4000-8000-000000000001', 'Op B', 'operator', true, 'b.op');

insert into public.areas (id, org_id, name, slug) values
  ('a0000000-0000-4000-8000-00000000000a', 'aaaaaaaa-0000-4000-8000-000000000001', 'Inspectoría', 'inspectoria'),
  ('a0000000-0000-4000-8000-00000000000b', 'aaaaaaaa-0000-4000-8000-000000000001', 'Obras', 'obras'),
  ('b0000000-0000-4000-8000-00000000000a', 'bbbbbbbb-0000-4000-8000-000000000001', 'Inspectoría B', 'inspectoria');

insert into public.area_members (area_id, user_id) values
  ('a0000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-0000000000a2'),
  ('a0000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-0000000000a4'),
  ('b0000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-0000000000b1');

update public.profiles set is_active = false where id = '00000000-0000-4000-8000-0000000000a4';

insert into storage.objects (bucket_id, name) values
  ('animal-media', 'aaaaaaaa-0000-4000-8000-000000000001/a0000000-0000-4000-8000-00000000000a/m1.jpg'),
  ('animal-media', 'aaaaaaaa-0000-4000-8000-000000000001/a0000000-0000-4000-8000-00000000000b/m2.jpg'),
  ('animal-media', 'aaaaaaaa-0000-4000-8000-000000000001/not-a-uuid/m3.jpg'),
  ('animal-media', 'bbbbbbbb-0000-4000-8000-000000000001/b0000000-0000-4000-8000-00000000000a/m4.jpg');

-- ---------------------------------------------------------------------------
-- Bucket configuration
-- ---------------------------------------------------------------------------
select results_eq(
  $$select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'animal-media'$$,
  $$values (false, 10485760::bigint, array['image/jpeg', 'image/png', 'image/webp']::text[])$$,
  'animal-media is private, 10 MB limit, JPEG/PNG/WebP only'
);

-- ---------------------------------------------------------------------------
-- Inspectoría member
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a2","role":"authenticated"}', true);
set local role authenticated;

select results_eq(
  $$select name from storage.objects where bucket_id = 'animal-media'$$,
  $$values ('aaaaaaaa-0000-4000-8000-000000000001/a0000000-0000-4000-8000-00000000000a/m1.jpg'::text)$$,
  'member reads only objects under its own org/area path (malformed paths ignored, no error)'
);
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('animal-media', 'aaaaaaaa-0000-4000-8000-000000000001/a0000000-0000-4000-8000-00000000000a/up.jpg')$$,
  '42501', null,
  'member cannot upload media'
);
select results_eq(
  $$with u as (update storage.objects set name = name || '.bak' where bucket_id = 'animal-media' returning 1) select count(*)::int from u$$,
  $$values (0)$$,
  'member cannot rename media'
);
reset role;

-- ---------------------------------------------------------------------------
-- Admin of org A, inactive member, org B operator, anon
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;
select is(
  (select count(*)::int from storage.objects where bucket_id = 'animal-media'),
  2,
  'admin reads every area path of its org'
);
select ok(
  not exists (select 1 from storage.objects where bucket_id = 'animal-media' and name like 'bbbbbbbb-%'),
  'admin cannot read another organization media'
);
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a4","role":"authenticated"}', true);
set local role authenticated;
select is(
  (select count(*)::int from storage.objects where bucket_id = 'animal-media'),
  0,
  'inactive member reads nothing'
);
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
set local role authenticated;
select results_eq(
  $$select name from storage.objects where bucket_id = 'animal-media'$$,
  $$values ('bbbbbbbb-0000-4000-8000-000000000001/b0000000-0000-4000-8000-00000000000a/m4.jpg'::text)$$,
  'org B operator reads only org B media'
);
reset role;

set local role anon;
select is(
  (select count(*)::int from storage.objects where bucket_id = 'animal-media'),
  0,
  'anon reads nothing'
);
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('animal-media', 'aaaaaaaa-0000-4000-8000-000000000001/a0000000-0000-4000-8000-00000000000a/anon.jpg')$$,
  '42501', null,
  'anon cannot upload media'
);
reset role;

-- ---------------------------------------------------------------------------
-- Avatars unaffected
-- ---------------------------------------------------------------------------
select is(
  (select public from storage.buckets where id = 'avatars'),
  true,
  'avatars bucket stays public'
);
select is(
  (select count(*)::int from storage.objects where bucket_id = 'animal-media'),
  4,
  'all fixture objects still exist after client attempts'
);

select * from finish();

rollback;
