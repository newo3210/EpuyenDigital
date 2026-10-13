import { describe, expect, it } from "vitest";
import { JPEG_BYTES } from "../test/image-bytes.js";
import { MemoryEvolutionClient } from "../test/memory-evolution-client.js";
import { MemoryWorkerStore } from "../test/memory-store.js";
import { processOneJob } from "./consumer.js";
import { jobHandlers } from "./registry.js";
import type { JobContext } from "./types.js";

function makeCtx(
  store: MemoryWorkerStore,
  evolution = new MemoryEvolutionClient(),
): JobContext {
  return {
    store,
    evolution,
    petRegistryEnabled: true,
    defaultSendMode: "dry_run",
    defaultAllowlist: ["5492944216586"],
  };
}

async function drain(ctx: JobContext, max = 20) {
  for (let i = 0; i < max; i++) {
    const did = await processOneJob(ctx);
    if (!did) break;
  }
}

describe("job handlers", () => {
  it("process_inbound greets new session and send_outbound dry_run simulates", async () => {
    const store = new MemoryWorkerStore();
    const evolution = new MemoryEvolutionClient();
    const ctx = makeCtx(store, evolution);
    const messageId = crypto.randomUUID();
    store.seedMessage({
      id: messageId,
      orgId: store.line.orgId,
      lineId: store.line.id,
      phoneNormalized: "5491111111111",
      kind: "text",
      body: "hola",
      mediaUrl: null,
      mediaMime: null,
      latitude: null,
      longitude: null,
      storagePath: null,
    });
    await store.enqueueJob(store.line.orgId, {
      type: "process_inbound",
      messageId,
      lineId: store.line.id,
      orgId: store.line.orgId,
    });

    await drain(ctx);

    expect(store.sessions.size).toBe(1);
    expect(store.outbounds.length).toBeGreaterThan(0);
    expect(store.outbounds[0]?.deliveryStatus).toBe("simulated");
    expect(evolution.sent.length).toBe(0);
  });

  it("send_outbound allowlist blocks unknown phone", async () => {
    const store = new MemoryWorkerStore();
    store.settings.sendMode = "allowlist";
    const evolution = new MemoryEvolutionClient();
    const ctx = makeCtx(store, evolution);
    await store.enqueueJob(store.line.orgId, {
      type: "send_outbound",
      lineId: store.line.id,
      phone: "5490000000000",
      text: "hola",
    });
    await drain(ctx);
    expect(store.outbounds[0]?.deliveryStatus).toBe("blocked");
    expect(evolution.sent.length).toBe(0);
  });

  it("send_outbound dry_run simulates image mediaPath", async () => {
    const store = new MemoryWorkerStore();
    const evolution = new MemoryEvolutionClient();
    const ctx = makeCtx(store, evolution);
    await store.enqueueJob(store.line.orgId, {
      type: "send_outbound",
      lineId: store.line.id,
      phone: "5491111111111",
      text: "ayuda ubicación",
      mediaPath: "/tmp/location-help.png",
    });
    await drain(ctx);
    expect(store.outbounds[0]?.deliveryStatus).toBe("simulated");
    expect(store.outbounds[0]?.text).toContain("[media:");
    expect(evolution.sent.length).toBe(0);
  });

  it("download_media stores private object", async () => {
    const store = new MemoryWorkerStore();
    const evolution = new MemoryEvolutionClient();
    evolution.media.set("https://cdn.example/img.jpg", {
      bytes: JPEG_BYTES,
      mime: "image/jpeg",
    });
    const ctx = makeCtx(store, evolution);
    const messageId = crypto.randomUUID();
    store.seedMessage({
      id: messageId,
      orgId: store.line.orgId,
      lineId: store.line.id,
      phoneNormalized: "5491111111111",
      kind: "image",
      body: null,
      mediaUrl: "https://cdn.example/img.jpg",
      mediaMime: "image/jpeg",
      latitude: null,
      longitude: null,
      storagePath: null,
    });
    await store.enqueueJob(store.line.orgId, {
      type: "download_media",
      messageId,
      orgId: store.line.orgId,
      areaId: store.line.areaId,
      kind: "animal",
    });
    await drain(ctx);
    const msg = await store.getMessage(messageId);
    expect(msg?.storagePath).toBeTruthy();
    expect(store.storage.size).toBe(1);
  });

  it("download_media failure marks job failed path", async () => {
    const store = new MemoryWorkerStore();
    const evolution = new MemoryEvolutionClient();
    const ctx = makeCtx(store, evolution);
    const messageId = crypto.randomUUID();
    store.seedMessage({
      id: messageId,
      orgId: store.line.orgId,
      lineId: store.line.id,
      phoneNormalized: "5491111111111",
      kind: "image",
      body: null,
      mediaUrl: "https://cdn.example/missing.jpg",
      mediaMime: "image/jpeg",
      latitude: null,
      longitude: null,
      storagePath: null,
    });
    await store.enqueueJob(store.line.orgId, {
      type: "download_media",
      messageId,
      orgId: store.line.orgId,
      areaId: store.line.areaId,
      kind: "animal",
    });
    await processOneJob(ctx);
    expect(store.jobs[0]?.status).toBe("pending");
  });

  it("registers only inbound, media, outbound and completion job handlers (D17, D9)", () => {
    expect(Object.keys(jobHandlers).sort()).toEqual([
      "complete_registration",
      "download_media",
      "process_inbound",
      "send_outbound",
    ]);
  });
});
