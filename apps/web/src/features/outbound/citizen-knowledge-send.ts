import { canAttachToCitizen, type KnowledgePolicyDocument } from '@epuyen/shared';

export type CitizenKnowledgeSendResult =
  | { ok: true }
  | { ok: false; code: 'CITIZEN_ATTACH_BLOCKED' | 'ENQUEUE_FAILED' };

export type CitizenKnowledgeEnqueue = {
  p_conversation_id: string;
  p_document_id: string;
  p_text: string;
};

// Citizen file send - Evolution runs only after the document is public and attachable.
export async function executeCitizenKnowledgeSend(
  document: KnowledgePolicyDocument,
  evolution: { sendMedia: () => Promise<void> },
): Promise<CitizenKnowledgeSendResult> {
  if (!canAttachToCitizen(document)) {
    return { ok: false, code: 'CITIZEN_ATTACH_BLOCKED' };
  }
  await evolution.sendMedia();
  return { ok: true };
}

// Queue a citizen file - the worker downloads knowledge-docs bytes. No client storage key.
export async function deliverCitizenKnowledgeFile(
  input: { document: KnowledgePolicyDocument; conversationId: string; documentId: string; text: string },
  deps: { enqueue: (args: CitizenKnowledgeEnqueue) => Promise<boolean> },
): Promise<CitizenKnowledgeSendResult> {
  return executeCitizenKnowledgeSend(input.document, {
    sendMedia: async () => {
      const queued = await deps.enqueue({
        p_conversation_id: input.conversationId,
        p_document_id: input.documentId,
        p_text: input.text,
      });
      if (!queued) {
        throw new Error('ENQUEUE_FAILED');
      }
    },
  }).catch((error: unknown) => {
    if (error instanceof Error && error.message === 'ENQUEUE_FAILED') {
      return { ok: false as const, code: 'ENQUEUE_FAILED' as const };
    }
    throw error;
  });
}
