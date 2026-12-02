-- Direct chunk reads, document audience, upsert update, storage path ownership, citizen enqueue.
begin;

create extension if not exists pgtap with schema extensions;

select plan(16);

insert into public.organizations (id, name, slug) values
  ('ffffffff-0000-4000-8000-0000000000cc', 'Org Rls', 'org-rls'),
  ('ffffffff-0000-4000-8000-0000000000cd', 'Org Ajena', 'org-ajena');

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-0000000000c1', 'rls.admin@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000c2', 'rls.lead@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000c3', 'rls.op@test.local', 'authenticated', 'authenticated');

insert into public.profiles (id, org_id, full_name, role, is_active) values
  ('00000000-0000-4000-8000-0000000000c1', 'ffffffff-0000-4000-8000-0000000000cc', 'Admin R', 'admin', true),
  ('00000000-0000-4000-8000-0000000000c2', 'ffffffff-0000-4000-8000-0000000000cc', 'Lead R', 'area_lead', true),
  ('00000000-0000-4000-8000-0000000000c3', 'ffffffff-0000-4000-8000-0000000000cc', 'Op R', 'operator', true);

insert into public.areas (id, org_id, name) values
  ('00000000-0000-4000-8000-0000000000d1', 'ffffffff-0000-4000-8000-0000000000cc', 'Obras'),
  ('00000000-0000-4000-8000-0000000000d2', 'ffffffff-0000-4000-8000-0000000000cc', 'Accion Social'),
  ('00000000-0000-4000-8000-0000000000d9', 'ffffffff-0000-4000-8000-0000000000cd', 'Area Ajena');

insert into public.area_members (area_id, user_id, is_lead) values
  ('00000000-0000-4000-8000-0000000000d2', '00000000-0000-4000-8000-0000000000c2', true),
  ('00000000-0000-4000-8000-0000000000d2', '00000000-0000-4000-8000-0000000000c3', false);

insert into public.org_settings (org_id) values ('ffffffff-0000-4000-8000-0000000000cc');

insert into public.whatsapp_lines (id, org_id, name, display_phone, evolution_instance, status, default_area_id) values
  ('00000000-0000-4000-8000-0000000000e1', 'ffffffff-0000-4000-8000-0000000000cc', 'Linea R', '+5491100000088', 'rls-line', 'disconnected', '00000000-0000-4000-8000-0000000000d2');

insert into public.conversations (id, org_id, line_id, phone_normalized, area_id) values
  ('00000000-0000-4000-8000-0000000000f1', 'ffffffff-0000-4000-8000-0000000000cc', '00000000-0000-4000-8000-0000000000e1', '5492944000088', '00000000-0000-4000-8000-0000000000d2');

insert into public.knowledge_documents (
  id, org_id, title, source_kind, body_text, storage_path, is_active, index_status, area_id,
  visibility, citizen_use, internal_use, share_with_area_ids
) values
  (
    '00000000-0000-4000-8000-0000000000a1',
    'ffffffff-0000-4000-8000-0000000000cc',
    'Interno obras',
    'text',
    'procedimientointerno secreto',
    null,
    true,
    'ready',
    '00000000-0000-4000-8000-0000000000d1',
    'internal',
    'none',
    'summarize',
    '{}'::uuid[]
  ),
  (
    '00000000-0000-4000-8000-0000000000a2',
    'ffffffff-0000-4000-8000-0000000000cc',
    'Restringido obras',
    'text',
    'cuerpo restringido',
    null,
    true,
    'ready',
    '00000000-0000-4000-8000-0000000000d1',
    'restricted',
    'none',
    'cite',
    '{}'::uuid[]
  ),
  (
    '00000000-0000-4000-8000-0000000000a3',
    'ffffffff-0000-4000-8000-0000000000cc',
    'Guia publica',
    'text',
    'horariorentaspublico',
    null,
    true,
    'ready',
    '00000000-0000-4000-8000-0000000000d1',
    'public_guidance',
    'cite_title',
    'cite',
    '{}'::uuid[]
  ),
  (
    '00000000-0000-4000-8000-0000000000a4',
    'ffffffff-0000-4000-8000-0000000000cc',
    'Guia social',
    'text',
    'texto del area social',
    null,
    true,
    'ready',
    '00000000-0000-4000-8000-0000000000d2',
    'public_guidance',
    'cite_title',
    'cite',
    '{}'::uuid[]
  ),
  (
    '00000000-0000-4000-8000-0000000000a5',
    'ffffffff-0000-4000-8000-0000000000cc',
    'Formulario',
    'pdf',
    null,
    'ffffffff-0000-4000-8000-0000000000cc/form.pdf',
    true,
    'ready',
    '00000000-0000-4000-8000-0000000000d2',
    'public_guidance',
    'attach',
    'attach',
    '{}'::uuid[]
  );

insert into public.knowledge_chunks (org_id, document_id, chunk_index, content) values
  ('ffffffff-0000-4000-8000-0000000000cc', '00000000-0000-4000-8000-0000000000a1', 0, 'procedimientointerno secreto del area obras');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c3","role":"authenticated"}', true);
