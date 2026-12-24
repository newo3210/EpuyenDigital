import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { requirePageRole } from '@/features/auth/server';
import { esAR } from '@/i18n/es-AR';
import { getKnowledgeDocument, listKnowledgeCards, listLeadAreaIds } from '@/infrastructure/repositories/knowledge';
import { createAdminSupabase } from '@/infrastructure/supabase/admin';
import { createServerSupabase } from '@/infrastructure/supabase/server';
import { KnowledgeConsult } from '@/presentation/knowledge/knowledge-consult';

export const metadata: Metadata = { title: esAR.knowledge.title };

type PageProps = {
  params: Promise<{ documentId: string }>;
};

// Knowledge consult page - original and extracted text, then optional cards.
export default async function KnowledgeConsultPage({ params }: PageProps) {
  const operator = await requirePageRole(['admin', 'area_lead']);
  const { documentId } = await params;
  const supabase = await createServerSupabase();
  const document = await getKnowledgeDocument(supabase, documentId);
  if (!document) notFound();
  const [cards, leadAreaIds] = await Promise.all([
    listKnowledgeCards(supabase, documentId),
    operator.role === 'area_lead' ? listLeadAreaIds(supabase, operator.id) : Promise.resolve([]),
  ]);
  let originalUrl: string | null = null;
  if (document.storagePath) {
    const admin = createAdminSupabase();
    const signed = await admin.storage.from('knowledge-docs').createSignedUrl(document.storagePath, 600);
    originalUrl = signed.data?.signedUrl ?? null;
  }
  return (
    <KnowledgeConsult
      document={document}
      cards={cards}
      originalUrl={originalUrl}
      actorRole={operator.role}
      leadAreaIds={leadAreaIds}
    />
  );
}
