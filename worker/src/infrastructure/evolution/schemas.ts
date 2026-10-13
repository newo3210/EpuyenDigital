import { z } from "zod";

// Message key - WhatsApp identity Evolution needs to locate and decrypt a media message.
export const evolutionMessageKeySchema = z.object({
  id: z.string().min(1),
  remoteJid: z.string().min(1),
  fromMe: z.boolean(),
});

// Media reference - key + message content (mediaKey kept as Evolution serialized it).
export const evolutionMediaRefSchema = z.object({
  key: evolutionMessageKeySchema,
  message: z.record(z.string(), z.unknown()),
});

export type EvolutionMediaRef = z.infer<typeof evolutionMediaRefSchema>;

// Stored webhook envelope - sanitized `messages.raw` (base64 and apikey already stripped).
const storedRawEnvelopeSchema = z.object({
  data: evolutionMediaRefSchema,
});

// mediaRefFromRaw - media reference from `messages.raw`, or null when the envelope lacks it.
export function mediaRefFromRaw(raw: unknown): EvolutionMediaRef | null {
  const parsed = storedRawEnvelopeSchema.safeParse(raw);
  return parsed.success ? parsed.data.data : null;
}

// Evolution responses - only the fields the worker reads; anything else is ignored.
export const sentMessageResponseSchema = z.object({
  key: z.object({ id: z.string().min(1) }),
});

export const base64MediaResponseSchema = z.object({
  base64: z.string().min(1),
  mimetype: z.string().min(1).optional(),
});

export const connectionStateResponseSchema = z.object({
  instance: z.object({ state: z.string().optional() }),
});

// Line connection state - values allowed by `whatsapp_lines.connection_state`.
export type LineConnectionState = "connected" | "connecting" | "disconnected" | "unknown";

// mapConnectionState - Evolution open/connecting/close to line states; anything else is unknown.
export function mapConnectionState(state: string | undefined): LineConnectionState {
  if (state === "open") return "connected";
  if (state === "connecting") return "connecting";
  if (state === "close") return "disconnected";
  return "unknown";
}
