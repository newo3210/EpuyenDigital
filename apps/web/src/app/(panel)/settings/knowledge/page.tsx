import type { Metadata } from 'next';
import { requirePageRole } from '@/features/auth/server';
import { esAR } from '@/i18n/es-AR';
import { listAreas } from '@/infrastructure/repositories/areas';
import { getOrgBotPaused, listKnowledgeDocuments } from '@/infrastructure/repositories/knowledge';
import { createServerSupabase } from '@/infrastructure/supabase/server';
import { KnowledgeAdmin } from '@/presentation/knowledge/knowledge-admin';

export const metadata: Metadata = { title: esAR.knowledge.title };

type PageProps = {
  searchParams: Promise<{ areaId?: string; visibility?: string; active?: string; indexStatus?: string }>;
};

// Knowledge catalog - admins and area leads manage documents for their scope.
export default async function KnowledgeSettingsPage({ searchParams }: PageProps) {
  const operator = await requirePageRole(['admin', 'area_lead']);
  const params = await searchParams;
  const supabase = await createServerSupabase();
  const active =
    params.active === 'true' ? true : params.active === 'false' ? false : undefined;
  const [documents, botPaused, areas] = await Promise.all([
    listKnowledgeDocuments(supabase, {
      areaId: params.areaId || undefined,
      visibility: params.visibility || undefined,
      indexStatus: params.indexStatus || undefined,
      isActive: active,
      includeOrgWide: true,
    }),
    getOrgBotPaused(supabase),
    listAreas(supabase),
  ]);
  return (
    <KnowledgeAdmin
      documents={documents}
      areas={areas.map((area) => ({ id: area.id, name: area.name }))}
      botPaused={botPaused}
      canPause={operator.role === 'admin'}
      canSetOrgWide={operator.role === 'admin'}
      filters={params}
    />
  );
}
