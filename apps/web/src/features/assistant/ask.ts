import {
  decideBotReply,
  type AudienceKnowledgeHit,
  type AssistantAskResult,
  type BotDraftLlmOutput,
} from '@epuyen/shared';

// Operator ask - drafts from already filtered hits and never enqueues WhatsApp.
export function runOperatorAsk(input: {
  question: string;
  hits: AudienceKnowledgeHit[];
  llmDraft?: BotDraftLlmOutput | null;
  actorAreaIds: string[];
  actorIsAdmin: boolean;
}): AssistantAskResult {
  const decision = decideBotReply({
    killSwitch: false,
    orgBotPaused: false,
    mesaBotEnabled: true,
    hasHumanOwner: false,
    botState: 'active',
    openPetSession: false,
    privacyNoticeSent: true,
    privacyNoticeText: '',
    withinBusinessHours: true,
    outOfHoursMessage: '',
    citizenText: input.question,
    awaitingClarification: false,
    hits: input.hits,
    confidenceThreshold: 0.35,
    handoffAckSent: false,
    audience: 'operator',
    actorAreaIds: input.actorAreaIds,
    actorIsAdmin: input.actorIsAdmin,
    llmDraft: input.llmDraft ?? null,
  });
  const spoken = decision.decision === 'silent';
  return {
    answerText: spoken ? '' : decision.replyText,
    sources: spoken ? [] : decision.sources,
    confidence: spoken ? 0 : decision.confidence,
    proposedAttachDocumentIds: spoken ? [] : decision.attachDocumentIds,
    decision: decision.decision,
    audience: 'operator',
    enqueueWhatsApp: false,
  };
}
