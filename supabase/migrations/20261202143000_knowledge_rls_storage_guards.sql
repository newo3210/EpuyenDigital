-- Round 1: close direct chunk reads, fix upsert assignment, own the storage path.
-- Does not edit the archived chatbot migration. Already-applied databases pick this up next.

-- Caller-scoped document visibility - operator predicate, not an org-wide read of every body.
create or replace function public.knowledge_document_visible_to_caller(
  p_visibility public.knowledge_visibility,
  p_citizen_use public.knowledge_citizen_use,
  p_internal_use public.knowledge_internal_use,
  p_area_id uuid,
  p_share_with_area_ids uuid[]
) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.knowledge_matches_audience(
    p_visibility,
    p_citizen_use,
    p_internal_use,
    p_area_id,
    p_share_with_area_ids,
    'operator',
    coalesce((select array_agg(a) from public.current_area_ids() as a), '{}'::uuid[]),
    coalesce(public.current_user_role() = 'admin', false)
  );
$$;

revoke all on function public.knowledge_document_visible_to_caller(public.knowledge_visibility, public.knowledge_citizen_use, public.knowledge_internal_use, uuid, uuid[]) from public, anon;
grant execute on function public.knowledge_document_visible_to_caller(public.knowledge_visibility, public.knowledge_citizen_use, public.knowledge_internal_use, uuid, uuid[]) to authenticated, service_role;

-- Chunks are retrieval units. Authenticated reads go through search RPCs only.
drop policy if exists knowledge_chunks_select_org on public.knowledge_chunks;
revoke select on table public.knowledge_chunks from public, anon, authenticated;

drop policy if exists knowledge_documents_select_org on public.knowledge_documents;
drop policy if exists knowledge_documents_select_audience on public.knowledge_documents;
create policy knowledge_documents_select_audience on public.knowledge_documents
  for select to authenticated
  using (
    org_id = public.current_org_id()
    and public.knowledge_document_visible_to_caller(
      visibility,
      citizen_use,
      internal_use,
      area_id,
      share_with_area_ids
    )
  );

