import {
  KNOWLEDGE_DOCS_BUCKET,
  canAttachToCitizen,
  isBundledLocalMediaPath,
  jobPayloadSchema,
  sendOutboundJobSchema,
  type KnowledgePolicyDocument,
} from "@epuyen/shared";
import { decideSend } from "../infrastructure/send-mode.js";
import { logWorkerEvent } from "../infrastructure/log.js";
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

function fileNameFromPath(storagePath: string): string {
  const slash = Math.max(storagePath.lastIndexOf("/"), storagePath.lastIndexOf("\\"));
  return storagePath.slice(slash + 1) || "documento";
}

function storagePathOwnedByOrg(storagePath: string, orgId: string): boolean {
  return storagePath.startsWith(`${orgId}/`) && !storagePath.includes("..");
}

// send_outbound - send-mode guard, then Evolution text or knowledge bytes.
export async function handleSendOutbound(rawPayload: unknown, ctx: JobContext): Promise<void> {
  const parsed = sendOutboundJobSchema.safeParse(rawPayload);
  if (!parsed.success) {
    const orphan = parsed.error.issues.some((issue) => issue.message === "ORPHAN_MEDIA_PATH");
    const loose = jobPayloadSchema.safeParse(
      rawPayload && typeof rawPayload === "object" ? { ...(rawPayload as object), mediaPath: undefined } : rawPayload,
    );
    if (orphan && loose.success && loose.data.type === "send_outbound") {
      const line = await ctx.store.getLineInstance(loose.data.lineId);
      if (line) {
        await ctx.store.persistOutbound({
          orgId: line.orgId,
          lineId: loose.data.lineId,
          phone: loose.data.phone,
          text: loose.data.text,
          deliveryStatus: "blocked",
          senderKind: loose.data.senderKind,
        });
        logWorkerEvent("orphan_media_blocked", { reason: "ORPHAN_MEDIA_PATH" });
        return;
      }
    }
    throw new Error(parsed.error.issues[0]?.message ?? "INVALID_JOB");
  }

  const payload = parsed.data;
  if (payload.type !== "send_outbound") {
    throw new Error("WRONG_JOB_TYPE");
  }

  const line = await ctx.store.getLineInstance(payload.lineId);
  if (!line) throw new Error("LINE_NOT_FOUND");

  const block = async () => {
    await ctx.store.persistOutbound({
      orgId: line.orgId,
      lineId: payload.lineId,
      phone: payload.phone,
      text: payload.text,
      deliveryStatus: "blocked",
      senderKind: payload.senderKind,
    });
  };

  if (payload.mediaPath && !payload.knowledgeDocumentId && !isBundledLocalMediaPath(payload.mediaPath)) {
    logWorkerEvent("orphan_media_blocked", { reason: "ORPHAN_MEDIA_PATH" });
    await block();
    return;
  }

  let resolvedStoragePath: string | null = null;
  if (payload.knowledgeDocumentId) {
    if (!ctx.store.getKnowledgeDocument) {
      logWorkerEvent("knowledge_attach_blocked", { reason: "KNOWLEDGE_STORE_UNAVAILABLE" });
      await block();
      return;
    }
    const doc = await ctx.store.getKnowledgeDocument(payload.knowledgeDocumentId);
    if (
      !doc ||
      doc.orgId !== line.orgId ||
      !canAttachToCitizen(policyFromDocument(doc)) ||
      !doc.storagePath ||
      !storagePathOwnedByOrg(doc.storagePath, doc.orgId)
    ) {
      logWorkerEvent("knowledge_attach_blocked", { reason: "CITIZEN_ATTACH_BLOCKED" });
      await block();
      return;
    }
    resolvedStoragePath = doc.storagePath;
  }

  const settings = await ctx.store.getOrgSettings(line.orgId);
  const mode = settings.sendMode ?? ctx.defaultSendMode;
  const allowlist = settings.allowlistPhones.length ? settings.allowlistPhones : ctx.defaultAllowlist;
  const decision = decideSend({ mode, phone: payload.phone, allowlist });
  const displayPath = resolvedStoragePath ?? payload.mediaPath;

  if (!decision.allowed) {
    await ctx.store.persistOutbound({
      orgId: line.orgId,
      lineId: payload.lineId,
      phone: payload.phone,
      text: displayPath ? `[media:${displayPath}] ${payload.text}` : payload.text,
      deliveryStatus: decision.reason === "dry_run" ? "simulated" : "blocked",
      senderKind: payload.senderKind,
    });
    return;
  }

  let externalId: string;
  if (resolvedStoragePath) {
    let file: { bytes: Uint8Array; mime: string };
    try {
      file = await ctx.store.readStorage(resolvedStoragePath, { bucket: KNOWLEDGE_DOCS_BUCKET });
    } catch (error) {
      logWorkerEvent("knowledge_storage_read_failed", {
        reason: error instanceof Error ? error.message : "STORAGE_READ_FAILED",
      });
      await block();
      return;
    }
    const sent = await ctx.evolution.sendImage({
      instance: line.instance,
      phone: payload.phone,
      mediaBytes: file.bytes,
      mime: file.mime,
      fileName: fileNameFromPath(resolvedStoragePath),
      caption: payload.text,
    });
    externalId = sent.externalId;
  } else if (payload.mediaPath) {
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
    text: displayPath ? `[media:${displayPath}] ${payload.text}` : payload.text,
    deliveryStatus: "sent",
    externalId,
    senderKind: payload.senderKind,
  });
}
