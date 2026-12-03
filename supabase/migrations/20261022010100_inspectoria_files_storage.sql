-- inspectoria-files storage: private bucket for infraction and rabies documents
-- (JPEG/PNG/WebP/PDF, 10 MB). Area members may read and insert under {org}/{area}/.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'inspectoria-files',
  'inspectoria-files',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy inspectoria_files_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'inspectoria-files'
    and (storage.foldername(name))[1] = public.current_org_id()::text
    and (storage.foldername(name))[2] in (select a::text from public.current_area_ids() as a)
  );

create policy inspectoria_files_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'inspectoria-files'
    and (storage.foldername(name))[1] = public.current_org_id()::text
    and (storage.foldername(name))[2] in (select a::text from public.current_area_ids() as a)
  );