-- Upsert - unambiguous title, org-owned storage path, areas that belong to the org.
create or replace function public.upsert_knowledge_document(
  p_id uuid,
  p_title text,
  p_source_kind text,
  p_body_text text,
  p_storage_path text,
  p_area_id uuid,
  p_is_active boolean,
  p_valid_until timestamptz,
  p_visibility text default 'public_guidance',
  p_citizen_use text default 'cite_title',
  p_internal_use text default 'cite',
  p_share_with_area_ids uuid[] default '{}'
)
returns table (result_id uuid, result_hint text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  v_title text := regexp_replace(coalesce(p_title, ''), '^[[:space:]]+|[[:space:]]+$', '', 'g');
  v_storage text := nullif(btrim(coalesce(p_storage_path, '')), '');
  kind public.knowledge_source_kind;
  vis public.knowledge_visibility;
  cuse public.knowledge_citizen_use;
  iuse public.knowledge_internal_use;
  shares uuid[] := coalesce(p_share_with_area_ids, '{}');
  new_id uuid;
  existing_area uuid;
begin
  if uid is null then
    perform public.inbox_raise('FORBIDDEN');
  end if;
  if p_id is null then
    if not public.knowledge_actor_can_write(p_area_id) then
      perform public.inbox_raise('FORBIDDEN');
    end if;
  else
    select d.area_id into existing_area
    from public.knowledge_documents d
    where d.id = p_id and d.org_id = public.current_org_id();
    if not found then
      perform public.inbox_raise('NOT_FOUND');
    end if;
    if not public.knowledge_actor_can_write(existing_area)
       or not public.knowledge_actor_can_write(p_area_id) then
      perform public.inbox_raise('FORBIDDEN');
    end if;
  end if;
  if v_title = '' then
    perform public.inbox_raise('INVALID_FIELD');
  end if;
  if p_area_id is not null and not exists (
    select 1 from public.areas a
    where a.id = p_area_id and a.org_id = public.current_org_id()
  ) then
    perform public.inbox_raise('INVALID_FIELD');
  end if;
  if exists (
    select 1
    from unnest(shares) as share_area(id)
    where not exists (
      select 1 from public.areas a
      where a.id = share_area.id and a.org_id = public.current_org_id()
    )
  ) then
    perform public.inbox_raise('INVALID_FIELD');
  end if;
  if v_storage is not null and (
    position('..' in v_storage) > 0
    or v_storage like '%\%'
    or v_storage not like public.current_org_id()::text || '/%'
  ) then
    perform public.inbox_raise('INVALID_FIELD');
  end if;
  begin
    kind := coalesce(nullif(p_source_kind, ''), 'text')::public.knowledge_source_kind;
    vis := coalesce(nullif(p_visibility, ''), 'public_guidance')::public.knowledge_visibility;
    cuse := coalesce(nullif(p_citizen_use, ''), 'cite_title')::public.knowledge_citizen_use;
    iuse := coalesce(nullif(p_internal_use, ''), 'cite')::public.knowledge_internal_use;
  exception when others then
    perform public.inbox_raise('INVALID_FIELD');
  end;
  if cuse = 'attach' and vis is distinct from 'public_guidance' then
    perform public.inbox_raise('INVALID_FIELD');
  end if;
  if p_id is null then
    insert into public.knowledge_documents (
      org_id, title, source_kind, body_text, storage_path, area_id, is_active, valid_until,
      created_by, index_status, visibility, citizen_use, internal_use, share_with_area_ids
    ) values (
      public.current_org_id(), v_title, kind, nullif(p_body_text, ''), v_storage, p_area_id,
      coalesce(p_is_active, true), p_valid_until, uid, 'pending', vis, cuse, iuse, shares
    ) returning id into new_id;
  else
    update public.knowledge_documents
    set title = v_title,
        source_kind = kind,
        body_text = nullif(p_body_text, ''),
        storage_path = coalesce(v_storage, storage_path),
        area_id = p_area_id,
        is_active = coalesce(p_is_active, is_active),
        valid_until = p_valid_until,
        visibility = vis,
        citizen_use = cuse,
        internal_use = iuse,
        share_with_area_ids = shares,
        index_status = 'pending',
        indexed_at = null,
        index_error = null
    where id = p_id and org_id = public.current_org_id()
    returning id into new_id;
    if new_id is null then
      perform public.inbox_raise('NOT_FOUND');
    end if;
  end if;
  insert into public.jobs (org_id, job_type, payload, status)
  values (
    public.current_org_id(),
    'index_document',
    jsonb_build_object('type', 'index_document', 'documentId', new_id, 'orgId', public.current_org_id()),
    'pending'
  );
  result_id := new_id;
  result_hint := 'ok';
  return next;
end;
$$;

-- Citizen file send - path comes from the row. The payload cannot smuggle another object.
create or replace function public.enqueue_citizen_knowledge_send(
  p_conversation_id uuid,
  p_document_id uuid,
  p_text text
)
returns table (result_job_id uuid, result_hint text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  role public.user_role := public.current_user_role();
  v_text text := regexp_replace(coalesce(p_text, ''), '^[[:space:]]+|[[:space:]]+$', '', 'g');
  doc public.knowledge_documents;
  conv public.conversations;
  job_id uuid;
begin
  if auth.uid() is null or role is null or role not in ('admin', 'area_lead', 'operator') then
    perform public.inbox_raise('FORBIDDEN');
  end if;
  if v_text = '' or char_length(v_text) > 4096 then
    perform public.inbox_raise('INVALID_FIELD');
  end if;
  select * into conv from public.conversations where id = p_conversation_id;
  if not found or conv.org_id is distinct from public.current_org_id() then
    perform public.inbox_raise('NOT_FOUND');
  end if;
  if not public.conversation_visible_to_caller(conv) then
    perform public.inbox_raise('FORBIDDEN');
  end if;
  if conv.phone_normalized !~ '^549[0-9]+$' or conv.line_id is null then
    perform public.inbox_raise('INVALID_FIELD');
  end if;
  select * into doc
  from public.knowledge_documents
  where id = p_document_id and org_id = public.current_org_id();
  if not found then
    perform public.inbox_raise('NOT_FOUND');
  end if;
  if doc.visibility is distinct from 'public_guidance'
     or doc.citizen_use is distinct from 'attach'
     or not doc.is_active
     or (doc.valid_until is not null and doc.valid_until <= now())
     or doc.storage_path is null
     or position('..' in doc.storage_path) > 0
     or doc.storage_path not like public.current_org_id()::text || '/%'
  then
    perform public.inbox_raise('FORBIDDEN');
  end if;
  insert into public.jobs (org_id, job_type, payload, status)
  values (
    public.current_org_id(),
    'send_outbound',
    jsonb_build_object(
      'type', 'send_outbound',
      'lineId', conv.line_id,
      'phone', conv.phone_normalized,
      'text', v_text,
      'senderKind', 'operator',
      'knowledgeDocumentId', doc.id
    ),
    'pending'
  )
  returning id into job_id;
  result_job_id := job_id;
  result_hint := 'ok';
  return next;
end;
$$;

-- Panel enqueues the operator job. Areas and admin flag come from the caller, not the browser.
create or replace function public.enqueue_assistant_ask(
  p_question text,
  p_conversation_id uuid default null,
  p_recorded_run_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  role public.user_role := public.current_user_role();
  uid uuid := auth.uid();
  v_question text := regexp_replace(coalesce(p_question, ''), '^[[:space:]]+|[[:space:]]+$', '', 'g');
  areas uuid[];
  conv public.conversations;
  job_id uuid;
begin
  if uid is null or role is null or role not in ('admin', 'area_lead', 'operator', 'support') then
    perform public.inbox_raise('FORBIDDEN');
  end if;
  if char_length(v_question) < 2 then
    perform public.inbox_raise('INVALID_FIELD');
  end if;
  if p_conversation_id is not null then
    select * into conv from public.conversations where id = p_conversation_id;
    if not found or conv.org_id is distinct from public.current_org_id() then
      perform public.inbox_raise('NOT_FOUND');
    end if;
    if not public.conversation_visible_to_caller(conv) then
      perform public.inbox_raise('FORBIDDEN');
    end if;
  end if;
  if p_recorded_run_id is not null and not exists (
    select 1 from public.bot_runs r
    where r.id = p_recorded_run_id
      and r.org_id = public.current_org_id()
      and r.actor_user_id = uid
      and r.audience = 'operator'
  ) then
    perform public.inbox_raise('NOT_FOUND');
  end if;
  select coalesce(array_agg(a), '{}'::uuid[]) into areas from public.current_area_ids() as a;
  insert into public.jobs (org_id, job_type, payload, status)
  values (
    public.current_org_id(),
    'assistant_ask',
    jsonb_build_object(
      'type', 'assistant_ask',
      'orgId', public.current_org_id(),
      'actorUserId', uid,
      'question', v_question,
      'actorAreaIds', to_jsonb(areas),
      'actorIsAdmin', role = 'admin',
      'conversationId', p_conversation_id,
      'recordedRunId', p_recorded_run_id
    ),
    'pending'
  )
  returning id into job_id;
  return job_id;
end;
$$;

-- Operator search can use a query embedding when the panel has one. Wrong dimensions fall through to trigram.
drop function if exists public.operator_search_knowledge(text, integer);

create or replace function public.operator_search_knowledge(
  p_query text,
  p_limit integer default 5,
  p_query_embedding text default null
)
returns table (
  result_chunk_id uuid,
  result_document_id uuid,
  result_title text,
  result_content text,
  result_score numeric,
  result_visibility text,
  result_citizen_use text,
  result_internal_use text,
  result_area_id uuid,
  result_share_with_area_ids uuid[],
  result_storage_path text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  role public.user_role := public.current_user_role();
  areas uuid[];
begin
  if auth.uid() is null or public.current_org_id() is null or role is null then
    perform public.inbox_raise('FORBIDDEN');
  end if;
  if role not in ('admin', 'area_lead', 'operator', 'support') then
    perform public.inbox_raise('FORBIDDEN');
  end if;
  select coalesce(array_agg(a), '{}'::uuid[]) into areas from public.current_area_ids() as a;
  return query
  select *
  from public.search_knowledge_chunks(
    public.current_org_id(),
    p_query,
    coalesce(p_limit, 5),
    'operator',
    areas,
    role = 'admin',
    p_query_embedding
  );
end;
$$;

-- Assistant run - a conversation id must be one the caller can already open.
create or replace function public.record_operator_assistant_run(
  p_decision text,
  p_answer text,
  p_sources jsonb,
  p_confidence numeric,
  p_model text,
  p_conversation_id uuid default null,
  p_handoff_reason text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  role public.user_role := public.current_user_role();
  new_id uuid;
  reason public.handoff_reason;
  decision public.bot_decision;
  conv public.conversations;
begin
  if auth.uid() is null or role is null or role not in ('admin', 'area_lead', 'operator', 'support') then
    perform public.inbox_raise('FORBIDDEN');
  end if;
  if p_conversation_id is not null then
    select * into conv from public.conversations where id = p_conversation_id;
    if not found or conv.org_id is distinct from public.current_org_id() then
      perform public.inbox_raise('NOT_FOUND');
    end if;
    if not public.conversation_visible_to_caller(conv) then
      perform public.inbox_raise('FORBIDDEN');
    end if;
  end if;
  begin
    decision := p_decision::public.bot_decision;
    if p_handoff_reason is null or p_handoff_reason = '' then
      reason := null;
    else
      reason := p_handoff_reason::public.handoff_reason;
    end if;
  exception when others then
    perform public.inbox_raise('INVALID_FIELD');
  end;
  insert into public.bot_runs (
    org_id, conversation_id, decision, answer, sources, confidence, handoff_reason, model, audience, actor_user_id
  ) values (
    public.current_org_id(),
    p_conversation_id,
    decision,
    p_answer,
    coalesce(p_sources, '[]'::jsonb),
    p_confidence,
    reason,
    p_model,
    'operator',
    auth.uid()
  )
  returning id into new_id;
  return new_id;
end;
$$;

-- Thread log shows citizen runs. Operator drafts stay on the assistant record.
create or replace function public.list_bot_runs(p_conversation_id uuid)
returns table (
  result_id uuid,
  result_decision text,
  result_answer text,
  result_confidence numeric,
  result_handoff_reason text,
  result_sources jsonb,
  result_topic text,
  result_urgency text,
  result_created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  conv public.conversations;
begin
  if auth.uid() is null or public.current_org_id() is null then
    perform public.inbox_raise('FORBIDDEN');
  end if;
  select * into conv from public.conversations where id = p_conversation_id;
  if not found or conv.org_id is distinct from public.current_org_id() then
    perform public.inbox_raise('NOT_FOUND');
  end if;
  if not public.conversation_visible_to_caller(conv) then
    perform public.inbox_raise('FORBIDDEN');
  end if;
  return query
  select r.id, r.decision::text, r.answer, r.confidence, r.handoff_reason::text, r.sources, r.topic, r.urgency, r.created_at
  from public.bot_runs r
  where r.conversation_id = p_conversation_id
    and r.audience = 'citizen'
  order by r.created_at desc
  limit 50;
end;
$$;

drop policy if exists knowledge_links_select_org on public.knowledge_links;
create policy knowledge_links_select_visible on public.knowledge_links
  for select to authenticated
  using (
    org_id = public.current_org_id()
    and (
      public.current_user_role() in ('admin', 'support')
      or (
        (
          conversation_id is null
          or exists (
            select 1 from public.conversations c
            where c.id = knowledge_links.conversation_id
              and public.conversation_visible_to_caller(c)
          )
        )
        and (
          task_id is null
          or exists (
            select 1 from public.tasks t
            where t.id = knowledge_links.task_id
              and public.task_visible(t)
          )
        )
      )
    )
  );

revoke all on function public.operator_search_knowledge(text, integer, text) from public, anon;
grant execute on function public.operator_search_knowledge(text, integer, text) to authenticated, service_role;

revoke all on function public.enqueue_citizen_knowledge_send(uuid, uuid, text) from public, anon;
grant execute on function public.enqueue_citizen_knowledge_send(uuid, uuid, text) to authenticated, service_role;

revoke all on function public.enqueue_assistant_ask(text, uuid, uuid) from public, anon;
grant execute on function public.enqueue_assistant_ask(text, uuid, uuid) to authenticated, service_role;
