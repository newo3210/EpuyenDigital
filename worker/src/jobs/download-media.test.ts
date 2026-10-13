import { describe, expect, it } from "vitest";
import { MemoryEvolutionClient } from "../test/memory-evolution-client.js";
import { MemoryWorkerStore } from "../test/memory-store.js";
import { processOneJob } from "./consumer.js";
import { handleProcessInbound } from "./process-inbound.js";
import type { JobContext } from "./types.js";

// Test data - citizen phone, CDN url inside the message content and image byte headers.
const PHONE = "5492944000001";
const CDN_URL = "https://mmg.whatsapp.net/o1/v/t62.7118-24/f1/m231/inbound.enc";
const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
const WEBP = Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56]);
const PDF = Uint8Array.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]);
const RESEND_TEXT = "No pudimos guardar la foto, ¿podés enviarla de nuevo?";

// Fixture builders - store + fake Evolution, an image message and a photo-step session.
function setup() {
  const store = new MemoryWorkerStore();
  const evolution = new MemoryEvolutionClient();
  const ctx: JobContext = {
    store,
    evolution,
    petRegistryEnabled: true,
    defaultSendMode: "dry_run",
    defaultAllowlist: [],
  };
  return { store, evolution, ctx };
}

function seedImage(store: MemoryWorkerStore): string {
  const id = crypto.randomUUID();
  store.seedMessage({
    id,
    orgId: store.line.orgId,
    lineId: store.line.id,
    phoneNormalized: PHONE,
    kind: "image",
    body: null,
    mediaUrl: CDN_URL,
    mediaMime: "image/jpeg",
    latitude: null,
    longitude: null,
    storagePath: null,
  });
  return id;
}

function seedPhotoSession(store: MemoryWorkerStore, pendingIds: string[], completedAnimalId?: string) {
  return store.seedSession({
    phone: PHONE,
    step: "animal_photos",
    payload: {
      pendingMediaMessageIds: pendingIds,
      pendingMediaKinds: Object.fromEntries(pendingIds.map((id) => [id, "animal" as const])),
      ...(completedAnimalId ? { completedAnimalId, completedMunicipalId: "EPU-2026-0001" } : {}),
    },
  });
}

async function enqueueDownload(
  store: MemoryWorkerStore,
  messageId: string,
  sessionId: string,
  options: { attemptsUsed?: number } = {},
) {
  await store.enqueueJob(store.line.orgId, {
    type: "download_media",
    messageId,
    orgId: store.line.orgId,
    areaId: store.line.areaId,
    kind: "animal",
    sessionId,
  });
  const job = store.jobs[store.jobs.length - 1];
  if (job && options.attemptsUsed) job.attempts = options.attemptsUsed;
  return job;
}

// Success path - Evolution decrypt, sniffed MIME, area-scoped path, message + photo linking.
describe("download_media success", () => {
  it.each([
    ["PNG", PNG, "image/png", "png"],
    ["JPEG", JPEG, "image/jpeg", "jpg"],
    ["WebP", WEBP, "image/webp", "webp"],
  ])("stores %s under {org}/{area}/{message}.{ext} with the sniffed MIME", async (_label, bytes, mime, ext) => {
    const { store, evolution, ctx } = setup();
    evolution.media.set(CDN_URL, { bytes, mime: "image/jpeg" });
    const messageId = seedImage(store);
    const session = seedPhotoSession(store, [messageId]);
    await enqueueDownload(store, messageId, session.id);

    await processOneJob(ctx);

    const path = `${store.line.orgId}/${store.line.areaId}/${messageId}.${ext}`;
    expect(store.jobs[0]?.status).toBe("done");
    expect(store.storage.get(path)?.mime).toBe(mime);
    expect((await store.getMessage(messageId))?.storagePath).toBe(path);
  });

  it("asks Evolution with the stored key + content and the line instance", async () => {
    const { store, evolution, ctx } = setup();
    evolution.media.set(CDN_URL, { bytes: JPEG, mime: "image/jpeg" });
    const messageId = seedImage(store);
    const session = seedPhotoSession(store, [messageId]);
    await enqueueDownload(store, messageId, session.id);

    await processOneJob(ctx);

    const message = await store.getMessage(messageId);
    expect(evolution.downloads).toEqual([{ instance: store.line.instance, media: message?.mediaRef }]);
  });

  it("links the photo in animal_photos when the animal already exists", async () => {
    const { store, evolution, ctx } = setup();
    evolution.media.set(CDN_URL, { bytes: JPEG, mime: "image/jpeg" });
    const messageId = seedImage(store);
    const animalId = crypto.randomUUID();
    const session = seedPhotoSession(store, [messageId], animalId);
    await enqueueDownload(store, messageId, session.id);

    await processOneJob(ctx);

    expect(store.photos).toEqual([
      {
        animalId,
        kind: "animal",
        storagePath: `${store.line.orgId}/${store.line.areaId}/${messageId}.jpg`,
        orgId: store.line.orgId,
      },
    ]);
  });
});

