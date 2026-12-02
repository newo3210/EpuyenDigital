-- Audience-aware knowledge: one corpus, citizen vs operator retrieval, catalog flags.
-- No fine-tuning. No operator WhatsApp line. Client writes stay revoked.

do $$ begin
  create type public.knowledge_visibility as enum ('public_guidance', 'internal', 'restricted');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.knowledge_citizen_use as enum ('none', 'summarize_only', 'cite_title', 'attach');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.knowledge_internal_use as enum ('summarize', 'cite', 'attach', 'share_cross_area');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.bot_audience as enum ('citizen', 'operator');
exception when duplicate_object then null; end $$;

alter table public.knowledge_documents
  add column if not exists visibility public.knowledge_visibility not null default 'public_guidance',
  add column if not exists citizen_use public.knowledge_citizen_use not null default 'cite_title',
  add column if not exists internal_use public.knowledge_internal_use not null default 'cite',
  add column if not exists share_with_area_ids uuid[] not null default '{}';

alter table public.knowledge_documents
  drop constraint if exists knowledge_documents_citizen_attach_public;

alter table public.knowledge_documents
  add constraint knowledge_documents_citizen_attach_public
  check (
    citizen_use <> 'attach'
    or visibility = 'public_guidance'
  );

comment on column public.knowledge_documents.visibility is
  'public_guidance is citizen-eligible. internal and restricted never go to WhatsApp.';
comment on column public.knowledge_documents.share_with_area_ids is
  'Areas that may retrieve this document when internal_use is share_cross_area.';

create index if not exists knowledge_documents_share_areas_idx
  on public.knowledge_documents using gin (share_with_area_ids);

alter table public.bot_runs
  add column if not exists audience public.bot_audience not null default 'citizen',
  add column if not exists actor_user_id uuid references public.profiles (id) on delete set null;

alter table public.bot_runs
  alter column conversation_id drop not null;

alter table public.bot_runs
  drop constraint if exists bot_runs_citizen_requires_conversation;

alter table public.bot_runs
  add constraint bot_runs_citizen_requires_conversation
  check (audience <> 'citizen' or conversation_id is not null);

create table if not exists public.knowledge_links (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  document_id uuid not null references public.knowledge_documents (id) on delete cascade,
  note_id uuid references public.notes (id) on delete cascade,
  task_id uuid references public.tasks (id) on delete cascade,
  conversation_id uuid references public.conversations (id) on delete cascade,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint knowledge_links_has_target check (note_id is not null or task_id is not null)
);

create index if not exists knowledge_links_document_idx
  on public.knowledge_links (document_id);

-- Retrieval predicate - shared by search and attach. Citizen path is public guidance only.
create or replace function public.knowledge_matches_audience(
  p_visibility public.knowledge_visibility,
  p_citizen_use public.knowledge_citizen_use,
  p_internal_use public.knowledge_internal_use,
  p_area_id uuid,
  p_share_with_area_ids uuid[],
  p_audience text,
  p_actor_area_ids uuid[],
  p_actor_is_admin boolean
) returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when p_audience = 'operator' then
      case p_visibility
        when 'public_guidance' then true
        when 'internal' then
          p_area_id is null
          or p_area_id = any (coalesce(p_actor_area_ids, '{}'::uuid[]))
          or (
            p_internal_use = 'share_cross_area'
            and coalesce(p_share_with_area_ids, '{}'::uuid[]) && coalesce(p_actor_area_ids, '{}'::uuid[])
          )
        when 'restricted' then
          coalesce(p_actor_is_admin, false)
          or (p_area_id is not null and p_area_id = any (coalesce(p_actor_area_ids, '{}'::uuid[])))
          or coalesce(p_share_with_area_ids, '{}'::uuid[]) && coalesce(p_actor_area_ids, '{}'::uuid[])
        else false
      end
    else
      p_visibility = 'public_guidance' and p_citizen_use <> 'none'
  end;
$$;

