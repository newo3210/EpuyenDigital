import {
  CANNOT_ANSWER_FROM_KNOWLEDGE,
  composeGroundedReply,
  filterHitsForAudience,
  type AudienceKnowledgeHit,
} from "./audience-policy.js";
import type { Audience, BotDraftLlmOutput } from "../contracts/knowledge-policy.js";

// Mesa bot decision tree - pure rules for silent / privacy / hours / audience-filtered RAG.

export type BotDecisionKind = "answered" | "asked_clarification" | "handoff" | "silent";

export type HandoffReason =
  | "low_confidence"
  | "sensitive_topic"
  | "citizen_requested"
  | "out_of_hours"
  | "empty_knowledge"
  | "kill_switch"
  | "paused";

// Retrieval hit - chunk text plus optional audience policy from search.
export type KnowledgeHit = AudienceKnowledgeHit;

export type BotDecisionInput = {
  killSwitch: boolean;
  orgBotPaused: boolean;
  mesaBotEnabled: boolean;
  hasHumanOwner: boolean;
  botState: "active" | "paused" | "handoff";
  openPetSession: boolean;
  privacyNoticeSent: boolean;
  privacyNoticeText: string;
  withinBusinessHours: boolean;
  outOfHoursMessage: string;
  citizenText: string;
  awaitingClarification: boolean;
  hits: KnowledgeHit[];
  confidenceThreshold: number;
  handoffAckSent: boolean;
  audience?: Audience;
  actorAreaIds?: string[];
  actorIsAdmin?: boolean;
  llmDraft?: BotDraftLlmOutput | null;
};

export type BotDecisionResult =
  | { decision: "silent"; handoffReason: HandoffReason | null }
  | {
      decision: "answered" | "asked_clarification" | "handoff";
      handoffReason: HandoffReason | null;
      replyText: string;
      confidence: number;
      sources: Array<{ documentId: string; title: string; chunkId: string; score: number }>;
      sendHandoffAck: boolean;
      attachDocumentIds: string[];
      audience: Audience;
    };

const SENSITIVE =
  /\b(denuncia|violencia|abuso|amenaza|suicidio|arma|droga|menor\s+de\s+edad)\b/i;
const HUMAN_REQUEST =
  /\b(hablar\s+con\s+(alguien|una?\s+persona|un\s+operador|un\s+humano)|quiero\s+una?\s+persona|pasar\s+con\s+operador)\b/i;
const AFFIRM = /^(si|sí|ok|dale|confirmo|correcto)\b/i;

type Spoken = Exclude<BotDecisionResult, { decision: "silent" }>;

// Citizen spoken result - shared fields so every public reply carries audience and no stray files.
function citizenSpoken(
  partial: Omit<Spoken, "audience" | "attachDocumentIds"> & { attachDocumentIds?: string[] },
): Spoken {
  return {
    ...partial,
    audience: "citizen",
    attachDocumentIds: partial.attachDocumentIds ?? [],
  };
}

// Operator answer - panel draft from policy-filtered hits. It does not apply WhatsApp silence rules.
function decideOperatorReply(input: BotDecisionInput): BotDecisionResult {
  const actor = {
    audience: "operator" as const,
    actorAreaIds: input.actorAreaIds ?? [],
    actorIsAdmin: Boolean(input.actorIsAdmin),
  };
  const hits = filterHitsForAudience(input.hits, actor);
  const grounded = composeGroundedReply({
    audience: "operator",
    hits,
    llmDraft: input.llmDraft ?? null,
    actorAreaIds: actor.actorAreaIds,
    actorIsAdmin: actor.actorIsAdmin,
  });

  if (hits.length === 0 || grounded.confidence < input.confidenceThreshold) {
    return {
      decision: "handoff",
      handoffReason: hits.length === 0 ? "empty_knowledge" : "low_confidence",
      replyText: CANNOT_ANSWER_FROM_KNOWLEDGE,
      confidence: grounded.confidence,
      sources: hits.length === 0 ? [] : grounded.sources,
      sendHandoffAck: false,
      attachDocumentIds: [],
      audience: "operator",
    };
  }

  return {
    decision: "answered",
    handoffReason: null,
    replyText: grounded.replyText,
    confidence: grounded.confidence,
    sources: grounded.sources,
    sendHandoffAck: false,
    attachDocumentIds: grounded.attachDocumentIds,
    audience: "operator",
  };
}

