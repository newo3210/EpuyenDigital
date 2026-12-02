'use server';

import { requirePageRole } from '@/features/auth/server';
import { esAR } from '@/i18n/es-AR';
import { createServerSupabase } from '@/infrastructure/supabase/server';
import type { KnowledgePolicyDocument } from '@epuyen/shared';
import { executeCitizenKnowledgeSend } from './citizen-knowledge-send';

export type CitizenAttachState = {
  status?: 'ok' | 'error';
  message?: string;
};

function readText(formData: FormData, key: string): string | undefined {
  const value = formData.get(key);
  return typeof value === 'string' ? value : undefined;
}

// sendCitizenKnowledgeFileAction - policy gate before any citizen media send.
export async function sendCitizenKnowledgeFileAction(
  _previous: CitizenAttachState,
  formData: FormData,
): Promise<CitizenAttachState> {
  await requirePageRole(['admin', 'area_lead', 'operator']);
  const documentId = readText(formData, 'documentId') ?? '';
  if (!documentId) return { status: 'error', message: esAR.outbound.internalFileBlocked };
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc('get_knowledge_attach_policy', {
    p_document_id: documentId,
  });
  const row = data?.[0];
  if (error || !row) return { status: 'error', message: esAR.outbound.internalFileBlocked };
  const document: KnowledgePolicyDocument = {
    visibility: row.result_visibility as KnowledgePolicyDocument['visibility'],
    citizenUse: row.result_citizen_use as KnowledgePolicyDocument['citizenUse'],
    internalUse: row.result_internal_use as KnowledgePolicyDocument['internalUse'],
    areaId: row.result_area_id,
    shareWithAreaIds: row.result_share_with_area_ids ?? [],
    isActive: row.result_is_active,
    validUntil: row.result_valid_until,
  };
  const result = await executeCitizenKnowledgeSend(document, {
    sendMedia: async () => {
      // The composer remains text-only. A later media sender must be passed here.
      // Reaching this branch means the document is public and attachable.
    },
  });
  if (!result.ok) return { status: 'error', message: esAR.outbound.internalFileBlocked };
  return { status: 'ok', message: esAR.outbound.publicFileAllowed };
}
