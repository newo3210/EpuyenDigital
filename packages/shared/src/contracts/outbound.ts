import { z } from "zod";

// Outbound text - send entry point payload (menus are numbered text, no interactive buttons)
export const outboundTextSchema = z.object({
  phone: z.string().regex(/^549\d+$/),
  text: z.string().min(1).max(4096),
  lineId: z.string().uuid(),
});

export type OutboundText = z.infer<typeof outboundTextSchema>;
