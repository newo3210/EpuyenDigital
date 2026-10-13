import { describe, expect, it, vi } from 'vitest';
import { MissingEnvError } from '@/infrastructure/env';
import type { InboundLine } from '@/infrastructure/repositories/lines';
import { loadEvolutionFixture, type EvolutionFixtureName } from '@/test/evolution-fixtures';
import { MemoryInboundStore } from '@/test/memory-inbound-store';
import { handleEvolutionWebhook, type WebhookDeps } from './ingest-event';
import { hashWebhookSecret } from './verify-secret';

// Fixtures - the seeded Inspectoría line with a hashed secret and a fixed clock.
const LINE: InboundLine = {
  lineId: '00000000-0000-4000-8000-000000000002',
  orgId: '00000000-0000-4000-8000-000000000001',
  areaId: '00000000-0000-4000-8000-000000000003',
  instance: 'inspectoria',
  secrets: { currentHash: hashWebhookSecret('secret'), previousHash: null, previousExpiresAt: null },
};
const NOW = new Date('2026-10-13T12:00:00.000Z');
const TRACE_ID = '11111111-1111-4111-8111-111111111111';

// Harness - memory store, captured logError calls and a request built from a fixture or raw body.
function setup(line: InboundLine | null = LINE) {
  const store = new MemoryInboundStore();
  if (line) store.lines.set(line.instance, line);
  const logError = vi.fn(async () => 'log-id');
  const deps: WebhookDeps = {
    createStore: () => store,
    logError,
    newTraceId: () => TRACE_ID,
    now: () => NOW,
  };
  return { store, logError, deps };
}

function fixtureRequest(name: EvolutionFixtureName, secret: string | null = 'secret') {
  return { readBody: async () => loadEvolutionFixture(name), secret };
}

// Accepted path - area tagging, origin, push name, job enqueue and webhook stamp.
describe('handleEvolutionWebhook - accepted messages', () => {
  it('persists a citizen text tagged with the line area and enqueues process_inbound', async () => {
    const { store, deps } = setup();

    const result = await handleEvolutionWebhook(fixtureRequest('messages-upsert-text'), deps);

    expect(result.status).toBe(200);
    expect(store.storedMessages).toHaveLength(1);
    expect(store.storedMessages[0]).toMatchObject({
      orgId: LINE.orgId,
      areaId: LINE.areaId,
      lineId: LINE.lineId,
      externalId: '3EB0A1B2C3D4E5F60001',
      direction: 'inbound',
      origin: 'citizen',
      deliveryStatus: null,
      phoneNormalized: '5492944000001',
      kind: 'text',
      body: 'Hola, quiero registrar a mi perro',
      pushName: 'Vecina Prueba',
    });
    expect(store.jobs).toEqual([
      {
        messageId: store.storedMessages[0]!.id,
        lineId: LINE.lineId,
        orgId: LINE.orgId,
        areaId: LINE.areaId,
      },
    ]);
    expect(store.stamps).toEqual([{ lineId: LINE.lineId, stamp: { accepted: true } }]);
  });

  it('stores a duplicate delivery once and still answers 200', async () => {
    const { store, deps } = setup();

    await handleEvolutionWebhook(fixtureRequest('messages-upsert-text'), deps);
    const second = await handleEvolutionWebhook(fixtureRequest('messages-upsert-text'), deps);

    expect(second.status).toBe(200);
    expect(second.body).toMatchObject({ ok: true, duplicate: true });
    expect(store.storedMessages).toHaveLength(1);
    expect(store.jobs).toHaveLength(1);
  });

  it('persists fromMe as a handset outbound echo (sent) without a job or push name', async () => {
    const { store, deps } = setup();

    const result = await handleEvolutionWebhook(fixtureRequest('messages-upsert-from-me'), deps);

    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({ ok: true, ignored: true, reason: 'from_me' });
    expect(store.storedMessages[0]).toMatchObject({
      direction: 'outbound',
      origin: 'handset',
      deliveryStatus: 'sent',
      pushName: null,
      areaId: LINE.areaId,
    });
    expect(store.jobs).toEqual([]);
  });

  it('strips inline base64 and the instance token from raw but keeps key and media content', async () => {
    const { store, deps } = setup();

    await handleEvolutionWebhook(fixtureRequest('messages-upsert-image'), deps);

    const raw = store.storedMessages[0]!.raw as {
      apikey?: unknown;
      data: { key: unknown; message: { base64?: unknown; imageMessage: { mediaKey: unknown } } };
    };
    expect(raw.apikey).toBeUndefined();
    expect(raw.data.message.base64).toBeUndefined();
    expect(raw.data.key).toEqual({
      remoteJid: '5492944000001@s.whatsapp.net',
      fromMe: false,
      id: '3EB0A1B2C3D4E5F60002',
    });
    expect(raw.data.message.imageMessage.mediaKey).toEqual({ '0': 1, '1': 2, '2': 3, '3': 4 });
    expect(JSON.stringify(raw)).not.toContain('/9j/');
  });

  it('never enqueues download_media from the webhook (worker decides, without a CDN URL)', async () => {
    const { store, deps } = setup();

    await handleEvolutionWebhook(fixtureRequest('messages-upsert-image'), deps);

    expect(store.storedMessages[0]).toMatchObject({ kind: 'image', mediaMime: 'image/jpeg' });
    expect(store.jobs).toHaveLength(1);
    expect(Object.keys(store.jobs[0]!)).not.toContain('mediaUrl');
  });

  it('accepts a location message with coordinates', async () => {
    const { store, deps } = setup();

    await handleEvolutionWebhook(fixtureRequest('messages-upsert-location'), deps);

    expect(store.storedMessages[0]).toMatchObject({ kind: 'location', latitude: -42.2311, longitude: -71.3622 });
  });
});

