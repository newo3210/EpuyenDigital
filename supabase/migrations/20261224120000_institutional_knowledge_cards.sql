-- Institutional knowledge cards: separate sources, card lifecycle, citizen cards-only search.
-- index_status stays processing-only. Application code does not write card status.

do $$ begin
  create type public.knowledge_extraction_status as enum ('pending', 'ready', 'failed');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.knowledge_card_status as enum (
    'draft', 'in_review', 'observed', 'published', 'expired', 'archived'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.knowledge_card_audience as enum ('citizen', 'operator');
exception when duplicate_object then null; end $$;

alter table public.knowledge_documents
  add column if not exists extracted_text text,
  add column if not exists extracted_pages jsonb not null default '[]'::jsonb,
  add column if not exists manual_text text,
  add column if not exists extraction_status public.knowledge_extraction_status not null default 'pending',
  add column if not exists extraction_error text,
  add column if not exists extractor text;

comment on column public.knowledge_documents.extracted_text is
  'Reviewable text extracted from the original. Never overwritten by a paste.';
comment on column public.knowledge_documents.manual_text is
  'Separate transcription. Does not replace storage_path or extracted_text.';
comment on column public.knowledge_documents.index_status is
  'Worker processing only: pending, indexing, ready, failed. Not a publication state.';

update public.knowledge_documents
set manual_text = body_text
where storage_path is not null
  and nullif(body_text, '') is not null
  and manual_text is null;

create table if not exists public.knowledge_cards (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  area_id uuid references public.areas (id) on delete set null,
  title text not null,
  topic text not null,
  audience public.knowledge_card_audience not null,
  summary text not null,
  structured jsonb not null default '{}'::jsonb,
  valid_until timestamptz,
  status public.knowledge_card_status not null default 'draft',
  validated_by uuid references public.profiles (id) on delete set null,
  validated_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists knowledge_cards_set_updated_at on public.knowledge_cards;
create trigger knowledge_cards_set_updated_at
  before update on public.knowledge_cards
  for each row execute function public.set_updated_at();

create index if not exists knowledge_cards_org_status_idx
  on public.knowledge_cards (org_id, status, audience);

create table if not exists public.knowledge_card_sources (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  card_id uuid not null references public.knowledge_cards (id) on delete cascade,
  document_id uuid not null references public.knowledge_documents (id) on delete restrict,
  page integer,
  section text,
  unique (card_id, document_id, page, section)
);

create index if not exists knowledge_card_sources_card_idx
  on public.knowledge_card_sources (card_id);
create index if not exists knowledge_card_sources_document_idx
  on public.knowledge_card_sources (document_id);

create table if not exists public.knowledge_card_history (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  card_id uuid not null references public.knowledge_cards (id) on delete cascade,
  from_status public.knowledge_card_status,
  to_status public.knowledge_card_status not null,
  actor_user_id uuid references public.profiles (id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists knowledge_card_history_card_idx
  on public.knowledge_card_history (card_id, created_at);

alter table public.knowledge_cards enable row level security;
alter table public.knowledge_card_sources enable row level security;
alter table public.knowledge_card_history enable row level security;

revoke insert, update, delete on public.knowledge_cards from public, anon, authenticated;
revoke insert, update, delete on public.knowledge_card_sources from public, anon, authenticated;
revoke insert, update, delete, update on public.knowledge_card_history from public, anon, authenticated;
grant select on public.knowledge_cards to authenticated;
grant select on public.knowledge_card_sources to authenticated;
grant select on public.knowledge_card_history to authenticated;

-- Owning lead - publish requires is_lead, not mere membership.
create or replace function public.knowledge_actor_can_publish_card(p_area_id uuid)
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
     and exists (
       select 1
       from public.area_members am
       where am.user_id = auth.uid()
         and am.area_id = p_area_id
         and am.is_lead
     ) then
    return true;
  end if;
  return false;
end;
$$;

create or replace function public.knowledge_document_is_reviewable(p_document_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.knowledge_documents d
    where d.id = p_document_id
      and (
        nullif(d.extracted_text, '') is not null
        or nullif(d.manual_text, '') is not null
        or (d.storage_path is null and nullif(d.body_text, '') is not null)
      )
  );
$$;

drop policy if exists knowledge_cards_select_staff on public.knowledge_cards;
create policy knowledge_cards_select_staff on public.knowledge_cards
  for select to authenticated
  using (
    org_id = public.current_org_id()
    and public.current_user_role() in ('admin', 'area_lead', 'operator', 'support')
  );

drop policy if exists knowledge_card_sources_select_staff on public.knowledge_card_sources;
create policy knowledge_card_sources_select_staff on public.knowledge_card_sources
  for select to authenticated
  using (
    org_id = public.current_org_id()
    and public.current_user_role() in ('admin', 'area_lead', 'operator', 'support')
  );

drop policy if exists knowledge_card_history_select_staff on public.knowledge_card_history;
create policy knowledge_card_history_select_staff on public.knowledge_card_history
  for select to authenticated
  using (
    org_id = public.current_org_id()
    and public.current_user_role() in ('admin', 'area_lead')
  );

-- Source separation on upsert. A paste beside a file becomes manual_text.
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
  existing_storage text;
  next_storage text;
  pasted text := nullif(p_body_text, '');
begin
  if uid is null then
    perform public.inbox_raise('FORBIDDEN');
  end if;
  if p_id is null then
    if not public.knowledge_actor_can_write(p_area_id) then
      perform public.inbox_raise('FORBIDDEN');
    end if;
  else
    select d.area_id, d.storage_path into existing_area, existing_storage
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
  next_storage := coalesce(p_storage_path, existing_storage);
  if p_id is null then
    insert into public.knowledge_documents (
      org_id, title, source_kind, body_text, manual_text, storage_path, area_id, is_active, valid_until,
      created_by, index_status, extraction_status, visibility, citizen_use, internal_use, share_with_area_ids
    ) values (
      public.current_org_id(), title, kind,
      case when next_storage is null then pasted else null end,
      case when next_storage is null then null else pasted end,
      next_storage, p_area_id,
      coalesce(p_is_active, true), p_valid_until, uid, 'pending', 'pending', vis, cuse, iuse, shares
    ) returning id into new_id;
  else
    update public.knowledge_documents
    set title = title,
        source_kind = kind,
        body_text = case when next_storage is null then coalesce(pasted, body_text) else body_text end,
        manual_text = case
          when next_storage is not null and pasted is not null then pasted
          else manual_text
        end,
        storage_path = next_storage,
        area_id = p_area_id,
        is_active = coalesce(p_is_active, is_active),
        valid_until = p_valid_until,
        visibility = vis,
        citizen_use = cuse,
        internal_use = iuse,
        share_with_area_ids = shares,
        index_status = 'pending',
        indexed_at = null,
        index_error = null,
        extraction_status = 'pending',
        extraction_error = null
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
      extracted_pages = case when next_status = 'ready' then coalesce(p_extracted_pages, '[]'::jsonb) else extracted_pages end,
      extraction_status = next_status,
      extraction_error = nullif(p_error, ''),
      extractor = nullif(p_extractor, '')
  where id = p_document_id;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
end;
$$;

create or replace function public.get_knowledge_document(p_id uuid)
returns table (
  result_id uuid,
  result_title text,
  result_source_kind text,
  result_storage_path text,
  result_body_text text,
  result_extracted_text text,
  result_extracted_pages jsonb,
  result_manual_text text,
  result_extraction_status text,
  result_extraction_error text,
  result_index_status text,
  result_index_error text,
  result_area_id uuid,
  result_visibility text,
  result_citizen_use text,
  result_internal_use text,
  result_is_active boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  role public.user_role := public.current_user_role();
begin
  if auth.uid() is null or public.current_org_id() is null or role is null then
    perform public.inbox_raise('FORBIDDEN');
  end if;
  if role not in ('admin', 'area_lead') then
    perform public.inbox_raise('FORBIDDEN');
  end if;
  if not exists (
    select 1
    from public.knowledge_documents d
    where d.id = p_id
      and d.org_id = public.current_org_id()
      and public.knowledge_document_visible_to_caller(
        d.visibility, d.citizen_use, d.internal_use, d.area_id, d.share_with_area_ids
      )
  ) then
    perform public.inbox_raise('NOT_FOUND');
  end if;
  return query
  select
    d.id, d.title, d.source_kind::text, d.storage_path, d.body_text, d.extracted_text, d.extracted_pages,
    d.manual_text, d.extraction_status::text, d.extraction_error, d.index_status::text, d.index_error,
    d.area_id, d.visibility::text, d.citizen_use::text, d.internal_use::text, d.is_active
  from public.knowledge_documents d
  where d.id = p_id
    and d.org_id = public.current_org_id()
    and public.knowledge_document_visible_to_caller(
      d.visibility, d.citizen_use, d.internal_use, d.area_id, d.share_with_area_ids
    );
end;
$$;

create or replace function public.save_knowledge_manual_text(p_id uuid, p_manual_text text)
returns table (result_id uuid, result_hint text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  doc public.knowledge_documents;
  pasted text := nullif(regexp_replace(coalesce(p_manual_text, ''), '^[[:space:]]+|[[:space:]]+$', '', 'g'), '');
begin
  select * into doc
  from public.knowledge_documents
  where id = p_id and org_id = public.current_org_id();
  if not found then
    perform public.inbox_raise('NOT_FOUND');
  end if;
  if not public.knowledge_actor_can_write(doc.area_id) then
    perform public.inbox_raise('FORBIDDEN');
  end if;
  if pasted is null then
    perform public.inbox_raise('INVALID_FIELD');
  end if;
  update public.knowledge_documents
  set manual_text = pasted,
      index_status = 'pending',
      indexed_at = null,
      index_error = null
  where id = doc.id;
  insert into public.jobs (org_id, job_type, payload, status)
  values (
    doc.org_id,
    'index_document',
    jsonb_build_object('type', 'index_document', 'documentId', doc.id, 'orgId', doc.org_id),
    'pending'
  );
  result_id := doc.id;
  result_hint := 'ok';
  return next;
end;
$$;

create or replace function public.upsert_knowledge_card(
  p_id uuid,
  p_area_id uuid,
  p_title text,
  p_topic text,
  p_audience text,
  p_summary text,
  p_structured jsonb,
  p_valid_until timestamptz,
  p_sources jsonb
)
returns table (result_id uuid, result_hint text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  new_id uuid;
  existing public.knowledge_cards;
  src jsonb;
  doc_id uuid;
begin
  if uid is null or not public.knowledge_actor_can_write(p_area_id) then
    perform public.inbox_raise('FORBIDDEN');
  end if;
  if coalesce(p_title, '') = '' or coalesce(p_summary, '') = '' or p_sources is null or jsonb_typeof(p_sources) <> 'array' or jsonb_array_length(p_sources) < 1 then
    perform public.inbox_raise('INVALID_FIELD');
  end if;
  if p_id is null then
    insert into public.knowledge_cards (
      org_id, area_id, title, topic, audience, summary, structured, valid_until, status, created_by
    ) values (
      public.current_org_id(), p_area_id, p_title, p_topic, p_audience::public.knowledge_card_audience,
      p_summary, coalesce(p_structured, '{}'::jsonb), p_valid_until, 'draft', uid
    ) returning id into new_id;
    insert into public.knowledge_card_history (org_id, card_id, from_status, to_status, actor_user_id, note)
    values (public.current_org_id(), new_id, null, 'draft', uid, 'created');
  else
    select * into existing
    from public.knowledge_cards
    where id = p_id and org_id = public.current_org_id()
    for update;
    if not found then
      perform public.inbox_raise('NOT_FOUND');
    end if;
    if existing.status not in ('draft', 'observed') then
      perform public.inbox_raise('INVALID_STATE');
    end if;
    if not public.knowledge_actor_can_write(existing.area_id) then
      perform public.inbox_raise('FORBIDDEN');
    end if;
    update public.knowledge_cards
    set area_id = p_area_id,
        title = p_title,
        topic = p_topic,
        audience = p_audience::public.knowledge_card_audience,
        summary = p_summary,
        structured = coalesce(p_structured, '{}'::jsonb),
        valid_until = p_valid_until
    where id = existing.id;
    new_id := existing.id;
    delete from public.knowledge_card_sources where card_id = new_id;
  end if;
  for src in select value from jsonb_array_elements(p_sources)
  loop
    doc_id := (src->>'documentId')::uuid;
    if not exists (
      select 1 from public.knowledge_documents d
      where d.id = doc_id and d.org_id = public.current_org_id()
    ) then
      perform public.inbox_raise('NOT_FOUND');
    end if;
    insert into public.knowledge_card_sources (org_id, card_id, document_id, page, section)
    values (
      public.current_org_id(),
      new_id,
      doc_id,
      nullif(src->>'page', '')::integer,
      nullif(src->>'section', '')
    );
  end loop;
  result_id := new_id;
  result_hint := 'ok';
  return next;
end;
$$;

create or replace function public.set_knowledge_card_status(
  p_id uuid,
  p_expected text,
  p_next text,
  p_note text default null
)
returns table (result_id uuid, result_hint text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  card public.knowledge_cards;
  expected public.knowledge_card_status;
  nxt public.knowledge_card_status;
  allowed boolean := false;
begin
  begin
    expected := p_expected::public.knowledge_card_status;
    nxt := p_next::public.knowledge_card_status;
  exception when others then
    perform public.inbox_raise('INVALID_FIELD');
  end;
  select * into card
  from public.knowledge_cards
  where id = p_id and org_id = public.current_org_id()
  for update;
  if not found then
    perform public.inbox_raise('NOT_FOUND');
  end if;
  if not public.knowledge_actor_can_write(card.area_id) then
    perform public.inbox_raise('FORBIDDEN');
  end if;
  if card.status is distinct from expected then
    perform public.inbox_raise('INVALID_STATE');
  end if;
  allowed :=
    (expected = 'draft' and nxt = 'in_review')
    or (expected = 'in_review' and nxt in ('observed', 'draft'))
    or (expected = 'observed' and nxt = 'in_review')
    or (expected = 'published' and nxt in ('expired', 'archived'))
    or (expected = 'expired' and nxt = 'archived');
  if not allowed then
    perform public.inbox_raise('INVALID_STATE');
  end if;
  if nxt = 'published' then
    perform public.inbox_raise('INVALID_STATE');
  end if;
  update public.knowledge_cards set status = nxt where id = card.id;
  insert into public.knowledge_card_history (org_id, card_id, from_status, to_status, actor_user_id, note)
  values (card.org_id, card.id, card.status, nxt, auth.uid(), p_note);
  result_id := card.id;
  result_hint := 'ok';
  return next;
end;
$$;

create or replace function public.publish_knowledge_card(p_id uuid)
returns table (result_id uuid, result_hint text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  card public.knowledge_cards;
  missing integer;
begin
  select * into card
  from public.knowledge_cards
  where id = p_id and org_id = public.current_org_id()
  for update;
  if not found then
    perform public.inbox_raise('NOT_FOUND');
  end if;
  if not public.knowledge_actor_can_publish_card(card.area_id) then
    perform public.inbox_raise('FORBIDDEN');
  end if;
  if card.status is distinct from 'in_review' then
    perform public.inbox_raise('INVALID_STATE');
  end if;
  select count(*) into missing
  from public.knowledge_card_sources s
  where s.card_id = card.id
    and not public.knowledge_document_is_reviewable(s.document_id);
  if missing > 0 or not exists (select 1 from public.knowledge_card_sources s where s.card_id = card.id) then
    perform public.inbox_raise('SOURCE_NOT_REVIEWABLE');
  end if;
  update public.knowledge_cards
  set status = 'published',
      validated_by = auth.uid(),
      validated_at = now()
  where id = card.id;
  insert into public.knowledge_card_history (org_id, card_id, from_status, to_status, actor_user_id, note)
  values (card.org_id, card.id, card.status, 'published', auth.uid(), 'published');
  result_id := card.id;
  result_hint := 'ok';
  return next;
end;
$$;

create or replace function public.list_knowledge_cards(p_document_id uuid default null)
returns table (
  result_id uuid,
  result_title text,
  result_topic text,
  result_audience text,
  result_status text,
  result_area_id uuid,
  result_summary text,
  result_valid_until timestamptz,
  result_validated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or public.current_org_id() is null then
    perform public.inbox_raise('FORBIDDEN');
  end if;
  if public.current_user_role() not in ('admin', 'area_lead', 'operator', 'support') then
    perform public.inbox_raise('FORBIDDEN');
  end if;
  return query
  select c.id, c.title, c.topic, c.audience::text, c.status::text, c.area_id, c.summary, c.valid_until, c.validated_at
  from public.knowledge_cards c
  where c.org_id = public.current_org_id()
    and (
      p_document_id is null
      or exists (
        select 1 from public.knowledge_card_sources s
        where s.card_id = c.id and s.document_id = p_document_id
      )
    )
  order by c.updated_at desc
  limit 200;
end;
$$;

create or replace function public.search_published_citizen_cards(
  p_org_id uuid,
  p_query text,
  p_limit integer default 5
)
returns table (
  result_card_id uuid,
  result_document_id uuid,
  result_title text,
  result_content text,
  result_score real,
  result_visibility text,
  result_citizen_use text,
  result_storage_path text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return query
  select
    c.id,
    src.document_id,
    c.title,
    c.summary,
    greatest(extensions.similarity(c.title || ' ' || c.topic || ' ' || c.summary, coalesce(p_query, '')), 0.01)::real,
    d.visibility::text,
    d.citizen_use::text,
    d.storage_path
  from public.knowledge_cards c
  join lateral (
    select s.document_id
    from public.knowledge_card_sources s
    where s.card_id = c.id
    order by s.page nulls last
    limit 1
  ) src on true
  join public.knowledge_documents d on d.id = src.document_id
  where c.org_id = p_org_id
    and c.status = 'published'
    and c.audience = 'citizen'
    and (c.valid_until is null or c.valid_until > now())
    and d.is_active
    and (d.valid_until is null or d.valid_until > now())
    and d.visibility = 'public_guidance'
    and d.citizen_use <> 'none'
    and not exists (
      select 1
      from public.knowledge_card_sources s2
      join public.knowledge_documents d2 on d2.id = s2.document_id
      where s2.card_id = c.id
        and (
          d2.visibility <> 'public_guidance'
          or d2.citizen_use = 'none'
          or not d2.is_active
          or (d2.valid_until is not null and d2.valid_until <= now())
        )
    )
    and (
      coalesce(p_query, '') = ''
      or (c.title || ' ' || c.topic || ' ' || c.summary) % p_query
      or (c.title || ' ' || c.topic || ' ' || c.summary) ilike '%' || p_query || '%'
    )
  order by 5 desc
  limit greatest(coalesce(p_limit, 5), 1);
end;
$$;

create or replace function public.search_operator_knowledge_cards(
  p_org_id uuid,
  p_query text,
  p_limit integer default 5,
  p_actor_area_ids uuid[] default '{}',
  p_actor_is_admin boolean default false
)
returns table (
  result_card_id uuid,
  result_document_id uuid,
  result_title text,
  result_content text,
  result_score real,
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
begin
  return query
  select
    c.id,
    src.document_id,
    c.title,
    c.summary,
    greatest(extensions.similarity(c.title || ' ' || c.topic || ' ' || c.summary, coalesce(p_query, '')), 0.01)::real,
    d.visibility::text,
    d.citizen_use::text,
    d.internal_use::text,
    d.area_id,
    d.share_with_area_ids,
    d.storage_path
  from public.knowledge_cards c
  join lateral (
    select s.document_id
    from public.knowledge_card_sources s
    where s.card_id = c.id
    limit 1
  ) src on true
  join public.knowledge_documents d on d.id = src.document_id
  where c.org_id = p_org_id
    and c.status = 'published'
    and (c.valid_until is null or c.valid_until > now())
    and public.knowledge_matches_audience(
      d.visibility, d.citizen_use, d.internal_use, d.area_id, d.share_with_area_ids,
      'operator', coalesce(p_actor_area_ids, '{}'), coalesce(p_actor_is_admin, false)
    )
    and (
      coalesce(p_query, '') = ''
      or (c.title || ' ' || c.topic || ' ' || c.summary) % p_query
      or (c.title || ' ' || c.topic || ' ' || c.summary) ilike '%' || p_query || '%'
    )
  order by 5 desc
  limit greatest(coalesce(p_limit, 5), 1);
end;
$$;

-- Panel operator card search - published cards filtered by the same operator audience as chunks.
create or replace function public.operator_search_knowledge_cards(
  p_query text,
  p_limit integer default 5
)
returns table (
  result_card_id uuid,
  result_document_id uuid,
  result_title text,
  result_content text,
  result_score real,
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
  from public.search_operator_knowledge_cards(
    public.current_org_id(),
    p_query,
    coalesce(p_limit, 5),
    areas,
    role = 'admin'
  );
end;
$$;

revoke all on function public.knowledge_actor_can_publish_card(uuid) from public, anon;
grant execute on function public.knowledge_actor_can_publish_card(uuid) to authenticated, service_role;
revoke all on function public.set_knowledge_extraction(uuid, text, jsonb, text, text, text) from public, anon, authenticated;
grant execute on function public.set_knowledge_extraction(uuid, text, jsonb, text, text, text) to service_role;
revoke all on function public.get_knowledge_document(uuid) from public, anon;
grant execute on function public.get_knowledge_document(uuid) to authenticated;
revoke all on function public.save_knowledge_manual_text(uuid, text) from public, anon;
grant execute on function public.save_knowledge_manual_text(uuid, text) to authenticated;
revoke all on function public.upsert_knowledge_card(uuid, uuid, text, text, text, text, jsonb, timestamptz, jsonb) from public, anon;
grant execute on function public.upsert_knowledge_card(uuid, uuid, text, text, text, text, jsonb, timestamptz, jsonb) to authenticated;
revoke all on function public.set_knowledge_card_status(uuid, text, text, text) from public, anon;
grant execute on function public.set_knowledge_card_status(uuid, text, text, text) to authenticated;
revoke all on function public.publish_knowledge_card(uuid) from public, anon;
grant execute on function public.publish_knowledge_card(uuid) to authenticated;
revoke all on function public.list_knowledge_cards(uuid) from public, anon;
grant execute on function public.list_knowledge_cards(uuid) to authenticated;
revoke all on function public.search_published_citizen_cards(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.search_published_citizen_cards(uuid, text, integer) to service_role;
revoke all on function public.search_operator_knowledge_cards(uuid, text, integer, uuid[], boolean) from public, anon, authenticated;
grant execute on function public.search_operator_knowledge_cards(uuid, text, integer, uuid[], boolean) to service_role;
revoke all on function public.operator_search_knowledge_cards(text, integer) from public, anon;
grant execute on function public.operator_search_knowledge_cards(text, integer) to authenticated;
