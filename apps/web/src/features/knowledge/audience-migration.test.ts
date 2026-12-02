import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd().endsWith('apps/web') ? resolve(process.cwd(), '../..') : process.cwd();
const sql = readFileSync(
  resolve(root, 'supabase/migrations/20261202120000_audience_aware_knowledge.sql'),
  'utf8',
);

describe('audience-aware knowledge migration', () => {
  it('adds policy columns, share targets, and bot_runs.audience', () => {
    expect(sql).toContain('add column if not exists visibility');
    expect(sql).toContain('add column if not exists citizen_use');
    expect(sql).toContain('add column if not exists internal_use');
    expect(sql).toContain('add column if not exists share_with_area_ids');
    expect(sql).toContain('add column if not exists audience');
    expect(sql).toContain('knowledge_documents_citizen_attach_public');
  });

  it('keeps chunk search on service role and adds an operator RPC', () => {
    expect(sql).toContain('function public.search_knowledge_chunks');
    expect(sql).toContain('function public.operator_search_knowledge');
    expect(sql).toContain('revoke all on function public.search_knowledge_chunks');
    expect(sql).toContain('to service_role');
    expect(sql).toContain("'operator'");
    expect(sql).toContain('p_audience text');
  });

  it('lets admin and area leads mutate and blocks client table writes', () => {
    expect(sql).toContain('function public.knowledge_actor_can_write');
    expect(sql).toContain("role = 'area_lead'");
    expect(sql).toContain('revoke insert, update, delete on public.knowledge_links');
    expect(sql).toContain('function public.attach_shared_knowledge');
    expect(sql).not.toContain('send_outbound');
  });

  it('stores embeddings inside replace_knowledge_chunks', () => {
    expect(sql).toContain('item->\'embedding\'');
    expect(sql).toContain('function public.set_knowledge_index_status');
    expect(sql).toContain('knowledge-docs');
  });
});
