import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MissingEnvError } from '@/infrastructure/env';
import { normalizeEvolutionPayload } from '@/features/whatsapp-inbound/normalize-evolution';

// Server-only collaborators - admin client fails like a missing env; error logger is captured.
const logServerError = vi.fn(async () => 'log-id');
vi.mock('@/features/errors/server', () => ({ logServerError }));
vi.mock('@/infrastructure/supabase/admin', () => ({
  createAdminSupabase: () => {
    throw new MissingEnvError(['SUPABASE_SERVICE_ROLE_KEY']);
  },
}));

const here = path.dirname(fileURLToPath(import.meta.url));
const routeSource = readFileSync(path.join(here, 'route.ts'), 'utf8');

// Thin route - no business logic, store selection or env access in the HTTP adapter.
describe('evolution webhook route thinness', () => {
  it('stays under 40 lines', () => {
    expect(routeSource.trimEnd().split('\n').length).toBeLessThan(40);
  });

  it('does not read env, build clients or call Evolution', () => {
    expect(routeSource).not.toMatch(/process\.env|createClient\(|getSupabaseInboundStore/);
    expect(routeSource).not.toMatch(/HttpEvolutionClient|sendText|downloadMedia|openai|anthropic/i);
  });
});

// Fail closed - missing server env answers 503 SERVICE_MISCONFIGURED and is logged.
describe('POST /api/webhooks/evolution', () => {
  beforeEach(() => logServerError.mockClear());

  it('returns 503 SERVICE_MISCONFIGURED when the service role env is missing', async () => {
    const { POST } = await import('./route');
    const request = new Request('http://localhost/api/webhooks/evolution', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-webhook-secret': 'secret' },
      body: JSON.stringify({ event: 'messages.upsert', instance: 'inspectoria', data: {} }),
    });

    const response = await POST(request);

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({ ok: false, code: 'SERVICE_MISCONFIGURED' });
    expect(logServerError).toHaveBeenCalledTimes(1);
    expect(logServerError).toHaveBeenCalledWith(expect.objectContaining({ source: 'api' }));
  });
});

// Normalizer - pure mapping from the Evolution envelope to the inbound contract.
describe('normalizeEvolutionPayload', () => {
  it('ignores group payloads', () => {
    const result = normalizeEvolutionPayload({
      instance: 'inspectoria',
      data: { key: { id: 'g1', remoteJid: '120363@g.us' }, message: { conversation: 'hola grupo' } },
    });
    expect(result).toMatchObject({ ignored: true, reason: 'group' });
  });

  it('normalizes text inbound', () => {
    const result = normalizeEvolutionPayload({
      instance: 'inspectoria',
      data: { key: { id: 't1', remoteJid: '5492944216586@s.whatsapp.net' }, message: { conversation: 'hola' } },
    });
    expect(result.ignored).toBe(false);
    expect(result.event?.kind).toBe('text');
    expect(result.event?.phoneNormalized).toBe('5492944216586');
  });

  it('ignores payloads without a stable Evolution message id', () => {
    const result = normalizeEvolutionPayload({
      instance: 'inspectoria',
      data: { key: { remoteJid: '5492944216586@s.whatsapp.net' }, message: { conversation: 'hola' } },
    });
    expect(result).toMatchObject({ ignored: true, reason: 'invalid' });
  });

  it('keeps fromMe so the service can route it as a handset echo', () => {
    const result = normalizeEvolutionPayload({
      instance: 'inspectoria',
      data: {
        key: { id: 'fm1', remoteJid: '5492944216586@s.whatsapp.net', fromMe: true },
        message: { conversation: 'escrito en el teléfono' },
      },
    });
    expect(result.event?.fromMe).toBe(true);
  });
});
