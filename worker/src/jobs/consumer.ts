import { redactText } from "@epuyen/shared";
import { PermanentJobError } from "./errors.js";
import { dispatchFinalFailure, dispatchJob } from "./registry.js";
import type { JobContext, JobMeta } from "./types.js";

// Retry policy - exponential backoff `2^attempts` seconds between attempts (D10).
export function retryDelayMs(attempts: number): number {
  return 2 ** attempts * 1_000;
}

// Job consumer - claim with store (FOR UPDATE SKIP LOCKED in SQL impl) and dispatch
export async function processOneJob(ctx: JobContext): Promise<boolean> {
  const job = await ctx.store.claimNextJob();
  if (!job) return false;
  const meta: JobMeta = { jobId: job.id };

  try {
    await dispatchJob(job.payload, ctx, meta);
    await ctx.store.markJobDone(job.id);
  } catch (err) {
    const message = redactText(err instanceof Error ? err.message : String(err));
    const retry = !(err instanceof PermanentJobError) && job.attempts < job.maxAttempts;
    if (retry) {
      await ctx.store.retryJob(job.id, message, retryDelayMs(job.attempts));
    } else {
      await ctx.store.failJobFinal(job.id, message);
      await runFinalFailureHook(job.payload, ctx, message, meta);
    }
  }
  return true;
}

// runFinalFailureHook - recovery side effects must not break the loop; failures are logged by code only
async function runFinalFailureHook(
  payload: Parameters<typeof dispatchFinalFailure>[0],
  ctx: JobContext,
  errorCode: string,
  meta: JobMeta,
): Promise<void> {
  try {
    await dispatchFinalFailure(payload, ctx, errorCode, meta);
  } catch (hookError) {
    const code = redactText(hookError instanceof Error ? hookError.message : String(hookError));
    console.error(
      JSON.stringify({ msg: "final_failure_hook_failed", jobId: meta.jobId, jobType: payload.type, code }),
    );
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
