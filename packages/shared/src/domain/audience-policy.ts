import {
  botDraftLlmOutputSchema,
  type AudienceActor,
  type AudienceKnowledgeHit,
  type BotDraftLlmOutput,
  type CitizenUse,
  type KnowledgePolicyDocument,
} from "../contracts/knowledge-policy.js";
import { extractJsonFromModelText } from "../infrastructure/openai-compatible.js";
import { EXTRACTIVE_EXCERPT_MAX } from "./knowledge-storage.js";

// Re-export - bot decision aliases the shared retrieval hit type.
export type { AudienceKnowledgeHit };

// Citizen prompt - institutional Argentine Spanish for the public WhatsApp draft.
export const CITIZEN_DRAFT_SYSTEM_PROMPT = [
  "Sos el canal oficial de la Municipalidad de Epuyén.",
  "Respondé en español institucional de la Argentina: claro, breve y con palabras simples.",
  "El mensaje va de la municipalidad al vecino.",
  "No uses lunfardo ni expresiones coloquiales.",
  "No inventes trámites, plazos, montos ni requisitos que no estén en los fragmentos.",
  "No menciones documentos internos ni restringidos.",
  "Si la información no alcanza, indicá que no podés confirmarlo con la documentación oficial.",
  "Devolvé únicamente JSON con answerText, citationChunkIds, proposedAttachDocumentIds y confidence.",
].join(" ");

// Operator prompt - internal draft may quote retrieved excerpts and propose files.
export const OPERATOR_DRAFT_SYSTEM_PROMPT = [
  "Sos el asistente interno de la Municipalidad de Epuyén para el personal municipal.",
  "Respondé en español institucional, claro y preciso.",
  "Podés citar fragmentos de los documentos recuperados.",
  "No inventes normativa, plazos ni requisitos que no estén en los fragmentos.",
  "proposedAttachDocumentIds solo puede incluir identificadores presentes en el contexto.",
  "Devolvé únicamente JSON con answerText, citationChunkIds, proposedAttachDocumentIds y confidence.",
].join(" ");

export const CANNOT_ANSWER_FROM_KNOWLEDGE =
  "No hay información oficial suficiente para responder esta consulta. No se indican requisitos ni plazos que no figuren en la documentación.";

// Active window - inactive or expired documents are invisible to every audience.
export function isKnowledgeDocumentInForce(doc: KnowledgePolicyDocument, now: Date = new Date()): boolean {
  if (!doc.isActive) return false;
  if (!doc.validUntil) return true;
  const until = new Date(doc.validUntil).getTime();
  return Number.isFinite(until) && until > now.getTime();
}

// Hit policy - missing flags keep the legacy public citation behavior.
export function policyFromHit(hit: AudienceKnowledgeHit): KnowledgePolicyDocument {
  return {
    visibility: hit.visibility ?? "public_guidance",
    citizenUse: hit.citizenUse ?? "cite_title",
    internalUse: hit.internalUse ?? "cite",
    areaId: hit.areaId ?? null,
    shareWithAreaIds: hit.shareWithAreaIds ?? [],
    isActive: hit.isActive !== false,
    validUntil: hit.validUntil ?? null,
  };
}

function areasOverlap(left: string[], right: string[]): boolean {
  return left.some((id) => right.includes(id));
}

// Retrieval ACL - citizen never sees internal or restricted documents.
export function isDocumentEligibleForAudience(
  doc: KnowledgePolicyDocument,
  actor: AudienceActor,
): boolean {
  const now = actor.now ?? new Date();
  if (!isKnowledgeDocumentInForce(doc, now)) return false;

  if (actor.audience === "citizen") {
    return doc.visibility === "public_guidance" && doc.citizenUse !== "none";
  }

  if (doc.visibility === "public_guidance") return true;

  const owns = doc.areaId != null && actor.actorAreaIds.includes(doc.areaId);
  const shared = areasOverlap(doc.shareWithAreaIds, actor.actorAreaIds);
  const orgWide = doc.areaId == null;

  if (doc.visibility === "internal") {
    if (orgWide || owns) return true;
    return doc.internalUse === "share_cross_area" && shared;
  }

  if (actor.actorIsAdmin || owns || shared) return true;
  return false;
}

// Citizen delivery - only an active public document marked attach may leave the municipality.
export function canAttachToCitizen(doc: KnowledgePolicyDocument, now: Date = new Date()): boolean {
  if (!isKnowledgeDocumentInForce(doc, now)) return false;
  return doc.visibility === "public_guidance" && doc.citizenUse === "attach";
}

// Cross-area share - share flag plus the target area, or an org-wide document.
export function canShareCrossArea(
  doc: KnowledgePolicyDocument,
  actorAreaIds: string[],
  targetAreaId: string,
  now: Date = new Date(),
): boolean {
  if (!isKnowledgeDocumentInForce(doc, now)) return false;
  if (doc.internalUse !== "share_cross_area") return false;
  if (doc.visibility === "restricted") {
    const actorCanSee =
      actorAreaIds.includes(doc.areaId ?? "") || areasOverlap(doc.shareWithAreaIds, actorAreaIds);
    if (!actorCanSee && doc.areaId != null) return false;
  }
  if (doc.areaId == null) return true;
  if (doc.areaId === targetAreaId) return true;
  return doc.shareWithAreaIds.includes(targetAreaId);
}

