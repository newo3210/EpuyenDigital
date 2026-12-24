import type { KnowledgeCardStatus } from "../contracts/knowledge-cards.js";

// Publish roles - admin any card; owning area lead only areas they lead.
export function canPublishKnowledgeCard(input: {
  role: string;
  actorLeadAreaIds: string[];
  cardAreaId: string | null;
}): boolean {
  if (input.role === "admin") return true;
  if (input.role !== "area_lead") return false;
  if (!input.cardAreaId) return false;
  return input.actorLeadAreaIds.includes(input.cardAreaId);
}

// Citizen card gate - only published in-date citizen cards may enter WhatsApp retrieval.
export function isCitizenCardRetrievable(input: {
  status: KnowledgeCardStatus;
  audience: string;
  validUntil: string | null;
  now?: Date;
}): boolean {
  if (input.status !== "published") return false;
  if (input.audience !== "citizen") return false;
  if (!input.validUntil) return true;
  const until = new Date(input.validUntil).getTime();
  const now = (input.now ?? new Date()).getTime();
  return Number.isFinite(until) && until > now;
}

// Reviewable source - extraction or a separate manual transcription. Empty originals cannot publish.
export function sourceIsReviewable(input: {
  extractedText: string | null;
  manualText: string | null;
  bodyText: string | null;
  storagePath: string | null;
}): boolean {
  if (input.extractedText?.trim()) return true;
  if (input.manualText?.trim()) return true;
  if (!input.storagePath && input.bodyText?.trim()) return true;
  return false;
}
