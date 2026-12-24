import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd().endsWith('apps/web') ? resolve(process.cwd(), '../..') : process.cwd();
const sql = readFileSync(resolve(root, 'supabase/migrations/20261224160000_pdf_extraction_pages.sql'), 'utf8');

describe('pdf extraction pages migration', () => {
  it('stores extracted pages when extraction fails', () => {
    expect(sql).toContain('function public.set_knowledge_extraction');
    expect(sql).toContain('extracted_pages = coalesce(p_extracted_pages, extracted_pages)');
    expect(sql).toContain("extracted_text = case when next_status = 'ready'");
  });

  it('keeps extraction writes on the service role', () => {
    expect(sql).toContain(
      'revoke all on function public.set_knowledge_extraction(uuid, text, jsonb, text, text, text) from public, anon, authenticated',
    );
    expect(sql).toContain(
      'grant execute on function public.set_knowledge_extraction(uuid, text, jsonb, text, text, text) to service_role',
    );
  });
});
