import { redactText } from "@epuyen/shared";

// Error log limits - stored message length (redaction already bounds the scanned input).
const MESSAGE_MAX = 2_000;

// Worker error entry - final job failure to report on the support screen.
export type WorkerErrorLogEntry = {
  orgId: string | null;
  jobId: string;
  jobType: string;
  message: string;
};

// Error log row - `error_logs` insert shape (source worker, trace id = job id).
export type WorkerErrorLogRow = {
  org_id: string | null;
  source: "worker";
  level: "error";
  origin: "server";
  message: string;
  details: Record<string, unknown>;
  trace_id: string;
};

// buildWorkerErrorLogRow - redacted error_logs row for a final job failure (foundation redaction contract).
export function buildWorkerErrorLogRow(entry: WorkerErrorLogEntry): WorkerErrorLogRow {
  return {
    org_id: entry.orgId,
    source: "worker",
    level: "error",
    origin: "server",
    message: redactText(entry.message).slice(0, MESSAGE_MAX),
    details: { jobType: entry.jobType },
    trace_id: entry.jobId,
  };
}
