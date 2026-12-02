-- Audience policy: citizen search hides internal docs, cross-area share, role writes, no WhatsApp on attach.
begin;

create extension if not exists pgtap with schema extensions;

select plan(16);

insert into public.organizations (id, name, slug) values
  ('ffffffff-0000-4000-8000-0000000000aa', 'Org Audience', 'org-audience');

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-0000000000a1', 'aud.admin@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000a2', 'aud.lead@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000a3', 'aud.op@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000a4', 'aud.support@test.local', 'authenticated', 'authenticated');

insert into public.profiles (id, org_id, full_name, role, is_active) values
  ('00000000-0000-4000-8000-0000000000a1', 'ffffffff-0000-4000-8000-0000000000aa', 'Admin A', 'admin', true),
  ('00000000-0000-4000-8000-0000000000a2', 'ffffffff-0000-4000-8000-0000000000aa', 'Lead A', 'area_lead', true),
  ('00000000-0000-4000-8000-0000000000a3', 'ffffffff-0000-4000-8000-0000000000aa', 'Op A', 'operator', true),
  ('00000000-0000-4000-8000-0000000000a4', 'ffffffff-0000-4000-8000-0000000000aa', 'Support A', 'support', true);

insert into public.areas (id, org_id, name) values
  ('00000000-0000-4000-8000-0000000000b1', 'ffffffff-0000-4000-8000-0000000000aa', 'Obras'),
  ('00000000-0000-4000-8000-0000000000b2', 'ffffffff-0000-4000-8000-0000000000aa', 'Accion Social'),
  ('00000000-0000-4000-8000-0000000000b3', 'ffffffff-0000-4000-8000-0000000000aa', 'Otra');

insert into public.area_members (area_id, user_id, is_lead) values
  ('00000000-0000-4000-8000-0000000000b2', '00000000-0000-4000-8000-0000000000a2', true),
  ('00000000-0000-4000-8000-0000000000b2', '00000000-0000-4000-8000-0000000000a3', false);

insert into public.org_settings (org_id) values ('ffffffff-0000-4000-8000-0000000000aa');

insert into public.whatsapp_lines (id, org_id, name, display_phone, evolution_instance, status, default_area_id) values
  ('00000000-0000-4000-8000-0000000000d1', 'ffffffff-0000-4000-8000-0000000000aa', 'Linea A', '+5491100000099', 'aud-line', 'disconnected', '00000000-0000-4000-8000-0000000000b1');

insert into public.conversations (id, org_id, line_id, phone_normalized, area_id) values
  ('00000000-0000-4000-8000-0000000000e1', 'ffffffff-0000-4000-8000-0000000000aa', '00000000-0000-4000-8000-0000000000d1', '5492944000099', '00000000-0000-4000-8000-0000000000b2');

insert into public.tasks (id, org_id, title, audience, area_id, created_by, public_ref) values
  ('00000000-0000-4000-8000-0000000000f1', 'ffffffff-0000-4000-8000-0000000000aa', 'Compartir plano', 'area', '00000000-0000-4000-8000-0000000000b2', '00000000-0000-4000-8000-0000000000a3', 'T-AUD1');

select throws_ok(
  $$insert into public.knowledge_documents (org_id, title, visibility, citizen_use)
    values ('ffffffff-0000-4000-8000-0000000000aa', 'Malo', 'internal', 'attach')$$,
  '23514',
  'check rejects citizen attach on internal visibility'
);

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;

select throws_ok(
  $$select * from public.upsert_knowledge_document(
    null, 'Interno', 'text', 'secreto', null, '00000000-0000-4000-8000-0000000000b1', true, null,
    'internal', 'attach', 'summarize', '{}'::uuid[]
  )$$,
  'P0001',
  'INVALID_FIELD',
  'upsert rejects citizen attach on internal doc'
);

reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a2","role":"authenticated"}', true);
set local role authenticated;

select lives_ok(
  $$select * from public.upsert_knowledge_document(
    null, 'Guia social', 'text', 'textoaccionocialpublico', null, '00000000-0000-4000-8000-0000000000b2', true, null,
    'public_guidance', 'cite_title', 'cite', '{}'::uuid[]
  )$$,
  'area lead can upsert a document for an area they lead'
);

select throws_ok(
  $$select * from public.upsert_knowledge_document(
    null, 'Ajena', 'text', 'no', null, '00000000-0000-4000-8000-0000000000b1', true, null
  )$$,
  'P0001',
  'FORBIDDEN',
  'area lead cannot upsert another area'
);

reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a3","role":"authenticated"}', true);
set local role authenticated;

select throws_ok(
  $$select * from public.upsert_knowledge_document(
    null, 'No', 'text', 'x', null, '00000000-0000-4000-8000-0000000000b2', true, null
  )$$,
  'P0001',
  'FORBIDDEN',
  'operator cannot upsert knowledge'
);

reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a4","role":"authenticated"}', true);
set local role authenticated;

