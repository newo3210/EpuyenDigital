import { jobPayloadSchema } from "@epuyen/shared";
import { finishRegistration } from "../features/registration/complete-registration.js";
import { PermanentJobError } from "./errors.js";
import type { JobContext } from "./types.js";

// complete_registration - finish a session after its last pending photo was stored (D9)

export async function handleCompleteRegistration(
  rawPayload: unknown,
  ctx: JobContext,
): Promise<void> {
  const payload = jobPayloadSchema.parse(rawPayload);
  if (payload.type !== "complete_registration") {
    throw new Error("WRONG_JOB_TYPE");
  }

  const located = await ctx.store.getSessionById(payload.sessionId);
  if (!located) throw new PermanentJobError("SESSION_NOT_FOUND");

  await ctx.store.runWithSessionLock(located.lineId, located.phoneNormalized, async () => {
    const session = await ctx.store.lockSession(located.lineId, located.phoneNormalized);
    if (!session || session.id !== payload.sessionId) return;
    if (session.payload.completedAnimalId) return;
    const pending = session.payload.pendingMediaMessageIds ?? [];
    if (pending.length > 0 || (session.payload.storedPhotoCount ?? 0) < 1) return;

    const settings = await ctx.store.getOrgSettings(session.orgId);
    await finishRegistration(ctx, { session, payload: session.payload, settings });
  });
}
