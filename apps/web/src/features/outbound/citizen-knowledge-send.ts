import { canAttachToCitizen, type KnowledgePolicyDocument } from '@epuyen/shared';

export type CitizenKnowledgeSendResult =
  | { ok: true }
  | { ok: false; code: 'CITIZEN_ATTACH_BLOCKED' };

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
