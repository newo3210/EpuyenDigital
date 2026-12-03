-- inspectoria-files storage: private bucket, MIME/size limits, select+insert under {org}/{area}
begin;

create extension if not exists pgtap with schema extensions;

select plan(8);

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

insert into storage.objects (bucket_id, name) values
  ('inspectoria-files', 'aaaaaaaa-0000-4000-8000-000000000001/a0000000-0000-4000-8000-00000000000a/d1/infraction/a.jpg'),
  ('inspectoria-files', 'aaaaaaaa-0000-4000-8000-000000000001/a0000000-0000-4000-8000-00000000000b/d2/infraction/b.jpg'),
  ('inspectoria-files', 'bbbbbbbb-0000-4000-8000-000000000001/b0000000-0000-4000-8000-00000000000a/d4/infraction/c.jpg');

select results_eq(
  $$select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'inspectoria-files'$$,
  $$values (false, 10485760::bigint, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']::text[])$$,
  'inspectoria-files is private, 10 MB, JPEG/PNG/WebP/PDF'
);

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a2","role":"authenticated"}', true);
set local role authenticated;

select results_eq(
  $$select name from storage.objects where bucket_id = 'inspectoria-files'$$,
  $$values ('aaaaaaaa-0000-4000-8000-000000000001/a0000000-0000-4000-8000-00000000000a/d1/infraction/a.jpg'::text)$$,
  'member reads only objects under its org/area path'
);
select lives_ok(
  $$insert into storage.objects (bucket_id, name) values (
    'inspectoria-files',
    'aaaaaaaa-0000-4000-8000-000000000001/a0000000-0000-4000-8000-00000000000a/d1/infraction/up.jpg'
  )$$,
  'member can upload under its area prefix'
);
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values (
    'inspectoria-files',
    'aaaaaaaa-0000-4000-8000-000000000001/a0000000-0000-4000-8000-00000000000b/d2/infraction/no.jpg'
  )$$,
  '42501', null,
  'member cannot upload under another area'
);
select results_eq(
  $$with u as (update storage.objects set name = name || '.bak' where bucket_id = 'inspectoria-files' returning 1)
    select count(*)::int from u$$,
  $$values (0)$$,
  'member cannot rename inspectoria files'
);
select throws_ok(
  $$delete from storage.objects where bucket_id = 'inspectoria-files'$$,
  '42501',
  'Direct deletion from storage tables is not allowed. Use the Storage API instead.',
  'member cannot delete inspectoria files'
);
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
set local role authenticated;
select is(
  (select count(*)::int from storage.objects where bucket_id = 'inspectoria-files'),
  1,
  'org B member sees only its own object'
);
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;
select is(
  (select count(*)::int from storage.objects where bucket_id = 'inspectoria-files'),
  3,
  'admin of org A reads Inspectoría and Obras objects, not org B'
);
reset role;

select * from finish();
rollback;