select throws_ok(
  $$select * from public.upsert_knowledge_document(
    null, 'No', 'text', 'x', null, null, true, null
  )$$,
  'P0001',
  'FORBIDDEN',
  'support cannot upsert knowledge'
);

reset role;

insert into public.knowledge_documents (
  id, org_id, title, source_kind, body_text, is_active, index_status, area_id,
  visibility, citizen_use, internal_use, share_with_area_ids
) values
  (
    '00000000-0000-4000-8000-0000000000c1',
    'ffffffff-0000-4000-8000-0000000000aa',
    'Manual interno',
    'text',
    'procedimientointernoepuyen',
    true,
    'ready',
    '00000000-0000-4000-8000-0000000000b1',
    'internal',
    'none',
    'share_cross_area',
    array['00000000-0000-4000-8000-0000000000b2']::uuid[]
  ),
  (
    '00000000-0000-4000-8000-0000000000c2',
    'ffffffff-0000-4000-8000-0000000000aa',
    'Rentas publico',
    'text',
    'horariorentaspublico',
    true,
    'ready',
    '00000000-0000-4000-8000-0000000000b1',
    'public_guidance',
    'summarize_only',
    'cite',
    '{}'::uuid[]
  );

insert into public.knowledge_chunks (org_id, document_id, chunk_index, content) values
  ('ffffffff-0000-4000-8000-0000000000aa', '00000000-0000-4000-8000-0000000000c1', 0, 'procedimientointernoepuyen obras'),
  ('ffffffff-0000-4000-8000-0000000000aa', '00000000-0000-4000-8000-0000000000c2', 0, 'horariorentaspublico de 8 a 14');

select is(
  (select count(*)::integer from public.search_knowledge_chunks(
    'ffffffff-0000-4000-8000-0000000000aa', 'procedimientointernoepuyen', 5, 'citizen', '{}', false, null
  )),
  0,
  'citizen search excludes internal documents'
);

select cmp_ok(
  (select count(*)::integer from public.search_knowledge_chunks(
    'ffffffff-0000-4000-8000-0000000000aa', 'horariorentaspublico', 5, 'citizen', '{}', false, null
  )),
  '>=',
  1,
  'citizen search returns public guidance'
);

select cmp_ok(
  (select count(*)::integer from public.search_knowledge_chunks(
    'ffffffff-0000-4000-8000-0000000000aa',
    'procedimientointernoepuyen',
    5,
    'operator',
    array['00000000-0000-4000-8000-0000000000b2']::uuid[],
    false,
    null
  )),
  '>=',
  1,
  'operator in a shared area can retrieve the document'
);

select is(
  (select count(*)::integer from public.search_knowledge_chunks(
    'ffffffff-0000-4000-8000-0000000000aa',
    'procedimientointernoepuyen',
    5,
    'operator',
    array['00000000-0000-4000-8000-0000000000b3']::uuid[],
    false,
    null
  )),
  0,
  'operator outside owner and share list cannot retrieve the document'
);

update public.knowledge_documents
set is_active = false
where id = '00000000-0000-4000-8000-0000000000c2';

select is(
  (select count(*)::integer from public.search_knowledge_chunks(
    'ffffffff-0000-4000-8000-0000000000aa', 'horariorentaspublico', 5, 'operator', '{}', true, null
  )),
  0,
  'inactive documents are excluded for every audience'
);

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;

select is(
  (select count(*)::integer from public.list_knowledge_documents(
    '00000000-0000-4000-8000-0000000000b1', null, null, null, false
  )),
  2,
  'area filter returns only documents owned by that area'
);

reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a3","role":"authenticated"}', true);
set local role authenticated;

select lives_ok(
  $$select * from public.attach_shared_knowledge(
    '00000000-0000-4000-8000-0000000000c1',
    '00000000-0000-4000-8000-0000000000f1',
    null,
    '00000000-0000-4000-8000-0000000000b2'
  )$$,
  'operator can attach a shareable document to a task'
);

select is(
  (select count(*)::integer from public.jobs
    where org_id = 'ffffffff-0000-4000-8000-0000000000aa' and job_type = 'send_outbound'),
  0,
  'attach does not enqueue citizen WhatsApp'
);

reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a4","role":"authenticated"}', true);
set local role authenticated;

select throws_ok(
  $$select * from public.attach_shared_knowledge(
    '00000000-0000-4000-8000-0000000000c1',
    '00000000-0000-4000-8000-0000000000f1',
    null,
    null
  )$$,
  'P0001',
  'FORBIDDEN',
  'support cannot attach knowledge'
);

reset role;

select is(
  (
    select audience::text from public.bot_runs
    where id = public.insert_bot_run(
      'ffffffff-0000-4000-8000-0000000000aa',
      '00000000-0000-4000-8000-0000000000e1',
      null,
      'answered',
      'Orientacion',
      '[]'::jsonb,
      0.8,
      null,
      null,
      null,
      null,
      '{}'::jsonb,
      'rules+rag',
      12,
      null,
      null,
      'citizen',
      null
    )
  ),
  'citizen',
  'bot run records citizen audience'
);

select * from finish();
rollback;
