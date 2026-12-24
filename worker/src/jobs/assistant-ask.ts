import {
  KNOWLEDGE_EMBEDDING_DIMENSIONS,
  OPERATOR_DRAFT_SYSTEM_PROMPT,
  buildDraftUserPrompt,
  decideBotReply,
  filterHitsForAudience,
  jobPayloadSchema,
  parseBotDraftLlmOutput,
} from "@epuyen/shared";
import { logWorkerEvent } from "../infrastructure/log.js";
import type { JobContext } from "./types.js";

export type AssistantAskOutcome = {
  decision: string;
  answerText: string;
  sources: unknown;
  confidence: number | null;
  proposedAttachDocumentIds: string[];
  audience: "operator";
  enqueueWhatsApp: false;
};

// assistant_ask - operator retrieval and draft. It records a run and never sends WhatsApp.
export async function handleAssistantAsk(
  rawPayload: unknown,
  ctx: JobContext,
): Promise<AssistantAskOutcome> {
  const payload = jobPayloadSchema.parse(rawPayload);
  if (payload.type !== "assistant_ask") throw new Error("WRONG_JOB_TYPE");
  if (!ctx.store.searchKnowledge || !ctx.store.insertBotRun) {
    throw new Error("BOT_STORE_UNAVAILABLE");
  }

  if (payload.recordedRunId) {
    logWorkerEvent("assistant_ask_already_recorded", { reason: "PANEL_RUN" });
    return {
      decision: "answered",
      answerText: "",
      sources: [],
      confidence: null,
      proposedAttachDocumentIds: [],
      audience: "operator",
      enqueueWhatsApp: false,
    };
  }

  let queryEmbedding: number[] | null = null;
  if (ctx.embedding) {
    try {
      const [vector] = await ctx.embedding.embed([payload.question]);
      if (vector && vector.length === KNOWLEDGE_EMBEDDING_DIMENSIONS) {
        queryEmbedding = vector;
      } else if (vector) {
        logWorkerEvent("embedding_skipped", { reason: "EMBEDDING_DIMENSIONS", audience: "operator" });
      }
    } catch (error) {
      logWorkerEvent("embedding_skipped", {
        reason: error instanceof Error ? error.message : "EMBEDDING_FAILED",
        audience: "operator",
      });
    }
  }

  const cardHits = ctx.store.searchOperatorCards
    ? await ctx.store.searchOperatorCards(payload.orgId, payload.question, 5, {
        audience: "operator",
        actorAreaIds: payload.actorAreaIds,
        actorIsAdmin: payload.actorIsAdmin,
      })
    : [];
  const retrieved = ctx.store.searchKnowledge
    ? await ctx.store.searchKnowledge(payload.orgId, payload.question, 5, {
        audience: "operator",
        actorAreaIds: payload.actorAreaIds,
        actorIsAdmin: payload.actorIsAdmin,
        queryEmbedding,
      })
    : [];
  const hits = filterHitsForAudience([...cardHits, ...retrieved], {
    audience: "operator",
    actorAreaIds: payload.actorAreaIds,
    actorIsAdmin: payload.actorIsAdmin,
  });

  let llmDraft = null;
  let model = "rules+rag";
  if (ctx.chat) {
    try {
      const raw = await ctx.chat.completeJson({
        system: OPERATOR_DRAFT_SYSTEM_PROMPT,
        user: buildDraftUserPrompt(payload.question, hits),
      });
      llmDraft = parseBotDraftLlmOutput(raw);
      if (llmDraft) model = ctx.chatModel ?? "chat";
    } catch (error) {
      llmDraft = null;
      model = "rules+rag";
      logWorkerEvent("chat_draft_failed", {
        reason: error instanceof Error ? error.message : "CHAT_FAILED",
        audience: "operator",
      });
    }
  }

  const decision = decideBotReply({
    killSwitch: false,
    orgBotPaused: false,
    mesaBotEnabled: true,
    hasHumanOwner: false,
    botState: "active",
    openPetSession: false,
    privacyNoticeSent: true,
    privacyNoticeText: "",
    withinBusinessHours: true,
    outOfHoursMessage: "",
    citizenText: payload.question,
    awaitingClarification: false,
    hits,
    confidenceThreshold: 0.35,
    handoffAckSent: false,
    audience: "operator",
    actorAreaIds: payload.actorAreaIds,
    actorIsAdmin: payload.actorIsAdmin,
    llmDraft,
  });

  const answer = decision.decision === "silent" ? null : decision.replyText;
  const sources = decision.decision === "silent" ? [] : decision.sources;
  const confidence = decision.decision === "silent" ? null : decision.confidence;
  const attachDocumentIds = decision.decision === "silent" ? [] : decision.attachDocumentIds;

  await ctx.store.insertBotRun({
    orgId: payload.orgId,
    conversationId: payload.conversationId ?? null,
    triggerMessageId: null,
    decision: decision.decision,
    answer,
    sources,
    confidence,
    handoffReason: decision.handoffReason,
    model,
    audience: "operator",
    actorUserId: payload.actorUserId,
  });

  return {
    decision: decision.decision,
    answerText: answer ?? "",
    sources,
    confidence,
    proposedAttachDocumentIds: attachDocumentIds,
    audience: "operator",
    enqueueWhatsApp: false,
  };
}
