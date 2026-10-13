import type { JobPayload } from "@epuyen/shared";
import { handleCompleteRegistration } from "./complete-registration.js";
import { handleDownloadMedia, handleDownloadMediaFinalFailure } from "./download-media.js";
import { handleProcessInbound } from "./process-inbound.js";
import { handleSendOutbound } from "./send-outbound.js";
import type { JobContext, JobFinalFailureHandler, JobHandler } from "./types.js";

// Handlers registry - one handler per job_type

export const jobHandlers: Record<JobPayload["type"], JobHandler> = {
  process_inbound: handleProcessInbound,
  download_media: handleDownloadMedia,
  send_outbound: handleSendOutbound,
  complete_registration: handleCompleteRegistration,
};

// Final-failure registry - optional citizen-facing recovery per job_type
export const jobFinalFailureHandlers: Partial<Record<JobPayload["type"], JobFinalFailureHandler>> = {
  download_media: handleDownloadMediaFinalFailure,
};

// dispatchJob - route payload to handler
export async function dispatchJob(payload: JobPayload, ctx: JobContext): Promise<void> {
  const handler = jobHandlers[payload.type];
  if (!handler) {
    throw new Error(`UNKNOWN_JOB_TYPE:${payload.type}`);
  }
  await handler(payload, ctx);
}

// dispatchFinalFailure - run the final-failure hook for the job type, if any
export async function dispatchFinalFailure(
  payload: JobPayload,
  ctx: JobContext,
  errorCode: string,
): Promise<void> {
  await jobFinalFailureHandlers[payload.type]?.(payload, ctx, errorCode);
}
