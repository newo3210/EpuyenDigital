import type { PanelSendMode } from '@epuyen/shared';
import { areaBotHealthSchema, isBotOpsErrorCode, type AreaBotHealth } from '@/contracts/bot-ops';
import { RepositoryError, type DbClient } from './errors';

// Page sizes - failed jobs per page and the latest config events shown.
export const FAILED_JOBS_PAGE_SIZE = 25;
export const BOT_EVENTS_LIMIT = 20;

// Read models - line status, send settings, failed job and config event rows in camelCase.
export type LineStatus = {
  id: string;
  name: string;
  displayPhone: string | null;
  connectionState: string;
  connectionCheckedAt: string | null;
  lastWebhookAt: string | null;
  lastWebhookRejectedAt: string | null;
  lastWebhookRejectedCode: string | null;
};

export type SendSettings = { sendMode: string; allowlistSize: number; updatedAt: string };

export type FailedJob = {
  id: string;
  jobType: string;
  attempts: number;
  maxAttempts: number;
  error: string | null;
  createdAt: string;
  lastAttemptAt: string;
};

export type BotEvent = {
  id: string;
  eventType: string;
  details: unknown;
  createdAt: string;
  actorName: string | null;
};

// rpcFailure - P0001 codes raised by the D5 functions keep their code; anything else is generic.
function rpcFailure(error: { message: string; code?: string }): RepositoryError {
  if (error.code === 'P0001' && isBotOpsErrorCode(error.message)) return new RepositoryError(error.message, error.message);
  return new RepositoryError('bot_ops.rpc_failed', error.message);
}

// getAreaBotHealth - area_bot_health (invoker, RLS) parsed at the boundary.
export async function getAreaBotHealth(client: DbClient, areaId: string): Promise<AreaBotHealth> {
  const { data, error } = await client.rpc('area_bot_health', { p_area_id: areaId });
  if (error) throw new RepositoryError('bot_ops.read_failed', error.message);
  const parsed = areaBotHealthSchema.safeParse(data);
  if (!parsed.success) throw new RepositoryError('bot_ops.health_invalid', 'unexpected area_bot_health shape');
  return parsed.data;
}

// listAreaLineStatus - connection and webhook stamps of the area lines (secrets live in another table, never read).
export async function listAreaLineStatus(client: DbClient, areaId: string): Promise<LineStatus[]> {
  const { data, error } = await client
    .from('whatsapp_lines')
    .select(
      'id, name, display_phone, connection_state, connection_checked_at, last_webhook_at, last_webhook_rejected_at, last_webhook_rejected_code',
    )
    .eq('area_id', areaId)
    .order('name');
  if (error) throw new RepositoryError('bot_ops.read_failed', error.message);
  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    displayPhone: row.display_phone,
    connectionState: row.connection_state,
    connectionCheckedAt: row.connection_checked_at,
    lastWebhookAt: row.last_webhook_at,
    lastWebhookRejectedAt: row.last_webhook_rejected_at,
    lastWebhookRejectedCode: row.last_webhook_rejected_code,
  }));
}

