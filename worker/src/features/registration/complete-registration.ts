import {
  completionMessages,
  formatRegistrationMessage,
  type SessionPayload,
  type StoredMedia,
} from "@epuyen/shared";
import type { OrgSettingsRow, SessionRow } from "../../infrastructure/store.js";
import type { JobContext } from "../../jobs/types.js";

// Settlement outcome - what the worker must do after a pending media message settles.
export type MediaSettlement = {
  payload: SessionPayload;
  next: "none" | "complete" | "photos_required";
};

// settleNext - after "Listo", completion waits until nothing is pending (D9).
function settleNext(payload: SessionPayload): MediaSettlement["next"] {
  if (!payload.finishRequested || (payload.pendingMediaMessageIds ?? []).length > 0) return "none";
  return (payload.storedPhotoCount ?? 0) >= 1 ? "complete" : "photos_required";
}

// withoutPending - drop one message from the pending set and its kind entry.
function withoutPending(payload: SessionPayload, messageId: string): SessionPayload {
  const pendingKinds = { ...(payload.pendingMediaKinds ?? {}) };
  delete pendingKinds[messageId];
  return {
    ...payload,
    pendingMediaMessageIds: (payload.pendingMediaMessageIds ?? []).filter((id) => id !== messageId),
    pendingMediaKinds: pendingKinds,
  };
}

// settleStoredMedia - pending → stored; animal photos count toward completion.
export function settleStoredMedia(payload: SessionPayload, media: StoredMedia): MediaSettlement {
  if (!(payload.pendingMediaMessageIds ?? []).includes(media.messageId)) {
    return { payload, next: "none" };
  }
  const next: SessionPayload = {
    ...withoutPending(payload, media.messageId),
    storedMedia: [...(payload.storedMedia ?? []), media],
    storedPhotoCount: (payload.storedPhotoCount ?? 0) + (media.kind === "animal" ? 1 : 0),
  };
  const action = settleNext(next);
  return {
    payload: action === "photos_required" ? { ...next, finishRequested: false } : next,
    next: action,
  };
}

// settleFailedMedia - pending entry removed; a finish request without stored photos is cancelled.
export function settleFailedMedia(payload: SessionPayload, messageId: string): MediaSettlement {
  if (!(payload.pendingMediaMessageIds ?? []).includes(messageId)) {
    return { payload, next: "none" };
  }
  const next = withoutPending(payload, messageId);
  const action = settleNext(next);
  if (action === "photos_required") {
    return { payload: { ...next, finishRequested: false }, next: "none" };
  }
  return { payload: next, next: action };
}

// enqueueSessionText - one send_outbound job for the session's phone.
export async function enqueueSessionText(ctx: JobContext, session: SessionRow, text: string): Promise<void> {
  await ctx.store.enqueueJob(session.orgId, {
    type: "send_outbound",
    lineId: session.lineId,
    phone: session.phoneNormalized,
    text,
  });
}

// enqueuePhotosRequired - finish was requested but no animal photo ended up stored.
export async function enqueuePhotosRequired(ctx: JobContext, session: SessionRow): Promise<void> {
  await enqueueSessionText(ctx, session, formatRegistrationMessage("animal.photos_required"));
}

// Finish params - locked session, payload to finalize and org settings (notice version).
export type FinishRegistrationParams = {
  session: SessionRow;
  payload: SessionPayload;
  settings: OrgSettingsRow;
};

// finishRegistration - atomic finalize with stored photos, then confirmation + privacy notice (D19)
export async function finishRegistration(ctx: JobContext, params: FinishRegistrationParams): Promise<void> {
  const { session, settings } = params;
  let payload: SessionPayload = { ...params.payload, finishRequested: false };

  await ctx.store.upsertSession({ ...session, step: "completing", payload });

  const citizen = await ctx.store.upsertCitizenFromPayload({
    orgId: session.orgId,
    phone: session.phoneNormalized,
    payload,
  });
  payload = { ...payload, citizenId: citizen.id };

  const finalized = await ctx.store.finalizeRegistrationCompletion({
    sessionId: session.id,
    citizenId: citizen.id,
    payload,
    photos: (payload.storedMedia ?? []).map((media) => ({
      kind: media.kind,
      storagePath: media.storagePath,
      messageId: media.messageId,
    })),
  });
  payload = {
    ...payload,
    completedAnimalId: finalized.animalId,
    completedMunicipalId: finalized.municipalId,
  };

  const messages = completionMessages({
    animalName: payload.animalName ?? "",
    citizenFullName: payload.fullName ?? citizen.fullName ?? "",
    municipalId: finalized.municipalId,
    privacyNoticeVersion: settings.privacyNoticeVersion,
  });
  for (const text of messages) await enqueueSessionText(ctx, session, text);

  await ctx.store.upsertSession({ ...session, step: "done", payload });
}