-- Catalog write - admin any area; area lead only areas they lead. Null area is org-wide (admin).
create or replace function public.knowledge_actor_can_write(p_area_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  role public.user_role := public.current_user_role();
begin
  if auth.uid() is null or role is null then
    return false;
  end if;
  if role = 'admin' then
    return true;
  end if;
  if role = 'area_lead'
     and p_area_id is not null
     and p_area_id in (select public.current_area_ids()) then
    return true;
  end if;
  return false;
end;
$$;

drop function if exists public.upsert_knowledge_document(uuid, text, text, text, text, uuid, boolean, timestamptz);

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
  title text := regexp_replace(coalesce(p_title, ''), '^[[:space:]]+|[[:space:]]+$', '', 'g');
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
  if title = '' then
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
      public.current_org_id(), title, kind, nullif(p_body_text, ''), p_storage_path, p_area_id,
      coalesce(p_is_active, true), p_valid_until, uid, 'pending', vis, cuse, iuse, shares
    ) returning id into new_id;
  else
    update public.knowledge_documents
    set title = title,
        source_kind = kind,
        body_text = nullif(p_body_text, ''),
        storage_path = coalesce(p_storage_path, storage_path),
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

create or replace function public.set_knowledge_document_active(p_id uuid, p_is_active boolean)
returns table (result_id uuid, result_hint text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  doc_area uuid;
begin
  select area_id into doc_area
  from public.knowledge_documents
  where id = p_id and org_id = public.current_org_id();
  if not found then
    perform public.inbox_raise('NOT_FOUND');
  end if;
  if not public.knowledge_actor_can_write(doc_area) then
    perform public.inbox_raise('FORBIDDEN');
  end if;
  update public.knowledge_documents
  set is_active = coalesce(p_is_active, is_active)
  where id = p_id and org_id = public.current_org_id()
  returning id into result_id;
  result_hint := 'ok';
  return next;
end;
$$;

create or replace function public.reindex_knowledge_document(p_id uuid)
returns table (result_id uuid, result_hint text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  doc_id uuid;
  doc_area uuid;
begin
  select id, area_id into doc_id, doc_area
  from public.knowledge_documents
  where id = p_id and org_id = public.current_org_id();
  if doc_id is null then
    perform public.inbox_raise('NOT_FOUND');
  end if;
  if not public.knowledge_actor_can_write(doc_area) then
    perform public.inbox_raise('FORBIDDEN');
  end if;
  update public.knowledge_documents
  set index_status = 'pending', indexed_at = null, index_error = null
  where id = doc_id;
  insert into public.jobs (org_id, job_type, payload, status)
  values (
    public.current_org_id(),
    'index_document',
    jsonb_build_object('type', 'index_document', 'documentId', doc_id, 'orgId', public.current_org_id()),
    'pending'
  );
  result_id := doc_id;
  result_hint := 'ok';
  return next;
end;
$$;

drop function if exists public.list_knowledge_documents();

create or replace function public.list_knowledge_documents(
  p_area_id uuid default null,
  p_visibility text default null,
  p_is_active boolean default null,
  p_index_status text default null,
  p_include_org_wide boolean default true
)
returns table (
  result_id uuid,
  result_title text,
  result_source_kind text,
  result_is_active boolean,
  result_index_status text,
  result_valid_until timestamptz,
  result_area_id uuid,
  result_updated_at timestamptz,
  result_visibility text,
  result_citizen_use text,
  result_internal_use text,
  result_share_with_area_ids uuid[]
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
  select coalesce(array_agg(a), '{}'::uuid[]) into areas from public.current_area_ids() as a;
  return query
  select
    d.id, d.title, d.source_kind::text, d.is_active, d.index_status::text, d.valid_until, d.area_id, d.updated_at,
    d.visibility::text, d.citizen_use::text, d.internal_use::text, d.share_with_area_ids
  from public.knowledge_documents d
  where d.org_id = public.current_org_id()
    and (p_visibility is null or p_visibility = '' or d.visibility::text = p_visibility)
    and (p_is_active is null or d.is_active = p_is_active)
    and (p_index_status is null or p_index_status = '' or d.index_status::text = p_index_status)
    and (
      p_area_id is null
      or d.area_id = p_area_id
      or (coalesce(p_include_org_wide, true) and d.area_id is null)
    )
    and (
      role = 'admin'
      or role = 'support'
      or (
        role = 'area_lead'
        and (d.area_id is null or d.area_id = any (areas))
      )
      or (
        role = 'operator'
        and d.visibility <> 'restricted'
        and (
          d.visibility = 'public_guidance'
          or d.area_id is null
          or d.area_id = any (areas)
          or d.share_with_area_ids && areas
        )
      )
    )
  order by d.updated_at desc
  limit 200;
end;
$$;

drop function if exists public.search_knowledge_chunks(uuid, text, integer);

create or replace function public.search_knowledge_chunks(
  p_org_id uuid,
  p_query text,
  p_limit integer default 5,
  p_audience text default 'citizen',
  p_actor_area_ids uuid[] default '{}',
  p_actor_is_admin boolean default false,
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
  q text := regexp_replace(coalesce(p_query, ''), '^[[:space:]]+|[[:space:]]+$', '', 'g');
  emb extensions.vector(1536);
  use_embedding boolean := false;
  lim integer := greatest(coalesce(p_limit, 5), 1);
  audience text := case
    when lower(coalesce(p_audience, 'citizen')) = 'operator' then 'operator'
    else 'citizen'
  end;
begin
  if p_org_id is null or q = '' then
    return;
  end if;
  if p_query_embedding is not null and btrim(p_query_embedding) <> '' then
    begin
      emb := p_query_embedding::extensions.vector;
      use_embedding := true;
    exception when others then
      use_embedding := false;
    end;
  end if;
  return query
  select
    c.id,
    d.id,
    d.title,
    c.content,
    (
      case
        when use_embedding and c.embedding is not null then
          (1 - (c.embedding operator(extensions.<=>) emb))::numeric
        else
          (extensions.similarity(c.content, q))::numeric
      end
    ),
    d.visibility::text,
    d.citizen_use::text,
    d.internal_use::text,
    d.area_id,
    d.share_with_area_ids,
    d.storage_path
  from public.knowledge_chunks c
  join public.knowledge_documents d on d.id = c.document_id
  where c.org_id = p_org_id
    and d.org_id = p_org_id
    and d.is_active
    and d.index_status = 'ready'
    and (d.valid_until is null or d.valid_until > now())
    and public.knowledge_matches_audience(
      d.visibility,
      d.citizen_use,
      d.internal_use,
      d.area_id,
      d.share_with_area_ids,
      audience,
      coalesce(p_actor_area_ids, '{}'::uuid[]),
      coalesce(p_actor_is_admin, false)
    )
    and (
      (use_embedding and c.embedding is not null)
      or c.content ilike '%' || left(q, 80) || '%'
      or extensions.similarity(c.content, q) > 0.1
    )
  order by 5 desc nulls last, c.chunk_index
  limit lim;
end;
$$;

-- Panel search - forces operator audience and the caller's areas. Service-role search stays separate.
create or replace function public.operator_search_knowledge(
  p_query text,
  p_limit integer default 5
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
    null
  );
end;
$$;

create or replace function public.get_knowledge_attach_policy(p_document_id uuid)
returns table (
  result_id uuid,
  result_title text,
  result_visibility text,
  result_citizen_use text,
  result_internal_use text,
  result_is_active boolean,
  result_valid_until timestamptz,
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
  doc public.knowledge_documents;
  areas uuid[];
begin
  if auth.uid() is null or role is null then
    perform public.inbox_raise('FORBIDDEN');
  end if;
  select * into doc
  from public.knowledge_documents
  where id = p_document_id and org_id = public.current_org_id();
  if not found then
    perform public.inbox_raise('NOT_FOUND');
  end if;
  select coalesce(array_agg(a), '{}'::uuid[]) into areas from public.current_area_ids() as a;
  if not public.knowledge_matches_audience(
    doc.visibility, doc.citizen_use, doc.internal_use, doc.area_id, doc.share_with_area_ids,
    'operator', areas, role = 'admin'
  ) then
    perform public.inbox_raise('NOT_FOUND');
  end if;
  result_id := doc.id;
  result_title := doc.title;
  result_visibility := doc.visibility::text;
  result_citizen_use := doc.citizen_use::text;
  result_internal_use := doc.internal_use::text;
  result_is_active := doc.is_active;
  result_valid_until := doc.valid_until;
  result_area_id := doc.area_id;
  result_share_with_area_ids := doc.share_with_area_ids;
  result_storage_path := doc.storage_path;
  return next;
end;
$$;

-- Link a shareable document to a note or task. Never enqueues WhatsApp outbound.
create or replace function public.attach_shared_knowledge(
  p_document_id uuid,
  p_task_id uuid default null,
  p_conversation_id uuid default null,
  p_target_area_id uuid default null
)
returns table (result_link_id uuid, result_note_id uuid, result_hint text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  role public.user_role := public.current_user_role();
  uid uuid := auth.uid();
  doc public.knowledge_documents;
  task public.tasks;
  conv public.conversations;
  areas uuid[];
  target uuid;
  note_id uuid;
  link_id uuid;
begin
  if uid is null or role is null or role not in ('admin', 'area_lead', 'operator') then
    perform public.inbox_raise('FORBIDDEN');
  end if;
  if p_task_id is null and p_conversation_id is null then
    perform public.inbox_raise('INVALID_FIELD');
  end if;
  select * into doc
  from public.knowledge_documents
  where id = p_document_id and org_id = public.current_org_id();
  if not found then
    perform public.inbox_raise('NOT_FOUND');
  end if;
  select coalesce(array_agg(a), '{}'::uuid[]) into areas from public.current_area_ids() as a;
  if not public.knowledge_matches_audience(
    doc.visibility, doc.citizen_use, doc.internal_use, doc.area_id, doc.share_with_area_ids,
    'operator', areas, role = 'admin'
  ) then
    perform public.inbox_raise('FORBIDDEN');
  end if;
  if doc.internal_use not in ('attach', 'share_cross_area')
     and not (doc.visibility = 'public_guidance' and doc.citizen_use = 'attach') then
    perform public.inbox_raise('FORBIDDEN');
  end if;
  if not doc.is_active or (doc.valid_until is not null and doc.valid_until <= now()) then
    perform public.inbox_raise('INVALID_FIELD');
  end if;
  if p_task_id is not null then
    select * into task from public.tasks where id = p_task_id;
    if not found or task.org_id is distinct from public.current_org_id() then
      perform public.inbox_raise('NOT_FOUND');
    end if;
    if not public.task_visible(task) then
      perform public.inbox_raise('FORBIDDEN');
    end if;
    target := coalesce(p_target_area_id, task.area_id);
    if target is not null and doc.area_id is not null and target is distinct from doc.area_id then
      if doc.internal_use is distinct from 'share_cross_area'
         or not (target = any (coalesce(doc.share_with_area_ids, '{}'::uuid[]))) then
        perform public.inbox_raise('FORBIDDEN');
      end if;
    end if;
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
  insert into public.notes (org_id, body, kind, author_user_id, conversation_id, task_id)
  values (
    public.current_org_id(),
    'Documento oficial vinculado: ' || doc.title,
    'observation',
    uid,
    p_conversation_id,
    p_task_id
  )
  returning id into note_id;
  insert into public.knowledge_links (
    org_id, document_id, note_id, task_id, conversation_id, created_by
  ) values (
    public.current_org_id(), doc.id, note_id, p_task_id, p_conversation_id, uid
  )
  returning id into link_id;
  if p_task_id is not null then
    update public.tasks set last_activity_at = now() where id = p_task_id;
  end if;
  result_link_id := link_id;
  result_note_id := note_id;
  result_hint := 'ok';
  return next;
end;
$$;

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
begin
  if auth.uid() is null or role is null or role not in ('admin', 'area_lead', 'operator', 'support') then
    perform public.inbox_raise('FORBIDDEN');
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

drop function if exists public.insert_bot_run(uuid, uuid, uuid, text, text, jsonb, numeric, text, uuid, text, text, jsonb, text, integer, integer, integer);

create or replace function public.insert_bot_run(
  p_org_id uuid,
  p_conversation_id uuid,
  p_trigger_message_id uuid,
  p_decision text,
  p_answer text,
  p_sources jsonb,
  p_confidence numeric,
  p_handoff_reason text,
  p_suggested_area_id uuid,
  p_topic text,
  p_urgency text,
  p_extracted_fields jsonb,
  p_model text,
  p_latency_ms integer,
  p_tokens_in integer,
  p_tokens_out integer,
  p_audience text default 'citizen',
  p_actor_user_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id uuid;
  decision public.bot_decision;
  reason public.handoff_reason;
  audience public.bot_audience;
begin
  decision := p_decision::public.bot_decision;
  audience := coalesce(nullif(p_audience, ''), 'citizen')::public.bot_audience;
  if audience = 'citizen' and p_conversation_id is null then
    raise exception 'INVALID_FIELD' using errcode = 'P0001';
  end if;
  if p_handoff_reason is null or p_handoff_reason = '' then
    reason := null;
  else
    reason := p_handoff_reason::public.handoff_reason;
  end if;
  insert into public.bot_runs (
    org_id, conversation_id, trigger_message_id, decision, answer, sources, confidence,
    handoff_reason, suggested_area_id, topic, urgency, extracted_fields, model, latency_ms,
    tokens_in, tokens_out, audience, actor_user_id
  ) values (
    p_org_id, p_conversation_id, p_trigger_message_id, decision, p_answer, coalesce(p_sources, '[]'::jsonb),
    p_confidence, reason, p_suggested_area_id, p_topic, p_urgency, coalesce(p_extracted_fields, '{}'::jsonb),
    p_model, p_latency_ms, p_tokens_in, p_tokens_out, audience, p_actor_user_id
  ) returning id into new_id;
  return new_id;
end;
$$;

create or replace function public.replace_knowledge_chunks(
  p_document_id uuid,
  p_chunks jsonb
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  doc public.knowledge_documents;
  item jsonb;
  n integer := 0;
  v_embedding extensions.vector(1536);
begin
  select * into doc from public.knowledge_documents where id = p_document_id;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  delete from public.knowledge_chunks where document_id = p_document_id;
  for item in select * from jsonb_array_elements(coalesce(p_chunks, '[]'::jsonb))
  loop
    v_embedding := null;
    if item ? 'embedding' and jsonb_typeof(item->'embedding') = 'array' then
      v_embedding := (
        select ('[' || string_agg(elem, ',') || ']')::extensions.vector
        from jsonb_array_elements_text(item->'embedding') as t(elem)
      );
    end if;
    insert into public.knowledge_chunks (org_id, document_id, chunk_index, content, metadata, embedding)
    values (
      doc.org_id,
      doc.id,
      coalesce((item->>'chunkIndex')::integer, n),
      item->>'content',
      coalesce(item->'metadata', '{}'::jsonb),
      v_embedding
    );
    n := n + 1;
  end loop;
  update public.knowledge_documents
  set index_status = 'ready', indexed_at = now(), index_error = null
  where id = doc.id;
  return n;
end;
$$;

create or replace function public.set_knowledge_index_status(
  p_document_id uuid,
  p_status text,
  p_error text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  next_status public.knowledge_index_status;
begin
  begin
    next_status := p_status::public.knowledge_index_status;
  exception when others then
    raise exception 'INVALID_FIELD' using errcode = 'P0001';
  end;
  update public.knowledge_documents
  set index_status = next_status,
      index_error = nullif(p_error, ''),
      indexed_at = case when next_status = 'ready' then now() else indexed_at end
  where id = p_document_id;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
end;
$$;

drop policy if exists bot_runs_select_visible on public.bot_runs;
create policy bot_runs_select_visible on public.bot_runs
  for select to authenticated
  using (
    org_id = public.current_org_id()
    and (
      (
        conversation_id is not null
        and exists (
          select 1 from public.conversations c
          where c.id = bot_runs.conversation_id
            and public.conversation_visible_to_caller(c)
        )
      )
      or (
        audience = 'operator'
        and (
          actor_user_id = auth.uid()
          or public.current_user_role() in ('admin', 'support')
        )
      )
    )
  );

alter table public.knowledge_links enable row level security;
drop policy if exists knowledge_links_select_org on public.knowledge_links;
create policy knowledge_links_select_org on public.knowledge_links
  for select to authenticated
  using (org_id = public.current_org_id());

revoke insert, update, delete on public.knowledge_links from public, anon, authenticated;
grant select on public.knowledge_links to authenticated;

revoke all on function public.knowledge_matches_audience(public.knowledge_visibility, public.knowledge_citizen_use, public.knowledge_internal_use, uuid, uuid[], text, uuid[], boolean) from public, anon, authenticated;
revoke all on function public.knowledge_actor_can_write(uuid) from public, anon, authenticated;
grant execute on function public.knowledge_actor_can_write(uuid) to authenticated, service_role;

revoke all on function public.upsert_knowledge_document(uuid, text, text, text, text, uuid, boolean, timestamptz, text, text, text, uuid[]) from public, anon;
grant execute on function public.upsert_knowledge_document(uuid, text, text, text, text, uuid, boolean, timestamptz, text, text, text, uuid[]) to authenticated, service_role;

revoke all on function public.list_knowledge_documents(uuid, text, boolean, text, boolean) from public, anon;
grant execute on function public.list_knowledge_documents(uuid, text, boolean, text, boolean) to authenticated, service_role;

revoke all on function public.search_knowledge_chunks(uuid, text, integer, text, uuid[], boolean, text) from public, anon, authenticated;
grant execute on function public.search_knowledge_chunks(uuid, text, integer, text, uuid[], boolean, text) to service_role;

revoke all on function public.operator_search_knowledge(text, integer) from public, anon;
grant execute on function public.operator_search_knowledge(text, integer) to authenticated, service_role;

revoke all on function public.get_knowledge_attach_policy(uuid) from public, anon;
grant execute on function public.get_knowledge_attach_policy(uuid) to authenticated, service_role;

revoke all on function public.attach_shared_knowledge(uuid, uuid, uuid, uuid) from public, anon;
grant execute on function public.attach_shared_knowledge(uuid, uuid, uuid, uuid) to authenticated, service_role;

revoke all on function public.record_operator_assistant_run(text, text, jsonb, numeric, text, uuid, text) from public, anon;
grant execute on function public.record_operator_assistant_run(text, text, jsonb, numeric, text, uuid, text) to authenticated, service_role;

revoke all on function public.insert_bot_run(uuid, uuid, uuid, text, text, jsonb, numeric, text, uuid, text, text, jsonb, text, integer, integer, integer, text, uuid) from public, anon, authenticated;
grant execute on function public.insert_bot_run(uuid, uuid, uuid, text, text, jsonb, numeric, text, uuid, text, text, jsonb, text, integer, integer, integer, text, uuid) to service_role;

revoke all on function public.set_knowledge_index_status(uuid, text, text) from public, anon, authenticated;
grant execute on function public.set_knowledge_index_status(uuid, text, text) to service_role;

-- Private knowledge-docs bucket. Uploads go through the service role.
do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'storage' and table_name = 'buckets'
  ) then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values (
      'knowledge-docs',
      'knowledge-docs',
      false,
      20971520,
      array['application/pdf', 'text/plain', 'text/markdown', 'application/octet-stream']
    )
    on conflict (id) do nothing;
  end if;
end;
$$;