// Rejections - non-image bytes and oversized media fail at once without storing anything.
describe("download_media rejections", () => {
  it("rejects non-image bytes even when Evolution claims image/jpeg", async () => {
    const { store, evolution, ctx } = setup();
    evolution.media.set(CDN_URL, { bytes: PDF, mime: "image/jpeg" });
    const messageId = seedImage(store);
    const session = seedPhotoSession(store, [messageId]);
    await enqueueDownload(store, messageId, session.id);

    await processOneJob(ctx);

    expect(store.jobs[0]).toMatchObject({ status: "failed", attempts: 1, error: "UNSUPPORTED_MEDIA" });
    expect(store.storage.size).toBe(0);
  });

  it("rejects media over 10 MB", async () => {
    const { store, evolution, ctx } = setup();
    const large = new Uint8Array(10 * 1024 * 1024 + 1);
    large.set(JPEG);
    evolution.media.set(CDN_URL, { bytes: large, mime: "image/jpeg" });
    const messageId = seedImage(store);
    const session = seedPhotoSession(store, [messageId]);
    await enqueueDownload(store, messageId, session.id);

    await processOneJob(ctx);

    expect(store.jobs[0]).toMatchObject({ status: "failed", attempts: 1, error: "MEDIA_TOO_LARGE" });
    expect(store.storage.size).toBe(0);
  });
});

// Failure handling - retries stay silent; the final failure re-prompts and clears the pending photo.
describe("download_media failures", () => {
  it("retries a transient failure without messaging the citizen", async () => {
    const { store, ctx } = setup();
    const messageId = seedImage(store);
    const session = seedPhotoSession(store, [messageId]);
    await enqueueDownload(store, messageId, session.id);

    await processOneJob(ctx);

    expect(store.jobs).toHaveLength(1);
    expect(store.jobs[0]?.status).toBe("pending");
    expect(store.sessions.get(`${store.line.id}:${PHONE}`)?.payload.pendingMediaMessageIds).toEqual([messageId]);
  });

  it.each([
    ["last attempt of a transient failure", undefined, 4],
    ["permanent rejection", PDF, 0],
  ])("on %s asks to resend and clears the pending photo", async (_label, bytes, attemptsUsed) => {
    const { store, evolution, ctx } = setup();
    if (bytes) evolution.media.set(CDN_URL, { bytes, mime: "image/jpeg" });
    const messageId = seedImage(store);
    const otherPending = crypto.randomUUID();
    const session = seedPhotoSession(store, [messageId, otherPending]);
    await enqueueDownload(store, messageId, session.id, { attemptsUsed });

    await processOneJob(ctx);

    expect(store.jobs[0]?.status).toBe("failed");
    const resend = store.jobs.filter((job) => job.payload.type === "send_outbound");
    expect(resend.map((job) => job.payload)).toEqual([
      { type: "send_outbound", lineId: store.line.id, phone: PHONE, text: RESEND_TEXT },
    ]);
    const updated = store.sessions.get(`${store.line.id}:${PHONE}`);
    expect(updated?.step).toBe("animal_photos");
    expect(updated?.payload.pendingMediaMessageIds).toEqual([otherPending]);
    expect(updated?.payload.pendingMediaKinds).not.toHaveProperty(messageId);
  });
});

// Enqueue contract - process_inbound sends areaId and never the media URL.
describe("process_inbound download_media enqueue", () => {
  it("enqueues download_media with the message area and no URL", async () => {
    const { store, ctx } = setup();
    const session = seedPhotoSession(store, []);
    const messageId = seedImage(store);

    await handleProcessInbound(
      { type: "process_inbound", messageId, lineId: store.line.id, orgId: store.line.orgId },
      ctx,
    );

    const download = store.jobs.find((job) => job.payload.type === "download_media");
    expect(download?.payload).toEqual({
      type: "download_media",
      messageId,
      orgId: store.line.orgId,
      areaId: store.line.areaId,
      kind: "animal",
      sessionId: session.id,
    });
  });
});