// Ignored payloads - acknowledged after authentication, nothing persisted.
describe('handleEvolutionWebhook - ignored payloads', () => {
  it('ignores group messages after a valid secret', async () => {
    const { store, deps } = setup();

    const result = await handleEvolutionWebhook(fixtureRequest('messages-upsert-group'), deps);

    expect(result).toEqual({ status: 200, body: { ok: true, ignored: true, reason: 'group' } });
    expect(store.storedMessages).toEqual([]);
    expect(store.stamps).toEqual([{ lineId: LINE.lineId, stamp: { accepted: true } }]);
  });

  it('ignores non-message events such as connection.update', async () => {
    const { store, deps } = setup();

    const result = await handleEvolutionWebhook(fixtureRequest('connection-update'), deps);

    expect(result).toEqual({ status: 200, body: { ok: true, ignored: true, reason: 'event' } });
    expect(store.storedMessages).toEqual([]);
  });

  it('ignores a message without a stable id', async () => {
    const { store, deps } = setup();
    const body = loadEvolutionFixture('messages-upsert-text');
    delete (body.data as { key: { id?: string } }).key.id;

    const result = await handleEvolutionWebhook({ readBody: async () => body, secret: 'secret' }, deps);

    expect(result).toEqual({ status: 200, body: { ok: true, ignored: true, reason: 'invalid' } });
    expect(store.storedMessages).toEqual([]);
  });
});

// Rejections - unknown line, bad secret, unconfigured secret, malformed bodies.
describe('handleEvolutionWebhook - rejections', () => {
  it('returns 404 LINE_NOT_FOUND for an unknown instance and stamps nothing', async () => {
    const { store, deps } = setup(null);

    const result = await handleEvolutionWebhook(fixtureRequest('messages-upsert-text'), deps);

    expect(result).toEqual({ status: 404, body: { ok: false, code: 'LINE_NOT_FOUND' } });
    expect(store.stamps).toEqual([]);
    expect(store.storedMessages).toEqual([]);
  });

  it('returns 400 INVALID_PAYLOAD when the envelope names no instance', async () => {
    const { store, deps } = setup();
    const body = loadEvolutionFixture('messages-upsert-text');
    delete body.instance;

    const result = await handleEvolutionWebhook({ readBody: async () => body, secret: 'secret' }, deps);

    expect(result).toEqual({ status: 400, body: { ok: false, code: 'INVALID_PAYLOAD' } });
    expect(store.stamps).toEqual([]);
  });

  it('returns 400 INVALID_JSON when the body cannot be parsed', async () => {
    const { deps } = setup();

    const result = await handleEvolutionWebhook(
      { readBody: async () => Promise.reject(new SyntaxError('bad json')), secret: 'secret' },
      deps,
    );

    expect(result).toEqual({ status: 400, body: { ok: false, code: 'INVALID_JSON' } });
  });

  it('returns 401 and stamps UNAUTHORIZED on a wrong or missing secret', async () => {
    for (const secret of ['wrong', null]) {
      const { store, deps } = setup();

      const result = await handleEvolutionWebhook(fixtureRequest('messages-upsert-text', secret), deps);

      expect(result).toEqual({ status: 401, body: { ok: false, code: 'UNAUTHORIZED' } });
      expect(store.stamps).toEqual([{ lineId: LINE.lineId, stamp: { accepted: false, code: 'UNAUTHORIZED' } }]);
      expect(store.storedMessages).toEqual([]);
      expect(store.jobs).toEqual([]);
    }
  });

  it('returns 503 SECRET_NOT_CONFIGURED and stamps it when the line has no hash', async () => {
    const { store, deps } = setup({ ...LINE, secrets: null });

    const result = await handleEvolutionWebhook(fixtureRequest('messages-upsert-text'), deps);

    expect(result).toEqual({ status: 503, body: { ok: false, code: 'SECRET_NOT_CONFIGURED' } });
    expect(store.stamps).toEqual([
      { lineId: LINE.lineId, stamp: { accepted: false, code: 'SECRET_NOT_CONFIGURED' } },
    ]);
    expect(store.storedMessages).toEqual([]);
  });
});

