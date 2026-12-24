-- Keep extracted page rows on failed extraction so staff can see blank pages.
-- extracted_text still updates only when status is ready.

create or replace function public.set_knowledge_extraction(
  p_document_id uuid,
  p_extracted_text text,
  p_extracted_pages jsonb,
  p_status text,
  p_error text,
  p_extractor text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  next_status public.knowledge_extraction_status;
begin
  begin
    next_status := p_status::public.knowledge_extraction_status;
  exception when others then
    raise exception 'INVALID_FIELD' using errcode = 'P0001';
  end;
  update public.knowledge_documents
  set extracted_text = case when next_status = 'ready' then nullif(p_extracted_text, '') else extracted_text end,
      extracted_pages = coalesce(p_extracted_pages, extracted_pages),
      extraction_status = next_status,
      extraction_error = nullif(p_error, ''),
      extractor = nullif(p_extractor, '')
  where id = p_document_id;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
end;
$$;

revoke all on function public.set_knowledge_extraction(uuid, text, jsonb, text, text, text) from public, anon, authenticated;
grant execute on function public.set_knowledge_extraction(uuid, text, jsonb, text, text, text) to service_role;