set local role authenticated;

select throws_ok(
  $$select content from public.knowledge_chunks$$,
  '42501',
  'permission denied for table knowledge_chunks',
  'JWT operator cannot select internal chunk content directly'
);

select is(
  (select count(*)::integer from public.knowledge_documents where id = '00000000-0000-4000-8000-0000000000a2'),
  0,
  'operator cannot read a restricted document from another area'
);

select is(
  (select count(*)::integer from public.knowledge_documents where id = '00000000-0000-4000-8000-0000000000a3'),
  1,
  'operator can still read public guidance'
);

reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c1","role":"authenticated"}', true);
set local role authenticated;

select is(
  (select count(*)::integer from public.knowledge_documents where id = '00000000-0000-4000-8000-0000000000a2'),
  1,
  'admin can read a restricted document'
);

select lives_ok(
  $$select * from public.upsert_knowledge_document(
    '00000000-0000-4000-8000-0000000000a3',
    'Guia publica actualizada',
    'text',
    'horariorentaspublico',
    null,
    '00000000-0000-4000-8000-0000000000d1',
    true,
    null,
    'public_guidance',
    'cite_title',
    'cite',
    '{}'::uuid[]
  )$$,
  'admin update does not raise an ambiguous title'
);

select is(
  (select title from public.knowledge_documents where id = '00000000-0000-4000-8000-0000000000a3'),
  'Guia publica actualizada',
  'admin update writes the new title'
);

select throws_ok(
  $$select * from public.upsert_knowledge_document(
    null, 'Ajena', 'text', 'cuerpo', 'ffffffff-0000-4000-8000-0000000000cd/file.pdf',
    '00000000-0000-4000-8000-0000000000d1', true, null
  )$$,
  'P0001',
  'INVALID_FIELD',
  'storage path outside the current org is rejected'
);

select throws_ok(
  $$select * from public.upsert_knowledge_document(
    null, 'Area ajena', 'text', 'cuerpo', null,
    '00000000-0000-4000-8000-0000000000d9', true, null
  )$$,
  'P0001',
  'INVALID_FIELD',
  'area from another org is rejected'
);

select throws_ok(
  $$select * from public.upsert_knowledge_document(
    null, 'Share ajeno', 'text', 'cuerpo', null,
    '00000000-0000-4000-8000-0000000000d1', true, null,
    'public_guidance', 'cite_title', 'share_cross_area',
    array['00000000-0000-4000-8000-0000000000d9']::uuid[]
  )$$,
  'P0001',
  'INVALID_FIELD',
  'share target from another org is rejected'
);

reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c2","role":"authenticated"}', true);
set local role authenticated;

select throws_ok(
  $$select * from public.upsert_knowledge_document(
    '00000000-0000-4000-8000-0000000000a3',
    'No',
    'text',
    'x',
    null,
    '00000000-0000-4000-8000-0000000000d1',
    true,
    null
  )$$,
  'P0001',
  'FORBIDDEN',
  'area lead cannot update a document in another area'
);

select lives_ok(
  $$select * from public.upsert_knowledge_document(
    '00000000-0000-4000-8000-0000000000a4',
    'Guia social actualizada',
    'text',
    'texto del area social',
    'ffffffff-0000-4000-8000-0000000000cc/social.txt',
    '00000000-0000-4000-8000-0000000000d2',
    true,
    null
  )$$,
  'area lead can update a document in an area they lead'
);

select is(
  (select title from public.knowledge_documents where id = '00000000-0000-4000-8000-0000000000a4'),
  'Guia social actualizada',
  'area lead update writes the new title'
);

reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c3","role":"authenticated"}', true);
set local role authenticated;

select throws_ok(
  $$select * from public.enqueue_citizen_knowledge_send(
    '00000000-0000-4000-8000-0000000000f1',
    '00000000-0000-4000-8000-0000000000a1',
    'adjunto interno'
  )$$,
  'P0001',
  'FORBIDDEN',
  'citizen send rejects an internal document'
);

select lives_ok(
  $$select * from public.enqueue_citizen_knowledge_send(
    '00000000-0000-4000-8000-0000000000f1',
    '00000000-0000-4000-8000-0000000000a5',
    'formulario publico'
  )$$,
  'citizen send enqueues a public attachable document'
);

reset role;

select is(
  (
    select payload ? 'mediaPath'
    from public.jobs
    where org_id = 'ffffffff-0000-4000-8000-0000000000cc'
      and job_type = 'send_outbound'
    order by created_at desc
    limit 1
  ),
  false,
  'citizen knowledge job does not carry a client media path'
);

select is(
  (
    select payload->>'knowledgeDocumentId'
    from public.jobs
    where org_id = 'ffffffff-0000-4000-8000-0000000000cc'
      and job_type = 'send_outbound'
    order by created_at desc
    limit 1
  ),
  '00000000-0000-4000-8000-0000000000a5',
  'citizen knowledge job points at the document row'
);

select * from finish();
rollback;
