import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd().endsWith('apps/web') ? resolve(process.cwd(), '../..') : process.cwd();
const sql = readFileSync(
  resolve(root, 'supabase/migrations/20261202160000_bot_runs_select_guard.sql'),
  'utf8',
);

// Migration contract - authenticated cannot read bot_runs; history stays on RPCs.
describe('bot_runs select guard', () => {
  it('revokes direct SELECT and drops the conversation-visible policy', () => {
    expect(sql).toContain('revoke select on table public.bot_runs from public, anon, authenticated');
    expect(sql).toContain('drop policy if exists bot_runs_select_visible');
    expect(sql).not.toContain('grant select on table public.bot_runs to authenticated');
  });

  it('keeps the thread log on citizen runs', () => {
    expect(sql).toContain('function public.list_bot_runs');
    expect(sql).toContain("r.audience = 'citizen'");
  });

  it('returns operator drafts only to the author or admin and support', () => {
    expect(sql).toContain('function public.list_operator_assistant_runs');
    expect(sql).toContain("r.audience = 'operator'");
    expect(sql).toContain('r.actor_user_id = auth.uid()');
    expect(sql).toContain("role in ('admin', 'support')");
    expect(sql).toContain('grant execute on function public.list_operator_assistant_runs(uuid) to authenticated, service_role');
  });
});
