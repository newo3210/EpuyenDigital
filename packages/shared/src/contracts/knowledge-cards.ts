import { z } from "zod";

// Card status - publication ladder, independent of document index_status.
export const KNOWLEDGE_CARD_STATUSES = [
  "draft",
  "in_review",
  "observed",
  "published",
  "expired",
  "archived",
] as const;
export const knowledgeCardStatusSchema = z.enum(KNOWLEDGE_CARD_STATUSES);
export type KnowledgeCardStatus = z.infer<typeof knowledgeCardStatusSchema>;

// Card audience - citizen cards may enter WhatsApp; operator cards stay internal.
export const KNOWLEDGE_CARD_AUDIENCES = ["citizen", "operator"] as const;
export const knowledgeCardAudienceSchema = z.enum(KNOWLEDGE_CARD_AUDIENCES);
export type KnowledgeCardAudience = z.infer<typeof knowledgeCardAudienceSchema>;

// Source kind - original file, extracted text, and manual transcription stay distinct.
export const KNOWLEDGE_SOURCE_KINDS = ["original", "extracted", "manual"] as const;
export const knowledgeSourceKindSchema = z.enum(KNOWLEDGE_SOURCE_KINDS);
export type KnowledgeSourceKind = z.infer<typeof knowledgeSourceKindSchema>;

// Document source - one reviewable origin attached to a catalogued file.
export const knowledgeSourceSchema = z.object({
  kind: knowledgeSourceKindSchema,
  text: z.string().nullable(),
  storagePath: z.string().nullable(),
});
export type KnowledgeSource = z.infer<typeof knowledgeSourceSchema>;

// Card source link - page and section stay optional until a reviewer fills them.
export const knowledgeCardSourceSchema = z.object({
  documentId: z.string().uuid(),
  page: z.number().int().positive().nullable(),
  section: z.string().trim().max(200).nullable(),
});
export type KnowledgeCardSource = z.infer<typeof knowledgeCardSourceSchema>;

// Knowledge card - derived institutional answer; the original document stays the authority.
export const knowledgeCardSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  areaId: z.string().uuid().nullable(),
  title: z.string().trim().min(2).max(200),
  topic: z.string().trim().min(2).max(120),
  audience: knowledgeCardAudienceSchema,
  summary: z.string().trim().min(2).max(4000),
  structured: z.record(z.unknown()),
  validUntil: z.string().nullable(),
  status: knowledgeCardStatusSchema,
  validatedBy: z.string().uuid().nullable(),
  validatedAt: z.string().nullable(),
  sources: z.array(knowledgeCardSourceSchema).min(1),
});
export type KnowledgeCard = z.infer<typeof knowledgeCardSchema>;

// Citizen card hit - SQL search result before any LLM draft.
export const citizenCardSearchResultSchema = z.object({
  cardId: z.string().uuid(),
  title: z.string(),
  summary: z.string(),
  score: z.number(),
  documentId: z.string().uuid().nullable(),
  citizenUse: z.string().nullable(),
  visibility: z.string().nullable(),
});
export type CitizenCardSearchResult = z.infer<typeof citizenCardSearchResultSchema>;

// Card write - create or correct a draft. Status changes stay in SQL.
export const knowledgeCardWriteSchema = z.object({
  id: z.string().uuid().nullable(),
  areaId: z.string().uuid().nullable(),
  title: z.string().trim().min(2).max(200),
  topic: z.string().trim().min(2).max(120),
  audience: knowledgeCardAudienceSchema,
  summary: z.string().trim().min(2).max(4000),
  structured: z.record(z.unknown()).default({}),
  validUntil: z.string().nullable(),
  sources: z.array(knowledgeCardSourceSchema).min(1),
});
export type KnowledgeCardWrite = z.infer<typeof knowledgeCardWriteSchema>;
