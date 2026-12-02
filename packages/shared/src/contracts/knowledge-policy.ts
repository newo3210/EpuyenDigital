import { z } from "zod";

// Audience - who is asking. Citizen is WhatsApp; operator is the panel assistant.
export const AUDIENCES = ["citizen", "operator"] as const;
export const audienceSchema = z.enum(AUDIENCES);
export type Audience = z.infer<typeof audienceSchema>;

// Visibility - how widely a catalog document may be retrieved.
export const KNOWLEDGE_VISIBILITIES = ["public_guidance", "internal", "restricted"] as const;
export const knowledgeVisibilitySchema = z.enum(KNOWLEDGE_VISIBILITIES);
export type KnowledgeVisibility = z.infer<typeof knowledgeVisibilitySchema>;

// Citizen use - what the public WhatsApp path may do with a document.
export const CITIZEN_USES = ["none", "summarize_only", "cite_title", "attach"] as const;
export const citizenUseSchema = z.enum(CITIZEN_USES);
export type CitizenUse = z.infer<typeof citizenUseSchema>;

// Internal use - what operators may do, including cross-area file share.
export const INTERNAL_USES = ["summarize", "cite", "attach", "share_cross_area"] as const;
export const internalUseSchema = z.enum(INTERNAL_USES);
export type InternalUse = z.infer<typeof internalUseSchema>;

export const CITIZEN_ATTACH_REQUIRES_PUBLIC = "CITIZEN_ATTACH_REQUIRES_PUBLIC_GUIDANCE";

// Policy fields - rejected when a citizen may attach a non-public document.
export const knowledgePolicySchema = z
  .object({
    visibility: knowledgeVisibilitySchema,
    citizenUse: citizenUseSchema,
    internalUse: internalUseSchema,
    areaId: z.string().uuid().nullable(),
    shareWithAreaIds: z.array(z.string().uuid()),
  })
  .superRefine((value, ctx) => {
    if (value.citizenUse === "attach" && value.visibility !== "public_guidance") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: CITIZEN_ATTACH_REQUIRES_PUBLIC,
        path: ["citizenUse"],
      });
    }
  });

export type KnowledgePolicyInput = z.infer<typeof knowledgePolicySchema>;

// Stored document - policy plus activation and expiry used by retrieval.
export type KnowledgePolicyDocument = KnowledgePolicyInput & {
  isActive: boolean;
  validUntil: string | null;
};

// LLM draft - structured answer the chat model must return.
export const botDraftLlmOutputSchema = z.object({
  answerText: z.string().max(4000),
  citationChunkIds: z.array(z.string()).max(12),
  proposedAttachDocumentIds: z.array(z.string()).max(8),
  confidence: z.number().min(0).max(1),
});

export type BotDraftLlmOutput = z.infer<typeof botDraftLlmOutputSchema>;

// Assistant ask - panel question plus optional thread or task context.
export const assistantAskInputSchema = z.object({
  question: z.string().trim().min(2).max(4000),
  conversationId: z.string().uuid().nullable().optional(),
  taskId: z.string().uuid().nullable().optional(),
});

export type AssistantAskInput = z.infer<typeof assistantAskInputSchema>;

// Assistant result - draft for the panel. It never implies a WhatsApp send.
export const assistantAskResultSchema = z.object({
  answerText: z.string(),
  sources: z.array(
    z.object({
      documentId: z.string(),
      title: z.string(),
      chunkId: z.string(),
      score: z.number(),
    }),
  ),
  confidence: z.number(),
  proposedAttachDocumentIds: z.array(z.string()),
  decision: z.enum(["answered", "asked_clarification", "handoff", "silent"]),
  audience: z.literal("operator"),
  enqueueWhatsApp: z.literal(false),
});

export type AssistantAskResult = z.infer<typeof assistantAskResultSchema>;

// Retrieval hit - chunk plus the document policy needed before generation.
export type AudienceKnowledgeHit = {
  chunkId: string;
  documentId: string;
  title: string;
  content: string;
  score: number;
  visibility?: KnowledgeVisibility;
  citizenUse?: CitizenUse;
  internalUse?: InternalUse;
  areaId?: string | null;
  shareWithAreaIds?: string[];
  isActive?: boolean;
  validUntil?: string | null;
  storagePath?: string | null;
};

// Actor - areas and admin flag used by the operator ACL.
export type AudienceActor = {
  audience: Audience;
  actorAreaIds: string[];
  actorIsAdmin: boolean;
  now?: Date;
};
