import { canAttachToCitizen, jobPayloadSchema, type KnowledgePolicyDocument } from "@epuyen/shared";
import { decideSend } from "../infrastructure/send-mode.js";
import type { KnowledgeDocumentRow } from "../infrastructure/store.js";
import type { JobContext } from "./types.js";

// Policy row - defaults keep legacy documents public but not attachable.
function policyFromDocument(doc: KnowledgeDocumentRow): KnowledgePolicyDocument {
  return {
    visibility: doc.visibility ?? "public_guidance",
    citizenUse: doc.citizenUse ?? "cite_title",
    internalUse: doc.internalUse ?? "cite",
    areaId: doc.areaId ?? null,
    shareWithAreaIds: doc.shareWithAreaIds ?? [],
    isActive: doc.isActive,
    validUntil: doc.validUntil ?? null,
  };
}

// send_outbound - send-mode guard then Evolution text/buttons/image

export async function handleSendOutbound(
  rawPayload: unknown,
  ctx: JobContext,
): Promise<void> {
  const payload = jobPayloadSchema.parse(rawPayload);
  if (payload.type !== "send_outbound") {
    throw new Error("WRONG_JOB_TYPE");
  }

  const line = await ctx.store.getLineInstance(payload.lineId);
  if (!line) throw new Error("LINE_NOT_FOUND");

  if (payload.knowledgeDocumentId && ctx.store.getKnowledgeDocument) {
    const doc = await ctx.store.getKnowledgeDocument(payload.knowledgeDocumentId);
    if (!doc || !canAttachToCitizen(policyFromDocument(doc))) {
      await ctx.store.persistOutbound({
        orgId: line.orgId,
        lineId: payload.lineId,
        phone: payload.phone,
        text: payload.text,
        deliveryStatus: "blocked",
        senderKind: payload.senderKind,
      });
      return;
    }
  }

  const settings = await ctx.store.getOrgSettings(line.orgId);
  const mode = settings.sendMode ?? ctx.defaultSendMode;
  const allowlist = settings.allowlistPhones.length
    ? settings.allowlistPhones
    : ctx.defaultAllowlist;

  const decision = decideSend({
    mode,
    phone: payload.phone,
    allowlist,
  });

  if (!decision.allowed) {
    await ctx.store.persistOutbound({
      orgId: line.orgId,
      lineId: payload.lineId,
      phone: payload.phone,
      text: payload.mediaPath
        ? `[media:${payload.mediaPath}] ${payload.text}`
        : payload.text,
      deliveryStatus: decision.reason === "dry_run" ? "simulated" : "blocked",
      senderKind: payload.senderKind,
    });
    return;
  }

  let externalId: string;
  if (payload.mediaPath) {
    const sent = await ctx.evolution.sendImage({
      instance: line.instance,
      phone: payload.phone,
      mediaPath: payload.mediaPath,
      caption: payload.text,
    });
    externalId = sent.externalId;
  } else {
    const sent = await ctx.evolution.sendText({
      instance: line.instance,
      phone: payload.phone,
      text: payload.text,
      buttons: payload.buttons,
    });
    externalId = sent.externalId;
  }

  await ctx.store.persistOutbound({
    orgId: line.orgId,
    lineId: payload.lineId,
    phone: payload.phone,
    text: payload.mediaPath
      ? `[media:${payload.mediaPath}] ${payload.text}`
      : payload.text,
    deliveryStatus: "sent",
    externalId,
    senderKind: payload.senderKind,
  });
}
