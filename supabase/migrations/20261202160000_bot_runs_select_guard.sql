-- Operator assistant drafts quote internal excerpts. Authenticated clients must not SELECT them.
-- Thread history and assistant history stay on SECURITY DEFINER RPCs, same pattern as knowledge_chunks.

drop policy if exists bot_runs_select_visible on public.bot_runs;
revoke select on table public.bot_runs from public, anon, authenticated;

comment on table public.bot_runs is
  'Decision log. No authenticated SELECT. list_bot_runs returns citizen runs. list_operator_assistant_runs returns the caller''s operator drafts, or every operator draft for admin and support.';

-- Thread log - citizen runs for a conversation the caller can already open.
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

-- Operator assistant history - the asking actor, plus admin and support in the same org.
create or replace function public.list_operator_assistant_runs(
  p_conversation_id uuid default null
)
returns table (
  result_id uuid,
  result_decision text,
  result_answer text,
  result_confidence numeric,
  result_handoff_reason text,
  result_sources jsonb,
  result_model text,
  result_actor_user_id uuid,
  result_conversation_id uuid,
  result_created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  role public.user_role := public.current_user_role();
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
  return query
  select
    r.id,
    r.decision::text,
    r.answer,
    r.confidence,
    r.handoff_reason::text,
    r.sources,
    r.model,
    r.actor_user_id,
    r.conversation_id,
    r.created_at
  from public.bot_runs r
  where r.org_id = public.current_org_id()
    and r.audience = 'operator'
    and (
      r.actor_user_id = auth.uid()
      or role in ('admin', 'support')
    )
    and (p_conversation_id is null or r.conversation_id = p_conversation_id)
  order by r.created_at desc
  limit 50;
end;
$$;

revoke all on function public.list_bot_runs(uuid) from public, anon;
grant execute on function public.list_bot_runs(uuid) to authenticated, service_role;

revoke all on function public.list_operator_assistant_runs(uuid) from public, anon;
grant execute on function public.list_operator_assistant_runs(uuid) to authenticated, service_role;