// decideBotReply - citizen WhatsApp gates, then audience-filtered RAG. Operator skips the channel gates.
export function decideBotReply(input: BotDecisionInput): BotDecisionResult {
  if ((input.audience ?? "citizen") === "operator") {
    return decideOperatorReply(input);
  }

  if (input.killSwitch) {
    return { decision: "silent", handoffReason: "kill_switch" };
  }
  if (input.orgBotPaused || !input.mesaBotEnabled) {
    return { decision: "silent", handoffReason: "paused" };
  }
  if (input.hasHumanOwner || input.botState === "paused" || input.botState === "handoff") {
    return { decision: "silent", handoffReason: "paused" };
  }
  if (input.openPetSession) {
    return { decision: "silent", handoffReason: null };
  }

  const text = input.citizenText.trim();
  // Empty body (e.g. media still processing) must not hand off the thread.
  if (!text) {
    return { decision: "silent", handoffReason: null };
  }

  if (!input.privacyNoticeSent) {
    return citizenSpoken({
      decision: "answered",
      handoffReason: null,
      replyText: input.privacyNoticeText,
      confidence: 1,
      sources: [],
      sendHandoffAck: false,
    });
  }

  if (!input.withinBusinessHours) {
    return citizenSpoken({
      decision: "handoff",
      handoffReason: "out_of_hours",
      replyText: input.outOfHoursMessage,
      confidence: 0,
      sources: [],
      sendHandoffAck: !input.handoffAckSent,
    });
  }

  if (HUMAN_REQUEST.test(text)) {
    return citizenSpoken({
      decision: "handoff",
      handoffReason: "citizen_requested",
      replyText:
        "Te paso con una persona del municipio. En breve te van a atender por este mismo chat.",
      confidence: 1,
      sources: [],
      sendHandoffAck: !input.handoffAckSent,
    });
  }

  if (SENSITIVE.test(text)) {
    return citizenSpoken({
      decision: "handoff",
      handoffReason: "sensitive_topic",
      replyText:
        "Este tema lo tiene que ver una persona del municipio. Te dejo en la cola de atención.",
      confidence: 1,
      sources: [],
      sendHandoffAck: !input.handoffAckSent,
    });
  }

  const hits = filterHitsForAudience(input.hits, {
    audience: "citizen",
    actorAreaIds: [],
    actorIsAdmin: false,
  });

  if (hits.length === 0) {
    if (!input.awaitingClarification && text.length > 0 && !AFFIRM.test(text)) {
      return citizenSpoken({
        decision: "asked_clarification",
        handoffReason: null,
        replyText:
          "Para ayudarte mejor, ¿podés contarme un poco más de qué trámite o consulta necesitás?",
        confidence: 0,
        sources: [],
        sendHandoffAck: false,
      });
    }
    return citizenSpoken({
      decision: "handoff",
      handoffReason: "empty_knowledge",
      replyText:
        "No encontré información oficial suficiente. Te dejo con el equipo municipal.",
      confidence: 0,
      sources: [],
      sendHandoffAck: !input.handoffAckSent,
    });
  }

  const grounded = composeGroundedReply({
    audience: "citizen",
    hits,
    llmDraft: input.llmDraft ?? null,
    actorAreaIds: [],
    actorIsAdmin: false,
  });

  if (grounded.confidence < input.confidenceThreshold) {
    if (!input.awaitingClarification) {
      return citizenSpoken({
        decision: "asked_clarification",
        handoffReason: null,
        replyText:
          "No estoy seguro de haber entendido bien. ¿Podés reformular tu consulta con más detalle?",
        confidence: grounded.confidence,
        sources: grounded.sources,
        sendHandoffAck: false,
      });
    }
    return citizenSpoken({
      decision: "handoff",
      handoffReason: "low_confidence",
      replyText:
        "Prefiero pasarte con una persona para no darte información incorrecta.",
      confidence: grounded.confidence,
      sources: grounded.sources,
      sendHandoffAck: !input.handoffAckSent,
    });
  }

  return citizenSpoken({
    decision: "answered",
    handoffReason: null,
    replyText: grounded.replyText,
    confidence: grounded.confidence,
    sources: grounded.sources,
    sendHandoffAck: false,
    attachDocumentIds: grounded.attachDocumentIds,
  });
}

// extractProposedFields - propose citizen fields for a later confirmation turn (D6).
export function extractProposedFields(text: string): Record<string, string> {
  const fields: Record<string, string> = {};
  const dni = text.match(/\b(\d{7,8})\b/);
  if (dni) fields.documentId = dni[1]!;
  const name = text.match(/\bme llamo\s+([A-Za-zÁÉÍÓÚÜÑáéíóúüñ ]{3,60})/i);
  if (name) fields.fullName = name[1]!.trim();
  return fields;
}

// chunkKnowledgeText - split long docs into retrieval units.
export function chunkKnowledgeText(body: string, maxChars = 800): string[] {
  const normalized = body.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];
  const paragraphs = normalized.split(/\n{2,}/).map((part) => part.trim()).filter(Boolean);
  const chunks: string[] = [];
  let current = "";
  for (const paragraph of paragraphs) {
    if ((current + "\n\n" + paragraph).trim().length <= maxChars) {
      current = current ? `${current}\n\n${paragraph}` : paragraph;
      continue;
    }
    if (current) chunks.push(current);
    if (paragraph.length <= maxChars) {
      current = paragraph;
    } else {
      for (let i = 0; i < paragraph.length; i += maxChars) {
        chunks.push(paragraph.slice(i, i + maxChars));
      }
      current = "";
    }
  }
  if (current) chunks.push(current);
  return chunks;
}
