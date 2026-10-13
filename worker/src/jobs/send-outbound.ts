import { jobPayloadSchema, type JobPayload } from "@epuyen/shared";
import { decideSend } from "../infrastructure/send-mode.js";
import { PermanentJobError } from "./errors.js";
import type { JobContext, JobMeta } from "./types.js";

// Outbound limits - `messages.error_code` check constraint length.
const ERROR_CODE_MAX = 64;

type SendOutboundJob = Extract<JobPayload, { type: "send_outbound" }>;

// send_outbound - org_settings send-mode guard (no env) then Evolution text/image (D10)
export async function handleSendOutbound(
  rawPayload: unknown,
  ctx: JobContext,
  meta: JobMeta,
): Promise<void> {
  const payload = jobPayloadSchema.parse(rawPayload);
  if (payload.type !== "send_outbound") {
    throw new Error("WRONG_JOB_TYPE");
  }

  const line = await ctx.store.getLineInstance(payload.lineId);
  if (!line) throw new PermanentJobError("LINE_NOT_FOUND");

  const settings = await ctx.store.getOrgSettings(line.orgId);
  const decision = decideSend({
    mode: settings.sendMode,
    phone: payload.phone,
    allowlist: settings.allowlistPhones,
  });

  if (!decision.allowed) {
    await ctx.store.persistOutbound({
      orgId: line.orgId,
      lineId: payload.lineId,
      phone: payload.phone,
      text: outboundText(payload),
      deliveryStatus: decision.reason === "dry_run" ? "simulated" : "blocked",
      externalId: jobExternalId(meta),
    });
    return;
  }

  const sent = payload.mediaPath
    ? await ctx.evolution.sendImage({
        instance: line.instance,
        phone: payload.phone,
        mediaPath: payload.mediaPath,
        caption: payload.text,
      })
    : await ctx.evolution.sendText({
        instance: line.instance,
        phone: payload.phone,
        text: payload.text,
      });

  await ctx.store.persistOutbound({
    orgId: line.orgId,
    lineId: payload.lineId,
    phone: payload.phone,
    text: outboundText(payload),
    deliveryStatus: "sent",
    externalId: sent.externalId,
  });
}

// send_outbound final failure - one `failed` audit row with the redacted error code
export async function handleSendOutboundFinalFailure(
  payload: JobPayload,
  ctx: JobContext,
  errorCode: string,
  meta: JobMeta,
): Promise<void> {
  if (payload.type !== "send_outbound") return;
  const line = await ctx.store.getLineInstance(payload.lineId);
  if (!line) return;

  await ctx.store.persistOutbound({
    orgId: line.orgId,
    lineId: payload.lineId,
    phone: payload.phone,
    text: outboundText(payload),
    deliveryStatus: "failed",
    externalId: jobExternalId(meta),
    errorCode: errorCode.slice(0, ERROR_CODE_MAX),
  });
}

// outboundText - stored body; image sends keep a media marker for the panel thread
function outboundText(payload: SendOutboundJob): string {
  return payload.mediaPath ? `[media:${payload.mediaPath}] ${payload.text}` : payload.text;
}

// jobExternalId - idempotency key for rows without an Evolution id
function jobExternalId(meta: JobMeta): string {
  return `job:${meta.jobId}`;
}
