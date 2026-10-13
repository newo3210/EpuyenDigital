import { redactText } from "@epuyen/shared";
import { PermanentJobError } from "./errors.js";
import { dispatchFinalFailure, dispatchJob } from "./registry.js";
import type { JobContext } from "./types.js";

// Job consumer - claim with store (FOR UPDATE SKIP LOCKED in SQL impl) and dispatch

export async function processOneJob(ctx: JobContext): Promise<boolean> {
  const job = await ctx.store.claimNextJob();
  if (!job) return false;

  try {
    await dispatchJob(job.payload, ctx);
    await ctx.store.markJobDone(job.id);
  } catch (err) {
    const message = redactText(err instanceof Error ? err.message : String(err));
    const retry = !(err instanceof PermanentJobError) && job.attempts < job.maxAttempts;
    await ctx.store.markJobFailed(job.id, message, retry);
    if (!retry) await runFinalFailureHook(job.id, job.payload, ctx, message);
  }
  return true;
}

// runFinalFailureHook - recovery side effects must not break the loop; failures are logged by code only
async function runFinalFailureHook(
  jobId: string,
  payload: Parameters<typeof dispatchFinalFailure>[0],
  ctx: JobContext,
  errorCode: string,
): Promise<void> {
  try {
    await dispatchFinalFailure(payload, ctx, errorCode);
  } catch (hookError) {
    const code = redactText(hookError instanceof Error ? hookError.message : String(hookError));
    console.error(JSON.stringify({ msg: "final_failure_hook_failed", jobId, jobType: payload.type, code }));
  }
}

// runWorkerLoop - poll until stopped
export async function runWorkerLoop(
  ctx: JobContext,
  options: { pollMs: number; signal?: AbortSignal },
): Promise<void> {
  while (!options.signal?.aborted) {
    const did = await processOneJob(ctx);
    if (!did) {
      await new Promise((r) => setTimeout(r, options.pollMs));
    }
  }
}
