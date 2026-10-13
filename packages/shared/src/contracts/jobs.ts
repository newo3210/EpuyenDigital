import { z } from "zod";

// Job payloads - worker job type contracts

export const processInboundJobSchema = z.object({
  type: z.literal("process_inbound"),
  messageId: z.string().uuid(),
  lineId: z.string().uuid(),
  orgId: z.string().uuid(),
});

// download_media - no media URL: the worker asks Evolution with the stored key + content
export const downloadMediaJobSchema = z.object({
  type: z.literal("download_media"),
  messageId: z.string().uuid(),
  orgId: z.string().uuid(),
  areaId: z.string().uuid(),
  kind: z.enum(["animal", "health_card"]).default("animal"),
  sessionId: z.string().uuid().optional(),
});

export const sendOutboundJobSchema = z.object({
  type: z.literal("send_outbound"),
  lineId: z.string().uuid(),
  phone: z.string().regex(/^549\d+$/),
  text: z.string().min(1).max(4096),
  /** Absolute or worker-relative path to an image file (e.g. location help) */
  mediaPath: z.string().min(1).optional(),
});

// complete_registration - finalize a session whose citizen said "Listo" while photos were saving (D9)
export const completeRegistrationJobSchema = z.object({
  type: z.literal("complete_registration"),
  sessionId: z.string().uuid(),
  orgId: z.string().uuid(),
  areaId: z.string().uuid(),
});

export const jobPayloadSchema = z.discriminatedUnion("type", [
  processInboundJobSchema,
  downloadMediaJobSchema,
  sendOutboundJobSchema,
  completeRegistrationJobSchema,
]);

export type JobPayload = z.infer<typeof jobPayloadSchema>;
