import { processOneJob } from "../jobs/consumer.js";
import { handleProcessInbound } from "../jobs/process-inbound.js";
import type { JobContext } from "../jobs/types.js";
import { JPEG_BYTES, PNG_BYTES } from "./image-bytes.js";
import { MemoryEvolutionClient } from "./memory-evolution-client.js";
import type { MemoryWorkerStore } from "./memory-store.js";

// Media urls - decryptable fixtures known to the fake Evolution client.
export const PET_URL = "https://cdn.example/pet.jpg";
export const CARD_URL = "https://cdn.example/card.png";

// Inbound message shape - what a citizen sends in one WhatsApp message.
export type InboundPartial = {
  kind: string;
  body?: string | null;
  mediaUrl?: string | null;
  latitude?: number | null;
  longitude?: number | null;
};

// makeRegistrationCtx - dry-run job context with pet (JPEG) and card (PNG) media available.
export function makeRegistrationCtx(store: MemoryWorkerStore): JobContext & { evolution: MemoryEvolutionClient } {
  const evolution = new MemoryEvolutionClient();
  evolution.media.set(PET_URL, { bytes: JPEG_BYTES, mime: "image/jpeg" });
  evolution.media.set(CARD_URL, { bytes: PNG_BYTES, mime: "image/png" });
  return {
    store,
    evolution,
    petRegistryEnabled: true,
    defaultSendMode: "dry_run",
    defaultAllowlist: [],
  };
}

// drain - run queued jobs until the queue is empty (bounded).
export async function drain(ctx: JobContext, max = 100): Promise<void> {
  for (let i = 0; i < max; i++) {
    if (!(await processOneJob(ctx))) break;
  }
}

// receive - seed an inbound message and queue its process_inbound job (not processed).
export async function receive(store: MemoryWorkerStore, phone: string, partial: InboundPartial): Promise<string> {
  const id = crypto.randomUUID();
  store.seedMessage({
    id,
    orgId: store.line.orgId,
    lineId: store.line.id,
    phoneNormalized: phone,
    kind: partial.kind,
    body: partial.body ?? null,
    mediaUrl: partial.mediaUrl ?? null,
    mediaMime: partial.mediaUrl ? "image/jpeg" : null,
    latitude: partial.latitude ?? null,
    longitude: partial.longitude ?? null,
    storagePath: null,
  });
  await store.enqueueJob(store.line.orgId, {
    type: "process_inbound",
    messageId: id,
    lineId: store.line.id,
    orgId: store.line.orgId,
  });
  return id;
}

// receiveOnly - process just this message's conversation step, leaving media jobs queued.
export async function receiveOnly(
  ctx: JobContext,
  store: MemoryWorkerStore,
  phone: string,
  partial: InboundPartial,
): Promise<string> {
  const id = await receive(store, phone, partial);
  store.jobs = store.jobs.filter(
    (job) => !(job.payload.type === "process_inbound" && job.payload.messageId === id),
  );
  await handleProcessInbound(
    { type: "process_inbound", messageId: id, lineId: store.line.id, orgId: store.line.orgId },
    ctx,
  );
  return id;
}

// say - receive a message and drain every resulting job.
export async function say(ctx: JobContext, store: MemoryWorkerStore, phone: string, partial: InboundPartial) {
  const id = await receive(store, phone, partial);
  await drain(ctx);
  return id;
}

// advanceToPhotos - new citizen answers every step up to the animal photo step (health card skipped).
export async function advanceToPhotos(ctx: JobContext, store: MemoryWorkerStore, phone: string): Promise<void> {
  const texts = [
    "hola",
    "ok",
    "Ana Pérez",
    "30111222",
    "Calle Falsa 123",
    "2",
  ];
  for (const body of texts) await say(ctx, store, phone, { kind: "text", body });
  await say(ctx, store, phone, { kind: "location", latitude: -42.244, longitude: -71.37 });
  const animal = ["Luna", "1", "2", "mestiza negra", "2", "adulto", "1", "1", "No"];
  for (const body of animal) await say(ctx, store, phone, { kind: "text", body });
}

// sentTexts - every outbound text persisted for the phone (simulated or sent).
export function sentTexts(store: MemoryWorkerStore, phone: string): string[] {
  return store.outbounds.filter((o) => o.phone === phone).map((o) => o.text);
}
