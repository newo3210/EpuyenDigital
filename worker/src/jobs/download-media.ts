import {
  MAX_MEDIA_BYTES,
  formatRegistrationMessage,
  imageExtension,
  jobPayloadSchema,
  sniffImageMime,
  type JobPayload,
} from "@epuyen/shared";
import {
  enqueuePhotosRequired,
  settleFailedMedia,
  settleStoredMedia,
  type MediaSettlement,
} from "../features/registration/complete-registration.js";
import type { MessageRow, SessionRow } from "../infrastructure/store.js";
import { PermanentJobError } from "./errors.js";
import type { JobContext } from "./types.js";

// download_media - Evolution decrypt (key + content) → sniffed image → private storage → session/photo link

type DownloadMediaJob = Extract<JobPayload, { type: "download_media" }>;

export async function handleDownloadMedia(
  rawPayload: unknown,
  ctx: JobContext,
): Promise<void> {
  const payload = jobPayloadSchema.parse(rawPayload);
  if (payload.type !== "download_media") {
    throw new Error("WRONG_JOB_TYPE");
  }

  const message = await ctx.store.getMessage(payload.messageId);
  if (!message) throw new PermanentJobError("MESSAGE_NOT_FOUND");
  if (!message.mediaRef) throw new PermanentJobError("MEDIA_REF_MISSING");

  const line = await ctx.store.getLineInstance(message.lineId);
  if (!line) throw new PermanentJobError("LINE_NOT_FOUND");

  const downloaded = await ctx.evolution.downloadMedia({
    instance: line.instance,
    media: message.mediaRef,
  });
  if (downloaded.bytes.byteLength > MAX_MEDIA_BYTES) {
    throw new PermanentJobError("MEDIA_TOO_LARGE");
  }
  const mime = sniffImageMime(downloaded.bytes);
  if (!mime) throw new PermanentJobError("UNSUPPORTED_MEDIA");

  const path = `${payload.orgId}/${payload.areaId}/${payload.messageId}.${imageExtension(mime)}`;
  const stored = await ctx.store.saveMedia({
    orgId: payload.orgId,
    path,
    bytes: downloaded.bytes,
    mime,
  });
  await ctx.store.updateMessageStorage(payload.messageId, stored);

  await withJobSession(ctx, payload, message, async (session) => {
    if (session.payload.completedAnimalId) {
      await ctx.store.linkAnimalPhoto({
        orgId: payload.orgId,
        animalId: session.payload.completedAnimalId,
        kind: payload.kind,
        storagePath: stored,
        messageId: payload.messageId,
      });
      return;
    }
    const settlement = settleStoredMedia(session.payload, {
      messageId: payload.messageId,
      kind: payload.kind,
      storagePath: stored,
    });
    await applySettlement(ctx, payload, session, settlement);
  });
}

// download_media final failure - drop the photo from the session's pending set and ask to resend
export async function handleDownloadMediaFinalFailure(
  rawPayload: JobPayload,
  ctx: JobContext,
): Promise<void> {
  if (rawPayload.type !== "download_media") return;
  const payload = rawPayload;

  const message = await ctx.store.getMessage(payload.messageId);
  if (!message) return;

  await withJobSession(ctx, payload, message, async (session) => {
    if (session.payload.completedAnimalId) return;
    await applySettlement(ctx, payload, session, settleFailedMedia(session.payload, payload.messageId));
  });

  await ctx.store.enqueueJob(payload.orgId, {
    type: "send_outbound",
    lineId: message.lineId,
    phone: message.phoneNormalized,
    text: formatRegistrationMessage("animal.photo_failed"),
  });
}

// withJobSession - run under the session lease only when the job's session is still current
async function withJobSession(
  ctx: JobContext,
  payload: DownloadMediaJob,
  message: MessageRow,
  fn: (session: SessionRow) => Promise<void>,
): Promise<void> {
  await ctx.store.runWithSessionLock(message.lineId, message.phoneNormalized, async () => {
    const session = await ctx.store.lockSession(message.lineId, message.phoneNormalized);
    if (!session || (payload.sessionId && session.id !== payload.sessionId)) return;
    await fn(session);
  });
}

// applySettlement - persist the new payload, then queue completion or the photo request
async function applySettlement(
  ctx: JobContext,
  payload: DownloadMediaJob,
  session: SessionRow,
  settlement: MediaSettlement,
): Promise<void> {
  if (settlement.payload === session.payload) return;
  await ctx.store.upsertSession({ ...session, payload: settlement.payload });
  if (settlement.next === "complete") {
    await ctx.store.enqueueJob(payload.orgId, {
      type: "complete_registration",
      sessionId: session.id,
      orgId: payload.orgId,
      areaId: payload.areaId,
    });
  } else if (settlement.next === "photos_required") {
    await enqueuePhotosRequired(ctx, session);
  }
}
