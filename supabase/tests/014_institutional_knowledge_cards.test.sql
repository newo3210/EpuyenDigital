-- Institutional cards: operator cannot publish, draft cards stay out of citizen search.
begin;

create extension if not exists pgtap with schema extensions;

select plan(8);

insert into public.organizations (id, name, slug) values
  ('ffffffff-0000-4000-8000-0000000000cc', 'Org Cards', 'org-cards');

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-0000000000c1', 'cards.admin@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000c2', 'cards.lead@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000c3', 'cards.op@test.local', 'authenticated', 'authenticated');

insert into public.profiles (id, org_id, full_name, role, is_active) values
  ('00000000-0000-4000-8000-0000000000c1', 'ffffffff-0000-4000-8000-0000000000cc', 'Admin C', 'admin', true),
  ('00000000-0000-4000-8000-0000000000c2', 'ffffffff-0000-4000-8000-0000000000cc', 'Lead C', 'area_lead', true),
  ('00000000-0000-4000-8000-0000000000c3', 'ffffffff-0000-4000-8000-0000000000cc', 'Op C', 'operator', true);

insert into public.areas (id, org_id, name) values
  ('00000000-0000-4000-8000-0000000000d1', 'ffffffff-0000-4000-8000-0000000000cc', 'Rentas');

insert into public.area_members (area_id, user_id, is_lead) values
  ('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000c2', true),
  ('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000c3', false);

insert into public.knowledge_documents (
  id, org_id, title, source_kind, body_text, area_id, visibility, citizen_use, extraction_status, extracted_text, index_status
) values (
  '00000000-0000-4000-8000-0000000000e1',
  'ffffffff-0000-4000-8000-0000000000cc',
  'Tasas',
  'text',
  'Tasas vigentes',
  '00000000-0000-4000-8000-0000000000d1',
  'public_guidance',
  'cite_title',
  'ready',
  'Tasas vigentes',
  'ready'
);

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c2","role":"authenticated"}', true);
set local role authenticated;

select lives_ok(
  $$select * from public.upsert_knowledge_card(
      null,
      '00000000-0000-4000-8000-0000000000d1',
      'Tasas 2027',
      'tasas',
      'citizen',
      'Las tasas vigentes estan en la ordenanza.',
      '{}'::jsonb,
      null,
      '[{"documentId":"00000000-0000-4000-8000-0000000000e1","page":1,"section":"Art. 1"}]'::jsonb
    )$$,
  'area lead can create a draft card'
);

reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c3","role":"authenticated"}', true);
set local role authenticated;

select throws_ok(
  $$select * from public.publish_knowledge_card((select id from public.knowledge_cards limit 1))$$,
  'P0001',
  'FORBIDDEN',
  'operator cannot publish a card'
);

reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c2","role":"authenticated"}', true);
set local role authenticated;

select lives_ok(
  $$select * from public.set_knowledge_card_status((select id from public.knowledge_cards limit 1), 'draft', 'in_review', 'ready')$$,
  'lead can submit a draft for review'
);

reset role;

select is_empty(
  $$select result_card_id from public.search_published_citizen_cards(
      'ffffffff-0000-4000-8000-0000000000cc',
      'tasas',
      5
    )$$,
  'draft and in-review cards stay out of citizen search'
);

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c2","role":"authenticated"}', true);
set local role authenticated;

select lives_ok(
  $$select * from public.publish_knowledge_card((select id from public.knowledge_cards limit 1))$$,
  'owning area lead can publish a reviewed card'
);

reset role;

select isnt_empty(
  $$select result_card_id from public.search_published_citizen_cards(
      'ffffffff-0000-4000-8000-0000000000cc',
      'tasas',
      5
    )$$,
  'published citizen card is returned'
);

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c1","role":"authenticated"}', true);
set local role authenticated;

select lives_ok(
  $$select * from public.get_knowledge_document('00000000-0000-4000-8000-0000000000e1')$$,
  'staff can consult a catalogued document without a published card requirement on the document itself'
);

reset role;

select is(
  (select index_status::text from public.knowledge_documents where id = '00000000-0000-4000-8000-0000000000e1'),
  'ready',
  'index_status stays a processing state after card publication'
);

select * from finish();
rollback;