// getLatestHeartbeat - newest last_seen_at among the org workers, null when none ever ran.
export async function getLatestHeartbeat(client: DbClient, orgId: string): Promise<string | null> {
  const { data, error } = await client
    .from('worker_heartbeats')
    .select('last_seen_at')
    .eq('org_id', orgId)
    .order('last_seen_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new RepositoryError('bot_ops.read_failed', error.message);
  return data?.last_seen_at ?? null;
}

// getSendSettings - effective send mode, allowlist size (never the phones on the page) and the lock timestamp.
export async function getSendSettings(client: DbClient, orgId: string): Promise<SendSettings | null> {
  const { data, error } = await client
    .from('org_settings')
    .select('send_mode, allowlist_phones, updated_at')
    .eq('org_id', orgId)
    .maybeSingle();
  if (error) throw new RepositoryError('bot_ops.read_failed', error.message);
  if (!data) return null;
  return { sendMode: data.send_mode, allowlistSize: data.allowlist_phones.length, updatedAt: data.updated_at };
}

// listFailedJobs - failed jobs of the area, newest first, one look-ahead row; payload is never selected.
export async function listFailedJobs(
  client: DbClient,
  areaId: string,
  page: number,
): Promise<{ jobs: FailedJob[]; hasNextPage: boolean }> {
  const from = (page - 1) * FAILED_JOBS_PAGE_SIZE;
  const { data, error } = await client
    .from('jobs')
    .select('id, job_type, attempts, max_attempts, error, created_at, updated_at')
    .eq('area_id', areaId)
    .eq('status', 'failed')
    .order('created_at', { ascending: false })
    .range(from, from + FAILED_JOBS_PAGE_SIZE);
  if (error) throw new RepositoryError('bot_ops.read_failed', error.message);
  const rows = data ?? [];
  return {
    hasNextPage: rows.length > FAILED_JOBS_PAGE_SIZE,
    jobs: rows.slice(0, FAILED_JOBS_PAGE_SIZE).map((row) => ({
      id: row.id,
      jobType: row.job_type,
      attempts: row.attempts,
      maxAttempts: row.max_attempts,
      error: row.error,
      createdAt: row.created_at,
      lastAttemptAt: row.updated_at,
    })),
  };
}

// listRecentBotEvents - latest events of the area plus org-wide ones (send mode); RLS limits to admins and leads.
export async function listRecentBotEvents(client: DbClient, areaId: string): Promise<BotEvent[]> {
  const { data, error } = await client
    .from('bot_config_events')
    .select('id, event_type, details, created_at, actor:profiles(full_name)')
    .or(`area_id.eq.${areaId},area_id.is.null`)
    .order('created_at', { ascending: false })
    .limit(BOT_EVENTS_LIMIT);
  if (error) throw new RepositoryError('bot_ops.read_failed', error.message);
  return (data ?? []).map((row) => ({
    id: row.id,
    eventType: row.event_type,
    details: row.details,
    createdAt: row.created_at,
    actorName: row.actor?.full_name ?? null,
  }));
}

// isAreaLead - is_area_lead under the user session (membership lead flag or area_lead role).
export async function isAreaLead(client: DbClient, areaId: string): Promise<boolean> {
  const { data, error } = await client.rpc('is_area_lead', { p_area_id: areaId });
  if (error) throw new RepositoryError('bot_ops.read_failed', error.message);
  return data === true;
}

// setBotSendMode - set_bot_send_mode with the optimistic lock (null when no settings row exists yet).
export async function setBotSendMode(
  client: DbClient,
  sendMode: PanelSendMode,
  expectedUpdatedAt: string | null,
): Promise<void> {
  // Generated RPC args mark the timestamp non-null; SQL accepts null for the first insert.
  const { error } = await client.rpc('set_bot_send_mode', {
    p_send_mode: sendMode,
    p_expected_updated_at: expectedUpdatedAt as string,
  });
  if (error) throw rpcFailure(error);
}

// rotateLineWebhookSecret - returns the plaintext exactly once; only the hash is stored.
export async function rotateLineWebhookSecret(client: DbClient, lineId: string): Promise<string> {
  const { data, error } = await client.rpc('rotate_line_webhook_secret', { p_line_id: lineId });
  if (error) throw rpcFailure(error);
  if (typeof data !== 'string' || data.length === 0) {
    throw new RepositoryError('bot_ops.rpc_failed', 'rotation returned no secret');
  }
  return data;
}

// retryFailedJob - retry_failed_job (failed → pending).
export async function retryFailedJob(client: DbClient, jobId: string): Promise<void> {
  const { error } = await client.rpc('retry_failed_job', { p_job_id: jobId });
  if (error) throw rpcFailure(error);
}

// resetRegistrationSession - reset_registration_session guarded by the step the operator saw.
export async function resetRegistrationSession(client: DbClient, sessionId: string, expectedStep: string): Promise<void> {
  const { error } = await client.rpc('reset_registration_session', {
    p_session_id: sessionId,
    p_expected_step: expectedStep,
  });
  if (error) throw rpcFailure(error);
}
