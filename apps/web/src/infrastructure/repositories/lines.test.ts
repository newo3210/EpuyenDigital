import { describe, expect, it } from 'vitest';
import { createSupabaseMock } from '@/test/supabase-mock';
import { consumePreviousSecret, findLineByInstance, stampWebhook } from './lines';

// Fixtures - one Inspectoría line and its hashed secrets row.
const LINE_ID = '00000000-0000-4000-8000-000000000002';
const ORG_ID = '00000000-0000-4000-8000-000000000001';
const AREA_ID = '00000000-0000-4000-8000-000000000003';
const CURRENT_HASH = 'a05053d57329f1f2db9349167de240794c276dac91c96b239e8e2d970d5bedf0';
const PREVIOUS_HASH = 'b'.repeat(64);

const lineRow = { id: LINE_ID, org_id: ORG_ID, area_id: AREA_ID, evolution_instance: 'inspectoria' };
const secretsRow = {
  webhook_secret_hash: CURRENT_HASH,
  previous_secret_hash: PREVIOUS_HASH,
  previous_secret_expires_at: '2026-10-14T12:00:00+00:00',
};

// Find by instance - line identity, area and hashed secrets (service role only).
describe('findLineByInstance', () => {
  it('returns the line with its area and secret hashes', async () => {
    const mock = createSupabaseMock();
    mock.queue('whatsapp_lines', { data: lineRow, error: null });
    mock.queue('whatsapp_line_secrets', { data: secretsRow, error: null });

    await expect(findLineByInstance(mock.client, 'inspectoria')).resolves.toEqual({
      lineId: LINE_ID,
      orgId: ORG_ID,
      areaId: AREA_ID,
      instance: 'inspectoria',
      secrets: {
        currentHash: CURRENT_HASH,
        previousHash: PREVIOUS_HASH,
        previousExpiresAt: '2026-10-14T12:00:00+00:00',
      },
    });
    expect(mock.callsFor('whatsapp_lines')).toEqual([
      { method: 'select', args: ['id, org_id, area_id, evolution_instance'] },
      { method: 'eq', args: ['evolution_instance', 'inspectoria'] },
      { method: 'maybeSingle', args: [] },
    ]);
    expect(mock.callsFor('whatsapp_line_secrets')).toEqual([
      { method: 'select', args: ['webhook_secret_hash, previous_secret_hash, previous_secret_expires_at'] },
      { method: 'eq', args: ['line_id', LINE_ID] },
      { method: 'maybeSingle', args: [] },
    ]);
  });

  it('returns null for an unknown instance without reading secrets', async () => {
    const mock = createSupabaseMock();
    mock.queue('whatsapp_lines', { data: null, error: null });

    await expect(findLineByInstance(mock.client, 'ghost')).resolves.toBeNull();
    expect(mock.callsFor('whatsapp_line_secrets')).toEqual([]);
  });

  it('returns secrets null when the line has no secrets row', async () => {
    const mock = createSupabaseMock();
    mock.queue('whatsapp_lines', { data: lineRow, error: null });
    mock.queue('whatsapp_line_secrets', { data: null, error: null });

    await expect(findLineByInstance(mock.client, 'inspectoria')).resolves.toMatchObject({ secrets: null });
  });

  it('throws lines.read_failed when either query errors', async () => {
    const lineFails = createSupabaseMock();
    lineFails.queue('whatsapp_lines', { data: null, error: { message: 'boom' } });
    await expect(findLineByInstance(lineFails.client, 'inspectoria')).rejects.toMatchObject({
      code: 'lines.read_failed',
    });

    const secretsFail = createSupabaseMock();
    secretsFail.queue('whatsapp_lines', { data: lineRow, error: null });
    secretsFail.queue('whatsapp_line_secrets', { data: null, error: { message: 'boom' } });
    await expect(findLineByInstance(secretsFail.client, 'inspectoria')).rejects.toMatchObject({
      code: 'lines.read_failed',
    });
  });
});

// Stamp webhook - accepted / rejected timestamps through the throttled database function.
describe('stampWebhook', () => {
  it('stamps an accepted request', async () => {
    const mock = createSupabaseMock();
    mock.queue('rpc:stamp_webhook', { data: true, error: null });

    await expect(stampWebhook(mock.client, LINE_ID, { accepted: true })).resolves.toBe(true);
    expect(mock.callsFor('rpc:stamp_webhook')).toEqual([
      { method: 'rpc', args: [{ p_line_id: LINE_ID, p_accepted: true, p_code: '' }] },
    ]);
  });

  it('stamps a rejected request with its code', async () => {
    const mock = createSupabaseMock();
    mock.queue('rpc:stamp_webhook', { data: false, error: null });

    await expect(stampWebhook(mock.client, LINE_ID, { accepted: false, code: 'UNAUTHORIZED' })).resolves.toBe(false);
    expect(mock.callsFor('rpc:stamp_webhook')).toEqual([
      { method: 'rpc', args: [{ p_line_id: LINE_ID, p_accepted: false, p_code: 'UNAUTHORIZED' }] },
    ]);
  });

  it('throws lines.write_failed when the call errors', async () => {
    const mock = createSupabaseMock();
    mock.queue('rpc:stamp_webhook', { data: null, error: { message: 'denied' } });
    await expect(stampWebhook(mock.client, LINE_ID, { accepted: true })).rejects.toMatchObject({
      code: 'lines.write_failed',
    });
  });
});

// Consume previous secret - clears the rotated-out hash after the new secret is used.
describe('consumePreviousSecret', () => {
  it('calls consume_previous_secret for the line', async () => {
    const mock = createSupabaseMock();
    mock.queue('rpc:consume_previous_secret', { data: null, error: null });

    await consumePreviousSecret(mock.client, LINE_ID);
    expect(mock.callsFor('rpc:consume_previous_secret')).toEqual([
      { method: 'rpc', args: [{ p_line_id: LINE_ID }] },
    ]);
  });

  it('throws lines.write_failed when the call errors', async () => {
    const mock = createSupabaseMock();
    mock.queue('rpc:consume_previous_secret', { data: null, error: { message: 'denied' } });
    await expect(consumePreviousSecret(mock.client, LINE_ID)).rejects.toMatchObject({ code: 'lines.write_failed' });
  });
});
