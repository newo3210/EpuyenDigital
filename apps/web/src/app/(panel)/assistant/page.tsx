import type { Metadata } from 'next';
import { requirePageRole } from '@/features/auth/server';
import { esAR } from '@/i18n/es-AR';
import { AssistantPanel } from '@/presentation/assistant/assistant-panel';

export const metadata: Metadata = { title: esAR.assistant.title };

// Internal assistant page - operators ask the corpus without sending WhatsApp.
export default async function AssistantPage() {
  const operator = await requirePageRole(['admin', 'area_lead', 'operator', 'support']);
  return <AssistantPanel canAttach={operator.role !== 'support'} />;
}
