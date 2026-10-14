import { createClient } from '@supabase/supabase-js';
import type { Database } from '@epuyen/shared';
import { ask } from './bootstrap/prompt';
import { evaluateSmoke, formatSmokeReport, normalizeAppUrl, smokeExitCode, type ProbeResult } from './smoke/checks';

// Smoke targets - production org and line (same natural keys as the bootstrap).
const ORG_SLUG = 'epuyen';
const LINE_INSTANCE = 'inspectoria';

// probe - HTTP status or the network error message (bodies are never printed).
async function probe(url: string, init?: RequestInit): Promise<ProbeResult> {
  try {
    const response = await fetch(url, init);
    return { status: response.status };
  } catch (error) {
    return { error: error instanceof Error ? error.message : 'request failed' };
  }
}

// Entry point - read-only checks except the rejected webhook stamp the 401 probe leaves on the line.
async function main(): Promise<void> {
  const supabaseUrl = process.env.SMOKE_SUPABASE_URL || process.env.SUPABASE_CLOUD_URL;
  const serviceRoleKey = process.env.SMOKE_SERVICE_ROLE_KEY || process.env.SUPABASE_CLOUD_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('Missing SUPABASE_CLOUD_URL / SUPABASE_CLOUD_SERVICE_ROLE_KEY (or SMOKE_* overrides)');
  }
  const appUrl = normalizeAppUrl(process.env.SMOKE_APP_URL || (await ask('App URL (https://<vercel-domain>): ')));
  const client = createClient<Database>(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const org = await client.from('organizations').select('id').eq('slug', ORG_SLUG).maybeSingle();
  if (org.error) throw new Error(`organizations read failed: ${org.error.message}`);
  const orgId = org.data?.id ?? '00000000-0000-0000-0000-000000000000';

  const [health, webhookWithoutSecret, heartbeat, line, settings] = await Promise.all([
    probe(`${appUrl}/api/health`),
    probe(`${appUrl}/api/webhooks/evolution`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ event: 'messages.upsert', instance: LINE_INSTANCE, data: {} }),
    }),
    client
      .from('worker_heartbeats')
      .select('last_seen_at')
      .eq('org_id', orgId)
      .order('last_seen_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    client.from('whatsapp_lines').select('connection_state').eq('evolution_instance', LINE_INSTANCE).maybeSingle(),
    client.from('org_settings').select('send_mode').eq('org_id', orgId).maybeSingle(),
  ]);
  for (const result of [heartbeat, line, settings]) {
    if (result.error) throw new Error(`read failed: ${result.error.message}`);
  }

  const checks = evaluateSmoke({
    health,
    webhookWithoutSecret,
    lastHeartbeatAt: heartbeat.data?.last_seen_at ?? null,
    connectionState: line.data?.connection_state ?? null,
    sendMode: settings.data?.send_mode ?? null,
    now: new Date(),
  });
  console.log(`Smoke test - ${appUrl}`);
  console.log(formatSmokeReport(checks));
  process.exit(smokeExitCode(checks));
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'smoke:prod failed');
  process.exit(1);
});