// Operator attach proposal - attach or cross-area share, and the actor can already retrieve it.
export function canProposeAttachForOperator(
  doc: KnowledgePolicyDocument,
  actor: Pick<AudienceActor, "actorAreaIds" | "actorIsAdmin">,
  now: Date = new Date(),
): boolean {
  const eligible = isDocumentEligibleForAudience(doc, {
    audience: "operator",
    actorAreaIds: actor.actorAreaIds,
    actorIsAdmin: actor.actorIsAdmin,
    now,
  });
  if (!eligible) return false;
  if (doc.internalUse === "attach" || doc.internalUse === "share_cross_area") return true;
  return doc.visibility === "public_guidance" && doc.citizenUse === "attach";
}

// Filter hits - drop anything the audience is not allowed to read.
export function filterHitsForAudience(
  hits: AudienceKnowledgeHit[],
  actor: AudienceActor,
): AudienceKnowledgeHit[] {
  return hits.filter((hit) => isDocumentEligibleForAudience(policyFromHit(hit), actor));
}

// Draft user prompt - question plus only the chunks already cleared by policy.
export function buildDraftUserPrompt(question: string, hits: AudienceKnowledgeHit[]): string {
  const blocks = hits
    .map(
      (hit) =>
        `chunkId=${hit.chunkId}\ndocumentId=${hit.documentId}\ntitle=${hit.title}\n${hit.content.trim()}`,
    )
    .join("\n---\n");
  return `Consulta:\n${question.trim()}\n\nFragmentos:\n${blocks}`;
}

// Parse model JSON - accepts a raw object or a fenced string and rejects invalid shapes.
export function parseBotDraftLlmOutput(raw: unknown): BotDraftLlmOutput | null {
  try {
    const value = typeof raw === "string" ? extractJsonFromModelText(raw) : raw;
    const parsed = botDraftLlmOutputSchema.safeParse(value);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

type GroundedReply = {
  replyText: string;
  sources: Array<{ documentId: string; title: string; chunkId: string; score: number }>;
  attachDocumentIds: string[];
  confidence: number;
};

function unique(values: string[]): string[] {
  return values.filter((value, index) => values.indexOf(value) === index);
}

// Grounded draft - every citation must be one of the retrieved chunks.
function draftIsGrounded(draft: BotDraftLlmOutput, hits: AudienceKnowledgeHit[]): boolean {
  if (draft.citationChunkIds.length === 0) return false;
  const ids = new Set(hits.map((hit) => hit.chunkId));
  return draft.citationChunkIds.every((id) => ids.has(id));
}

function titlesForCitizenCite(hits: AudienceKnowledgeHit[]): string[] {
  return unique(
    hits
      .filter((hit) => {
        const use: CitizenUse = hit.citizenUse ?? "cite_title";
        return use === "cite_title" || use === "attach";
      })
      .map((hit) => hit.title),
  ).slice(0, 2);
}

// Grounded reply - LLM text when present, otherwise the best retrieved excerpt.
export function composeGroundedReply(input: {
  audience: AudienceActor["audience"];
  hits: AudienceKnowledgeHit[];
  llmDraft: BotDraftLlmOutput | null;
  actorAreaIds: string[];
  actorIsAdmin: boolean;
  now?: Date;
}): GroundedReply {
  const now = input.now ?? new Date();
  const ranked = [...input.hits].sort((a, b) => b.score - a.score);
  const best = ranked[0];
  const confidence = best ? Math.min(1, Math.max(0, best.score)) : 0;
  const sources = ranked.slice(0, 3).map((hit) => ({
    documentId: hit.documentId,
    title: hit.title,
    chunkId: hit.chunkId,
    score: hit.score,
  }));

  const grounded = input.llmDraft != null && draftIsGrounded(input.llmDraft, ranked);
  const usableDraft = grounded ? input.llmDraft : null;
  const draftText = usableDraft?.answerText.trim() ?? "";
  const excerpt = (best?.content.trim() ?? "").slice(0, EXTRACTIVE_EXCERPT_MAX);
  const baseText = draftText || excerpt;

  if (input.audience === "citizen") {
    const titles = titlesForCitizenCite(ranked);
    const replyText = titles.length ? `${baseText}\n\nFuente: ${titles.join("; ")}` : baseText;
    const allowed = new Set(
      ranked
        .filter((hit) => canAttachToCitizen(policyFromHit(hit), now))
        .map((hit) => hit.documentId),
    );
    const proposed = usableDraft?.proposedAttachDocumentIds.filter((id) => allowed.has(id)) ?? [];
    const attachDocumentIds =
      proposed.length > 0 ? unique(proposed) : draftText ? [] : unique([...allowed]).slice(0, 1);
    return { replyText, sources, attachDocumentIds, confidence };
  }

  const allowedAttach = ranked.filter((hit) =>
    canProposeAttachForOperator(policyFromHit(hit), input, now),
  );
  const allowedIds = new Set(allowedAttach.map((hit) => hit.documentId));
  const proposed = usableDraft?.proposedAttachDocumentIds.filter((id) => allowedIds.has(id)) ?? [];
  const attachDocumentIds = proposed.length ? unique(proposed) : unique([...allowedIds]).slice(0, 3);
  const replyText = baseText;
  return { replyText, sources, attachDocumentIds, confidence };
}

