import {
  MAX_MEDIA_BYTES,
  formatRegistrationMessage,
  imageExtension,
  jobPayloadSchema,
  sniffImageMime,
  type JobPayload,
} from "@epuyen/shared";
import { PermanentJobError } from "./errors.js";
import type { JobContext } from "./types.js";

// download_media - Evolution decrypt (key + content) → sniffed image → private storage → photo link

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

  const animalId = payload.sessionId
    ? await ctx.store.getPendingAnimalIdForSession(payload.sessionId)
    : null;

  if (animalId) {
    await ctx.store.linkAnimalPhoto({
      orgId: payload.orgId,
      animalId,
      kind: payload.kind,
      storagePath: stored,
      messageId: payload.messageId,
    });
  }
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

  await ctx.store.runWithSessionLock(message.lineId, message.phoneNormalized, async () => {
    const session = await ctx.store.lockSession(message.lineId, message.phoneNormalized);
    if (!session || (payload.sessionId && session.id !== payload.sessionId)) return;
    const pendingIds = session.payload.pendingMediaMessageIds ?? [];
    if (!pendingIds.includes(payload.messageId)) return;
    const pendingKinds = { ...(session.payload.pendingMediaKinds ?? {}) };
    delete pendingKinds[payload.messageId];
    await ctx.store.upsertSession({
      ...session,
      payload: {
        ...session.payload,
        pendingMediaMessageIds: pendingIds.filter((id) => id !== payload.messageId),
        pendingMediaKinds: pendingKinds,
      },
    });
  });

  await ctx.store.enqueueJob(payload.orgId, {
    type: "send_outbound",
    lineId: message.lineId,
    phone: message.phoneNormalized,
    text: formatRegistrationMessage("animal.photo_failed"),
  });
}
