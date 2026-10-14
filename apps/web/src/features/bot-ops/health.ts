import { esAR } from '@/i18n/es-AR';

const copy = esAR.bot;

// Worker threshold - the worker beats every 30 s; two minutes without one means it stopped.
export const WORKER_ACTIVE_MS = 120_000;

// Worker status - active, stopped (whole minutes since the last beat) or never connected.
export type WorkerStatus = { state: 'active' } | { state: 'stopped'; minutesAgo: number } | { state: 'never' };

export function workerStatus(lastSeenAt: string | null, now: Date): WorkerStatus {
  if (!lastSeenAt) return { state: 'never' };
  const elapsed = now.getTime() - new Date(lastSeenAt).getTime();
  if (elapsed < WORKER_ACTIVE_MS) return { state: 'active' };
  return { state: 'stopped', minutesAgo: Math.floor(elapsed / 60_000) };
}

// Send-mode banner - prominent warning for the kill switch, read-only notice for a SQL-set allowlist.
export type SendSettingsView = { sendMode: string; allowlistSize: number };
export type Banner = { tone: 'danger' | 'warn'; text: string };

export function sendModeBanner(settings: SendSettingsView | null): Banner | null {
  const mode = settings?.sendMode ?? 'dry_run';
  if (mode === 'production') return null;
  if (mode === 'allowlist') {
    return { tone: 'warn', text: copy.banners.allowlist.replace('{count}', String(settings?.allowlistSize ?? 0)) };
  }
  return { tone: 'danger', text: copy.banners.dryRun };
}

// Connection label - last state reported by the worker; anything unexpected reads as unknown.
export function connectionLabel(state: string | null): string {
  const states = copy.connectionStates;
  return state && Object.hasOwn(states, state) ? states[state as keyof typeof states] : states.unknown;
}
