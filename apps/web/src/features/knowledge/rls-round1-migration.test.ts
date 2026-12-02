import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd().endsWith('apps/web') ? resolve(process.cwd(), '../..') : process.cwd();
const sql = readFileSync(
  resolve(root, 'supabase/migrations/20261202143000_knowledge_rls_storage_guards.sql'),
  'utf8',
);

describe('knowledge RLS and storage guards', () => {
  it('revokes direct chunk reads and scopes document select to the caller', () => {
    expect(sql).toContain('revoke select on table public.knowledge_chunks');
    expect(sql).toContain('drop policy if exists knowledge_chunks_select_org');
    expect(sql).toContain('knowledge_documents_select_audience');
    expect(sql).toContain('function public.knowledge_document_visible_to_caller');
    expect(sql).not.toContain('grant select on table public.knowledge_chunks to authenticated');
  });

  it('assigns the title from a variable and checks the storage path prefix', () => {
    expect(sql).toContain('v_title text');
    expect(sql).toContain('set title = v_title');
    expect(sql).not.toContain('set title = title');
    expect(sql).toContain("public.current_org_id()::text || '/%'");
  });

  it('enqueues citizen knowledge sends without a client media path', () => {
    expect(sql).toContain('function public.enqueue_citizen_knowledge_send');
    expect(sql).toContain("'knowledgeDocumentId', doc.id");
    expect(sql).not.toContain("'mediaPath'");
  });

  it('lets operator search receive a query embedding and enqueues assistant_ask', () => {
    expect(sql).toContain('function public.operator_search_knowledge');
    expect(sql).toContain('p_query_embedding text');
    expect(sql).toContain('function public.enqueue_assistant_ask');
    expect(sql).toContain("'recordedRunId', p_recorded_run_id");
    expect(sql).toContain("r.audience = 'citizen'");
  });
});
