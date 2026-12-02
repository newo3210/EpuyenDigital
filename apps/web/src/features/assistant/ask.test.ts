import { describe, expect, it } from 'vitest';
import { runOperatorAsk } from './ask';

describe('runOperatorAsk', () => {
  it('returns a draft with sources and does not enqueue WhatsApp', () => {
    const result = runOperatorAsk({
      question: 'inspeccion',
      actorAreaIds: ['22222222-2222-4222-8222-222222222222'],
      actorIsAdmin: false,
      hits: [
        {
          chunkId: 'c1',
          documentId: 'd1',
          title: 'Protocolo',
          content: 'Pasos de inspeccion edilicia.',
          score: 0.9,
          visibility: 'internal',
          citizenUse: 'none',
          internalUse: 'share_cross_area',
          areaId: '11111111-1111-4111-8111-111111111111',
          shareWithAreaIds: ['22222222-2222-4222-8222-222222222222'],
        },
      ],
    });
    expect(result.audience).toBe('operator');
    expect(result.enqueueWhatsApp).toBe(false);
    expect(result.sources[0]?.title).toBe('Protocolo');
    expect(result.proposedAttachDocumentIds).toEqual(['d1']);
  });

  it('refuses to invent policy when there are no hits', () => {
    const result = runOperatorAsk({
      question: 'algo sin documentacion',
      actorAreaIds: [],
      actorIsAdmin: false,
      hits: [],
    });
    expect(result.decision).toBe('handoff');
    expect(result.answerText).toContain('No hay información oficial suficiente');
    expect(result.enqueueWhatsApp).toBe(false);
  });
});
