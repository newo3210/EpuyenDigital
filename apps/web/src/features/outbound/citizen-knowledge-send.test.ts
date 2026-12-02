import { describe, expect, it, vi } from 'vitest';
import { deliverCitizenKnowledgeFile, executeCitizenKnowledgeSend } from './citizen-knowledge-send';

const base = {
  visibility: 'public_guidance' as const,
  citizenUse: 'attach' as const,
  internalUse: 'attach' as const,
  areaId: null,
  shareWithAreaIds: [],
  isActive: true,
  validUntil: null,
};

describe('executeCitizenKnowledgeSend', () => {
  it('rejects an internal document and does not call Evolution', async () => {
    const sendMedia = vi.fn(async () => undefined);
    const result = await executeCitizenKnowledgeSend(
      { ...base, visibility: 'internal', citizenUse: 'none', internalUse: 'summarize' },
      { sendMedia },
    );
    expect(result).toEqual({ ok: false, code: 'CITIZEN_ATTACH_BLOCKED' });
    expect(sendMedia).not.toHaveBeenCalled();
  });

  it('sends a public document marked for citizen attach', async () => {
    const sendMedia = vi.fn(async () => undefined);
    const result = await executeCitizenKnowledgeSend(base, { sendMedia });
    expect(result).toEqual({ ok: true });
    expect(sendMedia).toHaveBeenCalledOnce();
  });

  it('enqueues the document id and does not pass a storage key', async () => {
    const enqueue = vi.fn(async () => true);
    const result = await deliverCitizenKnowledgeFile(
      {
        document: base,
        conversationId: '11111111-1111-4111-8111-111111111111',
        documentId: '22222222-2222-4222-8222-222222222222',
        text: 'Formulario',
      },
      { enqueue },
    );
    expect(result).toEqual({ ok: true });
    expect(enqueue).toHaveBeenCalledWith({
      p_conversation_id: '11111111-1111-4111-8111-111111111111',
      p_document_id: '22222222-2222-4222-8222-222222222222',
      p_text: 'Formulario',
    });
  });

  it('does not enqueue an internal document', async () => {
    const enqueue = vi.fn(async () => true);
    const result = await deliverCitizenKnowledgeFile(
      {
        document: { ...base, visibility: 'internal', citizenUse: 'none', internalUse: 'summarize' },
        conversationId: '11111111-1111-4111-8111-111111111111',
        documentId: '22222222-2222-4222-8222-222222222222',
        text: 'No',
      },
      { enqueue },
    );
    expect(result).toEqual({ ok: false, code: 'CITIZEN_ATTACH_BLOCKED' });
    expect(enqueue).not.toHaveBeenCalled();
  });
});
