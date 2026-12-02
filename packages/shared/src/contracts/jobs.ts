import { z } from "zod";

// Job payloads - worker job type contracts

export const processInboundJobSchema = z.object({
  type: z.literal("process_inbound"),
  messageId: z.string().uuid(),
  lineId: z.string().uuid(),
  orgId: z.string().uuid(),
});

export const downloadMediaJobSchema = z.object({
  type: z.literal("download_media"),
  messageId: z.string().uuid(),
  orgId: z.string().uuid(),
  mediaUrl: z.string().url(),
  kind: z.enum(["animal", "health_card"]).default("animal"),
  sessionId: z.string().uuid().optional(),
});

// Local asset path - bundled files such as the location-help image. Storage keys are not local paths.
export function isBundledLocalMediaPath(mediaPath: string): boolean {
  return mediaPath.startsWith("/") || mediaPath.startsWith("\\") || /^[A-Za-z]:[\\/]/.test(mediaPath);
}

// Outbound job - knowledge files require a document id. A bare storage key is rejected.
export const sendOutboundJobSchema = z
  .object({
    type: z.literal("send_outbound"),
    lineId: z.string().uuid(),
    phone: z.string().regex(/^549\d+$/),
    text: z.string().min(1).max(4096),
    buttons: z
      .array(z.object({ id: z.string(), label: z.string() }))
      .max(3)
      .optional(),
    /** Absolute path of a bundled local asset. Knowledge files must not use this field. */
    mediaPath: z.string().min(1).optional(),
    senderKind: z.enum(["bot", "operator", "system"]).optional(),
    /** Knowledge document to attach. The worker loads storage_path from the row. */
    knowledgeDocumentId: z.string().uuid().optional(),
  })
  .superRefine((value, ctx) => {
    if (value.mediaPath && !value.knowledgeDocumentId && !isBundledLocalMediaPath(value.mediaPath)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "ORPHAN_MEDIA_PATH" });
    }
  });

export const analyzeTraitsJobSchema = z.object({
  type: z.literal("analyze_traits"),
  animalId: z.string().uuid(),
  orgId: z.string().uuid(),
});

export const externalNotifyJobSchema = z.object({
  type: z.literal("external_notify"),
  taskId: z.string().uuid(),
  orgId: z.string().uuid(),
});

export const botReplyJobSchema = z.object({
  type: z.literal("bot_reply"),
  messageId: z.string().uuid(),
  conversationId: z.string().uuid(),
  lineId: z.string().uuid(),
  orgId: z.string().uuid(),
});

export const indexDocumentJobSchema = z.object({
  type: z.literal("index_document"),
  documentId: z.string().uuid(),
  orgId: z.string().uuid(),
});

// Assistant ask - panel operator question. It must not send WhatsApp by itself.
export const assistantAskJobSchema = z.object({
  type: z.literal("assistant_ask"),
  orgId: z.string().uuid(),
  actorUserId: z.string().uuid(),
  question: z.string().min(1).max(4000),
  actorAreaIds: z.array(z.string().uuid()).default([]),
  actorIsAdmin: z.boolean().default(false),
  conversationId: z.string().uuid().nullable().optional(),
  taskId: z.string().uuid().nullable().optional(),
  /** Set when the panel already recorded the run. The worker must not draft again. */
  recordedRunId: z.string().uuid().nullable().optional(),
});

export const transcribeAudioJobSchema = z.object({
  type: z.literal("transcribe_audio"),
  messageId: z.string().uuid(),
  orgId: z.string().uuid(),
  conversationId: z.string().uuid(),
  lineId: z.string().uuid(),
});

export const summarizeMediaJobSchema = z.object({
  type: z.literal("summarize_media"),
  messageId: z.string().uuid(),
  orgId: z.string().uuid(),
  conversationId: z.string().uuid(),
});

export const jobPayloadSchema = z.union([
  processInboundJobSchema,
  downloadMediaJobSchema,
  sendOutboundJobSchema,
  analyzeTraitsJobSchema,
  externalNotifyJobSchema,
  botReplyJobSchema,
  indexDocumentJobSchema,
  transcribeAudioJobSchema,
  summarizeMediaJobSchema,
  assistantAskJobSchema,
]);

export type JobPayload = z.infer<typeof jobPayloadSchema>;
