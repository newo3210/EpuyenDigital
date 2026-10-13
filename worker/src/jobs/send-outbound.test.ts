import { afterEach, describe, expect, it } from "vitest";
import { EvolutionError } from "../infrastructure/evolution/errors.js";
import { MemoryEvolutionClient } from "../test/memory-evolution-client.js";
import { MemoryWorkerStore } from "../test/memory-store.js";
import { processOneJob } from "./consumer.js";
import type { JobContext } from "./types.js";

// Fixtures - one Inspectoría line, a citizen phone outside the allowlist and the env keys D10 forbids.
const PHONE = "5490000000000";
const FORBIDDEN_ENV = ["SEND_MODE", "ALLOWLIST_PHONES"] as const;

// makeCtx - job context with DB-backed send settings only (no env defaults).
function makeCtx(store: MemoryWorkerStore, evolution: MemoryEvolutionClient): JobContext {
  return { store, evolution, petRegistryEnabled: true };
}

// enqueueSend - one send_outbound job; returns its id (used for `job:<id>` external ids).
async function enqueueSend(store: MemoryWorkerStore, text = "hola"): Promise<string> {
  await store.enqueueJob(store.line.orgId, {
    type: "send_outbound",
    lineId: store.line.id,
    phone: PHONE,
    text,
  });
  return store.jobs[store.jobs.length - 1]!.id;
}

afterEach(() => {
  for (const key of FORBIDDEN_ENV) delete process.env[key];
});

// Send mode source - org_settings is the only authority (D10).
describe("send_outbound send mode (D10)", () => {
  it("ignores env SEND_MODE / ALLOWLIST_PHONES and context defaults", async () => {
    process.env.SEND_MODE = "production";
    process.env.ALLOWLIST_PHONES = PHONE;
    const store = new MemoryWorkerStore();
    store.settings.sendMode = "allowlist";
    store.settings.allowlistPhones = [];
    const evolution = new MemoryEvolutionClient();
    const ctx = {
      ...makeCtx(store, evolution),
      defaultSendMode: "production",
      defaultAllowlist: [PHONE],
    } as JobContext;
    await enqueueSend(store);

    await processOneJob(ctx);

    expect(evolution.sent).toHaveLength(0);
    expect(store.outbounds.map((o) => o.deliveryStatus)).toEqual(["blocked"]);
  });

  it("production sends to any phone and records the Evolution id as sent", async () => {
    const store = new MemoryWorkerStore();
    store.settings.sendMode = "production";
    store.settings.allowlistPhones = [];
    const evolution = new MemoryEvolutionClient();
    await enqueueSend(store);

    await processOneJob(makeCtx(store, evolution));

    expect(evolution.sent).toEqual([{ phone: PHONE, text: "hola" }]);
    expect(store.outbounds).toEqual([
      expect.objectContaining({ deliveryStatus: "sent", externalId: "mem-1", errorCode: null }),
    ]);
    expect(store.jobs[0]?.status).toBe("done");
  });

  it("dry_run is simulated and a non-allowlisted phone is blocked, keyed by job id", async () => {
    const store = new MemoryWorkerStore();
    const evolution = new MemoryEvolutionClient();
    const ctx = makeCtx(store, evolution);
    store.settings.sendMode = "dry_run";
    const simulatedJob = await enqueueSend(store, "uno");
    await processOneJob(ctx);
    store.settings.sendMode = "allowlist";
    const blockedJob = await enqueueSend(store, "dos");
    await processOneJob(ctx);

    expect(evolution.sent).toHaveLength(0);
    expect(store.outbounds).toEqual([
      expect.objectContaining({ deliveryStatus: "simulated", externalId: `job:${simulatedJob}` }),
      expect.objectContaining({ deliveryStatus: "blocked", externalId: `job:${blockedJob}` }),
    ]);
  });

  it("re-running a non-sent job never duplicates its outbound row", async () => {
    const store = new MemoryWorkerStore();
    const ctx = makeCtx(store, new MemoryEvolutionClient());
    await enqueueSend(store);
    await processOneJob(ctx);
    store.jobs[0]!.status = "pending";
    await processOneJob(ctx);

    expect(store.outbounds).toHaveLength(1);
  });
});

// Retry policy - exponential backoff, final failure recorded once (D10).
describe("send_outbound retries (D10)", () => {
  it("backs off 2^attempts seconds while attempts remain, without outbound rows", async () => {
    const store = new MemoryWorkerStore();
    store.settings.sendMode = "production";
    const evolution = new MemoryEvolutionClient();
    evolution.sendError = new EvolutionError("EVOLUTION_HTTP_500", 500);
    const ctx = makeCtx(store, evolution);
    await enqueueSend(store);

    for (let i = 0; i < 4; i++) await processOneJob(ctx);

    const job = store.jobs[0]!;
    expect(job.status).toBe("pending");
    expect(job.retryDelaysMs).toEqual([2_000, 4_000, 8_000, 16_000]);
    expect(store.outbounds).toHaveLength(0);
  });

  it("last attempt fails the job via fail_job_final and records one failed row with error_code", async () => {
    const store = new MemoryWorkerStore();
    store.settings.sendMode = "production";
    const evolution = new MemoryEvolutionClient();
    evolution.sendError = new EvolutionError("EVOLUTION_HTTP_500", 500);
    const ctx = makeCtx(store, evolution);
    const jobId = await enqueueSend(store);

    for (let i = 0; i < 7; i++) await processOneJob(ctx);

    const job = store.jobs[0]!;
    expect(job.attempts).toBe(5);
    expect(job.status).toBe("failed");
    expect(job.error).toBe("EVOLUTION_HTTP_500");
    expect(store.finalFailedJobIds).toEqual([jobId]);
    expect(store.outbounds).toEqual([
      expect.objectContaining({
        phone: PHONE,
        deliveryStatus: "failed",
        errorCode: "EVOLUTION_HTTP_500",
        externalId: `job:${jobId}`,
      }),
    ]);
  });
});
