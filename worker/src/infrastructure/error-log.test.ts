import { describe, expect, it } from "vitest";
import { buildWorkerErrorLogRow } from "./error-log.js";

// Fixtures - a final failure whose message leaks a citizen phone and an email.
const JOB_ID = "11111111-2222-4333-8444-555555555555";
const ORG_ID = "00000000-0000-4000-8000-000000000001";

describe("buildWorkerErrorLogRow", () => {
  it("builds a worker error row traced by job id with phone and email redacted", () => {
    const row = buildWorkerErrorLogRow({
      orgId: ORG_ID,
      jobId: JOB_ID,
      jobType: "send_outbound",
      message: "send failed for +54 9 294 421-6586 (vecino@example.com)",
    });

    expect(row).toMatchObject({
      org_id: ORG_ID,
      source: "worker",
      level: "error",
      origin: "server",
      trace_id: JOB_ID,
      details: { jobType: "send_outbound" },
    });
    expect(row.message).not.toMatch(/294|6586|vecino@example\.com/);
    expect(row.message).toContain("send failed for");
  });

  it("keeps the org null for jobs without org", () => {
    const row = buildWorkerErrorLogRow({
      orgId: null,
      jobId: JOB_ID,
      jobType: "process_inbound",
      message: "MESSAGE_NOT_FOUND",
    });

    expect(row.org_id).toBeNull();
    expect(row.message).toBe("MESSAGE_NOT_FOUND");
  });
});
