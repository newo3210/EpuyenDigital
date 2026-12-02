import { describe, expect, it, vi } from 'vitest';
import { executeCitizenKnowledgeSend } from './citizen-knowledge-send';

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
});
