import { describe, expect, it } from "vitest";
import { MemoryEvolutionClient } from "../test/memory-evolution-client.js";
import { MemoryWorkerStore } from "../test/memory-store.js";
import { processOneJob } from "./consumer.js";
import type { JobContext } from "./types.js";

// Fixtures - citizen phone that must never reach error_logs.
const PHONE = "5492944216586";

// enqueueLastAttempt - send_outbound job one attempt away from its limit.
async function enqueueLastAttempt(store: MemoryWorkerStore): Promise<string> {
  await store.enqueueJob(store.line.orgId, {
    type: "send_outbound",
    lineId: store.line.id,
    phone: PHONE,
    text: "hola",
  });
  const job = store.jobs[store.jobs.length - 1]!;
  job.attempts = job.maxAttempts - 1;
  return job.id;
}

describe("final job failure → error_logs (worker health)", () => {
  it("writes one redacted error_logs row with source worker and trace id = job id", async () => {
    const store = new MemoryWorkerStore();
    store.settings.sendMode = "production";
    const evolution = new MemoryEvolutionClient();
    evolution.sendError = new Error(`upstream rejected ${PHONE}`);
    const ctx: JobContext = { store, evolution, petRegistryEnabled: true };
    const jobId = await enqueueLastAttempt(store);

    await processOneJob(ctx);

    expect(store.errorLogs).toHaveLength(1);
    const row = store.errorLogs[0]!;
    expect(row).toMatchObject({
      org_id: store.line.orgId,
      source: "worker",
      trace_id: jobId,
      details: { jobType: "send_outbound" },
    });
    expect(row.message).not.toContain(PHONE);
    expect(JSON.stringify(row)).not.toContain(PHONE);
  });

  it("writes nothing while retries remain", async () => {
    const store = new MemoryWorkerStore();
    store.settings.sendMode = "production";
    const evolution = new MemoryEvolutionClient();
    evolution.sendError = new Error("EVOLUTION_HTTP_500");
    const ctx: JobContext = { store, evolution, petRegistryEnabled: true };
    await store.enqueueJob(store.line.orgId, {
      type: "send_outbound",
      lineId: store.line.id,
      phone: PHONE,
      text: "hola",
    });

    await processOneJob(ctx);

    expect(store.jobs[0]?.status).toBe("pending");
    expect(store.errorLogs ?? []).toHaveLength(0);
  });
});
