import {
  BOT_OPS_ERROR_CODES,
  areaBotHealthSchema,
  resetSessionInputSchema,
  retryJobInputSchema,
  rotateSecretInputSchema,
} from './bot-ops';

const ID = '0b9f6c2e-3d4a-4e5f-8a9b-1c2d3e4f5a6b';

// Action inputs - uuid ids plus the area slug used to revalidate the Bot page.
describe('bot-ops action inputs', () => {
  it('accepts a job retry and rejects a non-uuid job id or bad slug', () => {
    expect(retryJobInputSchema.parse({ jobId: ID, areaSlug: 'inspectoria' })).toEqual({ jobId: ID, areaSlug: 'inspectoria' });
    expect(retryJobInputSchema.safeParse({ jobId: '42', areaSlug: 'inspectoria' }).success).toBe(false);
    expect(retryJobInputSchema.safeParse({ jobId: ID, areaSlug: '../admin' }).success).toBe(false);
  });

  it('requires the expected step of a session reset', () => {
    expect(resetSessionInputSchema.parse({ sessionId: ID, expectedStep: 'animal_photos', areaSlug: 'inspectoria' })).toEqual({
      sessionId: ID,
      expectedStep: 'animal_photos',
      areaSlug: 'inspectoria',
    });
    expect(resetSessionInputSchema.safeParse({ sessionId: ID, expectedStep: '', areaSlug: 'inspectoria' }).success).toBe(
      false,
    );
    expect(
      resetSessionInputSchema.safeParse({ sessionId: ID, expectedStep: 'not-a-step', areaSlug: 'inspectoria' }).success,
    ).toBe(false);
  });

  it('accepts a line rotation by uuid', () => {
    expect(rotateSecretInputSchema.parse({ lineId: ID, areaSlug: 'inspectoria' })).toEqual({
      lineId: ID,
      areaSlug: 'inspectoria',
    });
    expect(rotateSecretInputSchema.safeParse({ lineId: 'x', areaSlug: 'inspectoria' }).success).toBe(false);
  });
});

// Error codes - the P0001 codes raised by the D5 functions.
describe('BOT_OPS_ERROR_CODES', () => {
  it('lists every panel function error code', () => {
    expect([...BOT_OPS_ERROR_CODES].sort()).toEqual(
      [
        'FORBIDDEN',
        'INVALID_SEND_MODE',
        'JOB_NOT_FAILED',
        'JOB_NOT_FOUND',
        'LINE_NOT_FOUND',
        'SESSION_NOT_FOUND',
        'STALE_SETTINGS',
        'STALE_STEP',
      ].sort(),
    );
  });
});

// area_bot_health - jsonb read model parsed at the boundary.
describe('areaBotHealthSchema', () => {
  it('parses counts, steps and stuck sessions', () => {
    const parsed = areaBotHealthSchema.parse({
      jobs: { pending: 2, processing: 0, failed: 1 },
      sessions_by_step: { animal_photos: 3 },
      stuck_sessions: [
        {
          id: ID,
          phone_normalized: '5492944216586',
          step: 'animal_photos',
          updated_at: '2026-10-13T15:04:05.123456+00:00',
          lease_expired: false,
        },
      ],
    });

    expect(parsed).toEqual({
      jobs: { pending: 2, processing: 0, failed: 1 },
      sessionsByStep: { animal_photos: 3 },
      stuckSessions: [
        {
          id: ID,
          phone: '5492944216586',
          step: 'animal_photos',
          updatedAt: '2026-10-13T15:04:05.123456+00:00',
          leaseExpired: false,
        },
      ],
    });
  });

  it('rejects an unexpected shape', () => {
    expect(areaBotHealthSchema.safeParse({ jobs: {} }).success).toBe(false);
  });
});
