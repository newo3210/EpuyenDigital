import { esAR } from '@/i18n/es-AR';
import { WORKER_ACTIVE_MS, connectionLabel, sendModeBanner, workerStatus } from './health';

const copy = esAR.bot;
const NOW = new Date('2026-10-13T15:00:00Z');
const secondsAgo = (seconds: number) => new Date(NOW.getTime() - seconds * 1000).toISOString();

// Worker status - active under 120 s since the latest heartbeat, otherwise stopped with minutes elapsed.
describe('workerStatus', () => {
  it('uses a 120 second threshold', () => {
    expect(WORKER_ACTIVE_MS).toBe(120_000);
    expect(workerStatus(secondsAgo(119), NOW)).toEqual({ state: 'active' });
    expect(workerStatus(secondsAgo(120), NOW)).toEqual({ state: 'stopped', minutesAgo: 2 });
  });

  it('reports whole minutes since the last heartbeat when stopped', () => {
    expect(workerStatus(secondsAgo(180), NOW)).toEqual({ state: 'stopped', minutesAgo: 3 });
    expect(workerStatus(secondsAgo(3 * 3600 + 59), NOW)).toEqual({ state: 'stopped', minutesAgo: 180 });
  });

  it('reports never when no heartbeat exists', () => {
    expect(workerStatus(null, NOW)).toEqual({ state: 'never' });
  });

  it('treats a heartbeat slightly in the future (clock skew) as active', () => {
    expect(workerStatus(new Date(NOW.getTime() + 5000).toISOString(), NOW)).toEqual({ state: 'active' });
  });
});

// Kill-switch banner - prominent warning for dry_run, read-only allowlist notice, nothing in production.
describe('sendModeBanner', () => {
  it('warns that nothing is sent in dry_run', () => {
    expect(sendModeBanner({ sendMode: 'dry_run', allowlistSize: 0 })).toEqual({ tone: 'danger', text: copy.banners.dryRun });
  });

  it('treats a missing settings row as dry_run (worker default)', () => {
    expect(sendModeBanner(null)).toEqual({ tone: 'danger', text: copy.banners.dryRun });
  });

  it('shows the allowlist size read-only', () => {
    expect(sendModeBanner({ sendMode: 'allowlist', allowlistSize: 3 })).toEqual({
      tone: 'warn',
      text: copy.banners.allowlist.replace('{count}', '3'),
    });
  });

  it('shows nothing in production', () => {
    expect(sendModeBanner({ sendMode: 'production', allowlistSize: 0 })).toBeNull();
  });
});

// Connection label - worker-reported state in es-AR; anything else is unknown.
describe('connectionLabel', () => {
  it('maps the four states and falls back to unknown', () => {
    expect(connectionLabel('connected')).toBe('conectado');
    expect(connectionLabel('connecting')).toBe('conectando');
    expect(connectionLabel('disconnected')).toBe('desconectado');
    expect(connectionLabel('unknown')).toBe('desconocido');
    expect(connectionLabel(null)).toBe('desconocido');
    expect(connectionLabel('open')).toBe('desconocido');
  });
});
