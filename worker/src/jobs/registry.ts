import type { JobPayload } from "@epuyen/shared";
import { handleCompleteRegistration } from "./complete-registration.js";
import { handleDownloadMedia, handleDownloadMediaFinalFailure } from "./download-media.js";
import { handleProcessInbound } from "./process-inbound.js";
import { handleSendOutbound, handleSendOutboundFinalFailure } from "./send-outbound.js";
import type { JobContext, JobFinalFailureHandler, JobHandler, JobMeta } from "./types.js";

// Handlers registry - one handler per job_type

export const jobHandlers: Record<JobPayload["type"], JobHandler> = {
  process_inbound: handleProcessInbound,
  download_media: handleDownloadMedia,
  send_outbound: handleSendOutbound,
  complete_registration: handleCompleteRegistration,
};

// Final-failure registry - optional recovery / audit row per job_type
export const jobFinalFailureHandlers: Partial<Record<JobPayload["type"], JobFinalFailureHandler>> = {
  download_media: handleDownloadMediaFinalFailure,
  send_outbound: handleSendOutboundFinalFailure,
};

// dispatchJob - route payload to handler
export async function dispatchJob(payload: JobPayload, ctx: JobContext, meta: JobMeta): Promise<void> {
  const handler = jobHandlers[payload.type];
  if (!handler) {
    throw new Error(`UNKNOWN_JOB_TYPE:${payload.type}`);
  }
  await handler(payload, ctx, meta);
}

// dispatchFinalFailure - run the final-failure hook for the job type, if any
export async function dispatchFinalFailure(
  payload: JobPayload,
  ctx: JobContext,
  errorCode: string,
  meta: JobMeta,
): Promise<void> {
  await jobFinalFailureHandlers[payload.type]?.(payload, ctx, errorCode, meta);
}
