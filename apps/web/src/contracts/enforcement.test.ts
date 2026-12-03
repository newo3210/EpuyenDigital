import { describe, expect, it } from 'vitest';
import {
  attentionCallInputSchema,
  isEnforcementErrorCode,
  markDeceasedInputSchema,
  rabiesUploadMetaSchema,
  voidAttentionCallInputSchema,
} from './enforcement';

const animalId = '7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d';

describe('enforcement contracts', () => {
  it('accepts a valid attention call', () => {
    expect(attentionCallInputSchema.parse({ animalId, areaSlug: 'inspectoria' })).toEqual({
      animalId,
      areaSlug: 'inspectoria',
    });
  });

  it('rejects a short void reason', () => {
    expect(voidAttentionCallInputSchema.safeParse({ callId: animalId, areaSlug: 'inspectoria', reason: 'x' }).success).toBe(
      false,
    );
  });

  it('accepts a rabies vaccination date', () => {
    expect(
      rabiesUploadMetaSchema.parse({ animalId, areaSlug: 'inspectoria', vaccinatedOn: '2026-03-01' }).vaccinatedOn,
    ).toBe('2026-03-01');
  });

  it('requires expectedStatus active for death', () => {
    expect(
      markDeceasedInputSchema.safeParse({
        animalId,
        areaSlug: 'inspectoria',
        deceasedOn: '2026-10-01',
        expectedStatus: 'deceased',
      }).success,
    ).toBe(false);
  });

  it('recognizes enforcement error codes', () => {
    expect(isEnforcementErrorCode('ANIMAL_DECEASED')).toBe(true);
    expect(isEnforcementErrorCode('CLAIM_CONFLICT')).toBe(false);
  });
});
