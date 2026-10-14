// Smoke thresholds - same worker liveness rule as the Bot page (heartbeat every 30 s, stopped after 120 s).
export const HEARTBEAT_FRESH_MS = 120_000;

// HTTP probe result - status code or a network error message.
export type ProbeResult = { status: number } | { error: string };

// Smoke inputs - HTTP probes against Vercel plus read-only rows from Supabase.
export type SmokeInputs = {
  health: ProbeResult;
  webhookWithoutSecret: ProbeResult;
  lastHeartbeatAt: string | null;
  connectionState: string | null;
  sendMode: string | null;
  now: Date;
};

export type SmokeCheck = { name: string; ok: boolean; detail: string };

// describeProbe - status or error for the report.
function describeProbe(probe: ProbeResult): string {
  return 'status' in probe ? `HTTP ${probe.status}` : `error: ${probe.error}`;
}

// evaluateSmoke - one check per production requirement, in report order.
export function evaluateSmoke(inputs: SmokeInputs): SmokeCheck[] {
  const heartbeatAge = inputs.lastHeartbeatAt ? inputs.now.getTime() - Date.parse(inputs.lastHeartbeatAt) : null;
  return [
    {
      name: 'health',
      ok: 'status' in inputs.health && inputs.health.status === 200,
      detail: describeProbe(inputs.health),
    },
    {
      name: 'webhook_rejects_without_secret',
      ok: 'status' in inputs.webhookWithoutSecret && inputs.webhookWithoutSecret.status === 401,
      detail: describeProbe(inputs.webhookWithoutSecret),
    },
    {
      name: 'worker_heartbeat',
      ok: heartbeatAge !== null && heartbeatAge < HEARTBEAT_FRESH_MS,
      detail: heartbeatAge === null ? 'no heartbeat' : `${Math.round(heartbeatAge / 1000)} s ago`,
    },
    {
      name: 'whatsapp_connection',
      ok: inputs.connectionState === 'connected',
      detail: inputs.connectionState ?? 'no line',
    },
    {
      name: 'send_mode',
      ok: inputs.sendMode === 'production',
      detail: inputs.sendMode ?? 'no settings row',
    },
  ];
}

export function smokeExitCode(checks: SmokeCheck[]): 0 | 1 {
  return checks.every((check) => check.ok) ? 0 : 1;
}

export function formatSmokeReport(checks: SmokeCheck[]): string {
  return checks.map((check) => `${check.ok ? 'PASS' : 'FAIL'}  ${check.name.padEnd(32)} ${check.detail}`).join('\n');
}

// normalizeAppUrl - deployment origin; http only for a localhost rehearsal.
export function normalizeAppUrl(raw: string): string {
  const url = new URL(raw.trim());
  const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) {
    throw new Error('The app URL must use https (http only for localhost)');
  }
  return url.origin;
}
