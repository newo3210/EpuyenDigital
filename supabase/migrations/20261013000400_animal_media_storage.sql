-- animal-media storage (design D4/D8): private bucket with image-only limits; panel users
-- read objects under {org_id}/{area_id}/ of their areas; only the service role writes.

-- ---------------------------------------------------------------------------
-- Bucket - private, 10 MB, JPEG/PNG/WebP
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('animal-media', 'animal-media', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- ---------------------------------------------------------------------------
-- Read policy - text comparison so malformed folder names never raise cast errors
-- ---------------------------------------------------------------------------
create policy animal_media_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'animal-media'
    and (storage.foldername(name))[1] = public.current_org_id()::text
    and (storage.foldername(name))[2] in (select a::text from public.current_area_ids() as a)
  );
