import { describe, expect, it } from 'vitest';
import { evaluateSmoke, formatSmokeReport, normalizeAppUrl, smokeExitCode, type SmokeInputs } from './checks';

const NOW = new Date('2026-10-14T12:00:00Z');

const HEALTHY: SmokeInputs = {
  health: { status: 200 },
  webhookWithoutSecret: { status: 401 },
  lastHeartbeatAt: '2026-10-14T11:59:30Z',
  connectionState: 'connected',
  sendMode: 'production',
  now: NOW,
};

describe('evaluateSmoke', () => {
  it('passes every check on a healthy stack', () => {
    const checks = evaluateSmoke(HEALTHY);
    expect(checks.map((check) => check.name)).toEqual([
      'health',
      'webhook_rejects_without_secret',
      'worker_heartbeat',
      'whatsapp_connection',
      'send_mode',
    ]);
    expect(checks.every((check) => check.ok)).toBe(true);
    expect(smokeExitCode(checks)).toBe(0);
  });

  it('fails health on non-200 or network error', () => {
    expect(evaluateSmoke({ ...HEALTHY, health: { status: 500 } })[0]?.ok).toBe(false);
    expect(evaluateSmoke({ ...HEALTHY, health: { error: 'fetch failed' } })[0]?.ok).toBe(false);
  });

  it('requires exactly 401 from the webhook without secret (503 = misconfigured, 200 = open)', () => {
    for (const status of [200, 404, 503]) {
      expect(evaluateSmoke({ ...HEALTHY, webhookWithoutSecret: { status } })[1]?.ok).toBe(false);
    }
  });

  it('requires a heartbeat newer than 120 s', () => {
    expect(evaluateSmoke({ ...HEALTHY, lastHeartbeatAt: '2026-10-14T11:58:01Z' })[2]?.ok).toBe(true);
    expect(evaluateSmoke({ ...HEALTHY, lastHeartbeatAt: '2026-10-14T11:58:00Z' })[2]?.ok).toBe(false);
    expect(evaluateSmoke({ ...HEALTHY, lastHeartbeatAt: null })[2]?.ok).toBe(false);
  });

  it('requires the line connected (Evolution "open") and send mode production', () => {
    expect(evaluateSmoke({ ...HEALTHY, connectionState: 'disconnected' })[3]?.ok).toBe(false);
    expect(evaluateSmoke({ ...HEALTHY, connectionState: null })[3]?.ok).toBe(false);
    expect(evaluateSmoke({ ...HEALTHY, sendMode: 'dry_run' })[4]?.ok).toBe(false);
    expect(smokeExitCode(evaluateSmoke({ ...HEALTHY, sendMode: 'dry_run' }))).toBe(1);
  });
});

describe('formatSmokeReport', () => {
  it('prints one PASS/FAIL line per check', () => {
    const text = formatSmokeReport(evaluateSmoke({ ...HEALTHY, sendMode: 'dry_run' }));
    expect(text).toMatch(/PASS\s+health/);
    expect(text).toMatch(/FAIL\s+send_mode/);
  });
});

describe('normalizeAppUrl', () => {
  it('keeps the origin of an https deployment', () => {
    expect(normalizeAppUrl('https://epuyen.vercel.app/')).toBe('https://epuyen.vercel.app');
  });

  it('allows http only on localhost (rehearsal)', () => {
    expect(normalizeAppUrl('http://localhost:3000')).toBe('http://localhost:3000');
    expect(() => normalizeAppUrl('http://epuyen.vercel.app')).toThrow('https');
    expect(() => normalizeAppUrl('')).toThrow();
  });
});
