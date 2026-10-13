import type { EvolutionWebhook } from '@epuyen/shared';
import type { LogErrorInput } from '@/features/errors/log-error';
import { MissingEnvError } from '@/infrastructure/env';
import type { InboundLine, WebhookStamp } from '@/infrastructure/repositories/lines';
import {
  MESSAGES_UPSERT_EVENT,
  normalizeEvolutionPayload,
  readEvolutionEnvelope,
  sanitizeRawPayload,
} from './normalize-evolution';
import { verifyWebhookSecret } from './verify-secret';

// Evolution webhook - authenticate per line, persist idempotently with area tagging, enqueue process_inbound

// Inbound message row - what the store persists (raw already sanitized, origin/delivery derived from fromMe).
export type InboundMessage = {
  orgId: string;
  areaId: string;
  lineId: string;
  externalId: string;
  direction: 'inbound' | 'outbound';
  origin: 'citizen' | 'handset';
  deliveryStatus: 'sent' | null;
  phoneNormalized: string;
  kind: EvolutionWebhook['kind'];
  body: string | null;
  mediaUrl: string | null;
  mediaMime: string | null;
  latitude: number | null;
  longitude: number | null;
  pushName: string | null;
  raw: Record<string, unknown>;
};

// Process-inbound job - contract payload plus the area used to tag the jobs row.
export type ProcessInboundJob = { messageId: string; lineId: string; orgId: string; areaId: string };

export type PersistResult = { status: 'inserted' | 'duplicate'; messageId: string };

// Store port - implemented by the Supabase adapter (service role) and the in-memory test fake.
export type InboundStore = {
  findLineByInstance(instance: string): Promise<InboundLine | null>;
  stampWebhook(lineId: string, stamp: WebhookStamp): Promise<void>;
  consumePreviousSecret(lineId: string): Promise<void>;
  persistMessage(message: InboundMessage): Promise<PersistResult>;
  enqueueProcessInbound(job: ProcessInboundJob): Promise<void>;
};

// Request and dependencies - body reader and header secret from the route; store factory may throw MissingEnvError.
export type WebhookRequest = { readBody: () => Promise<unknown>; secret: string | null };

export type WebhookDeps = {
  createStore: () => InboundStore;
  logError: (input: LogErrorInput) => Promise<unknown>;
  newTraceId: () => string;
  now?: () => Date;
};

export type WebhookResult = { status: number; body: Record<string, unknown> };

const PUSH_NAME_MAX = 100;

// Response helpers - uniform error and ignored bodies.
function fail(status: number, code: string): WebhookResult {
  return { status, body: { ok: false, code } };
}

function ignored(reason: string): WebhookResult {
  return { status: 200, body: { ok: true, ignored: true, reason } };
}

// toInboundMessage - map a normalized event to the stored row for the resolved line.
function toInboundMessage(line: InboundLine, event: EvolutionWebhook, raw: unknown): InboundMessage {
  return {
    orgId: line.orgId,
    areaId: line.areaId,
    lineId: line.lineId,
    externalId: event.externalId,
    direction: event.fromMe ? 'outbound' : 'inbound',
    origin: event.fromMe ? 'handset' : 'citizen',
    deliveryStatus: event.fromMe ? 'sent' : null,
    phoneNormalized: event.phoneNormalized,
    kind: event.kind,
    body: event.text ?? null,
    mediaUrl: event.mediaUrl ?? null,
    mediaMime: event.mediaMime ?? null,
    latitude: event.latitude ?? null,
    longitude: event.longitude ?? null,
    pushName: event.fromMe ? null : (event.pushName?.slice(0, PUSH_NAME_MAX) ?? null),
    raw: sanitizeRawPayload(raw),
  };
}

// ingestForLine - secret check with stamps, then persist and enqueue for message events.
async function ingestForLine(
  store: InboundStore,
  line: InboundLine,
  raw: unknown,
  event: string | null,
  request: WebhookRequest,
  now: Date,
): Promise<WebhookResult> {
  const check = verifyWebhookSecret(line.secrets, request.secret, now);
  if (!check.ok) {
    await store.stampWebhook(line.lineId, { accepted: false, code: check.code });
    return fail(check.status, check.code);
  }
  if (check.consumePrevious) await store.consumePreviousSecret(line.lineId);
  await store.stampWebhook(line.lineId, { accepted: true });

  if (event !== MESSAGES_UPSERT_EVENT) return ignored('event');
  const normalized = normalizeEvolutionPayload(raw);
  if (normalized.ignored || !normalized.event) return ignored(normalized.reason ?? 'invalid');

  const persisted = await store.persistMessage(toInboundMessage(line, normalized.event, raw));
  if (normalized.event.fromMe) {
    return { status: 200, body: { ok: true, ignored: true, reason: 'from_me', messageId: persisted.messageId } };
  }
  if (persisted.status === 'inserted') {
    await store.enqueueProcessInbound({
      messageId: persisted.messageId,
      lineId: line.lineId,
      orgId: line.orgId,
      areaId: line.areaId,
    });
  }
  return {
    status: 200,
    body: { ok: true, duplicate: persisted.status === 'duplicate', messageId: persisted.messageId },
  };
}

// handleEvolutionWebhook - fail closed on config, resolve line by instance, never stamp unknown lines.
export async function handleEvolutionWebhook(request: WebhookRequest, deps: WebhookDeps): Promise<WebhookResult> {
  const traceId = deps.newTraceId();
  let store: InboundStore;
  try {
    store = deps.createStore();
  } catch (cause) {
    if (!(cause instanceof MissingEnvError)) throw cause;
    await deps.logError({
      source: 'api',
      level: 'error',
      message: 'Evolution webhook misconfigured',
      details: { code: 'SERVICE_MISCONFIGURED', variables: cause.variables },
      traceId,
    });
    return fail(503, 'SERVICE_MISCONFIGURED');
  }

  let raw: unknown;
  try {
    raw = await request.readBody();
  } catch {
    return fail(400, 'INVALID_JSON');
  }
  const envelope = readEvolutionEnvelope(raw);
  if (!envelope.instance) return fail(400, 'INVALID_PAYLOAD');

  let line: InboundLine | null = null;
  try {
    line = await store.findLineByInstance(envelope.instance);
    if (!line) return fail(404, 'LINE_NOT_FOUND');
    return await ingestForLine(store, line, raw, envelope.event, request, deps.now?.() ?? new Date());
  } catch (cause) {
    await deps.logError({
      source: 'api',
      level: 'error',
      message: `Evolution webhook failed: ${cause instanceof Error ? cause.message : 'unknown error'}`,
      details: { code: 'INTERNAL_ERROR', lineId: line?.lineId ?? null },
      traceId,
      orgId: line?.orgId ?? null,
    });
    return fail(500, 'INTERNAL_ERROR');
  }
}
