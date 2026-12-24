import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd().endsWith('apps/web') ? resolve(process.cwd(), '../..') : process.cwd();
const sql = readFileSync(resolve(root, 'supabase/migrations/20261224120000_institutional_knowledge_cards.sql'), 'utf8');

describe('institutional knowledge cards migration', () => {
  it('separates extracted and manual sources from the original file', () => {
    expect(sql).toContain('add column if not exists extracted_text');
    expect(sql).toContain('add column if not exists manual_text');
    expect(sql).toContain('extraction_status');
    expect(sql).toContain('function public.set_knowledge_extraction');
  });

  it('creates one card entity with SQL publication and citizen search', () => {
    expect(sql).toContain('create table if not exists public.knowledge_cards');
    expect(sql).toContain('create table if not exists public.knowledge_card_sources');
    expect(sql).toContain('create table if not exists public.knowledge_card_history');
    expect(sql).toContain('function public.publish_knowledge_card');
    expect(sql).toContain('function public.search_published_citizen_cards');
    expect(sql).toContain("c.status = 'published'");
    expect(sql).toContain("c.audience = 'citizen'");
    expect(sql).toContain('for update');
  });

  it('keeps citizen card search on the service role', () => {
    expect(sql).toContain(
      'revoke all on function public.search_published_citizen_cards(uuid, text, integer) from public, anon, authenticated',
    );
    expect(sql).toContain('grant execute on function public.search_published_citizen_cards(uuid, text, integer) to service_role');
  });

  it('lets the panel search published operator cards without exposing citizen search', () => {
    expect(sql).toContain('function public.operator_search_knowledge_cards');
    expect(sql).toContain('grant execute on function public.operator_search_knowledge_cards(text, integer) to authenticated');
  });
});