// Secret rotation - previous secret within grace, consume on first use of the new one.
describe('handleEvolutionWebhook - secret rotation', () => {
  const rotated: InboundLine = {
    ...LINE,
    secrets: {
      currentHash: hashWebhookSecret('new-secret'),
      previousHash: hashWebhookSecret('secret'),
      previousExpiresAt: '2026-10-14T11:00:00.000Z',
    },
  };

  it('accepts the previous secret during the grace window without consuming it', async () => {
    const { store, deps } = setup(rotated);

    const result = await handleEvolutionWebhook(fixtureRequest('messages-upsert-text', 'secret'), deps);

    expect(result.status).toBe(200);
    expect(store.consumed).toEqual([]);
  });

  it('consumes the previous hash on first use of the new secret', async () => {
    const { store, deps } = setup(rotated);

    const result = await handleEvolutionWebhook(fixtureRequest('messages-upsert-text', 'new-secret'), deps);

    expect(result.status).toBe(200);
    expect(store.consumed).toEqual([LINE.lineId]);
  });
});

// Fail-closed configuration and unexpected failures - 503 / 500 with a redacted error log.
describe('handleEvolutionWebhook - configuration and failures', () => {
  it('returns 503 SERVICE_MISCONFIGURED and logs when server env is missing', async () => {
    const { deps, logError } = setup();
    deps.createStore = () => {
      throw new MissingEnvError(['SUPABASE_SERVICE_ROLE_KEY']);
    };
    const readBody = vi.fn(async () => loadEvolutionFixture('messages-upsert-text'));

    const result = await handleEvolutionWebhook({ readBody, secret: 'secret' }, deps);

    expect(result).toEqual({ status: 503, body: { ok: false, code: 'SERVICE_MISCONFIGURED' } });
    expect(readBody).not.toHaveBeenCalled();
    expect(logError).toHaveBeenCalledTimes(1);
    expect(logError).toHaveBeenCalledWith({
      source: 'api',
      level: 'error',
      message: 'Evolution webhook misconfigured',
      details: { code: 'SERVICE_MISCONFIGURED', variables: ['SUPABASE_SERVICE_ROLE_KEY'] },
      traceId: TRACE_ID,
    });
  });

  it('returns 500 INTERNAL_ERROR and logs the line context (no payload, no phone) when persisting fails', async () => {
    const { store, deps, logError } = setup();
    store.failPersist = new Error('insert failed for 5492944000001');

    const result = await handleEvolutionWebhook(fixtureRequest('messages-upsert-text'), deps);

    expect(result).toEqual({ status: 500, body: { ok: false, code: 'INTERNAL_ERROR' } });
    expect(logError).toHaveBeenCalledTimes(1);
    const [input] = logError.mock.calls[0] as unknown as [Record<string, unknown>];
    expect(input).toMatchObject({
      source: 'api',
      level: 'error',
      orgId: LINE.orgId,
      traceId: TRACE_ID,
      details: { code: 'INTERNAL_ERROR', lineId: LINE.lineId },
    });
    expect(JSON.stringify(input.details)).not.toContain('Vecina');
  });
});
