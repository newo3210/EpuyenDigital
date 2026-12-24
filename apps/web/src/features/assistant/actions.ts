'use server';

import {
  KNOWLEDGE_EMBEDDING_DIMENSIONS,
  OPERATOR_DRAFT_SYSTEM_PROMPT,
  buildDraftUserPrompt,
  completeOpenAiJson,
  embedOpenAiTexts,
  filterHitsForAudience,
  parseBotDraftLlmOutput,
  parseLlmClientEnv,
  type AudienceKnowledgeHit,
  type KnowledgeVisibility,
  type CitizenUse,
  type InternalUse,
} from '@epuyen/shared';
import { requirePageRole } from '@/features/auth/server';
import { esAR } from '@/i18n/es-AR';
import { createServerSupabase } from '@/infrastructure/supabase/server';
import { runOperatorAsk } from './ask';

export type AssistantActionState = {
  status?: 'ok' | 'error';
  message?: string;
  answerText?: string;
  sources?: Array<{ documentId: string; title: string; chunkId: string; score: number }>;
  proposedAttachDocumentIds?: string[];
};

function readText(formData: FormData, key: string): string | undefined {
  const value = formData.get(key);
  return typeof value === 'string' ? value : undefined;
}

// Assistant log - reason codes only. Document text stays out of the log.
function logAssistant(reason: string) {
  console.error(JSON.stringify({ msg: 'assistant_chat_failed', reason }));
}

// Panel LLM - timeout and env contract. JSON is parsed from the message content.
async function draftWithConfiguredModel(question: string, hits: AudienceKnowledgeHit[]) {
  const env = parseLlmClientEnv(process.env);
  if (!env.LLM_CHAT_BASE_URL || !env.LLM_CHAT_API_KEY || hits.length === 0) return null;
  const raw = await completeOpenAiJson(
    {
      baseUrl: env.LLM_CHAT_BASE_URL,
      apiKey: env.LLM_CHAT_API_KEY,
      model: env.LLM_CHAT_MODEL,
      timeoutMs: env.LLM_CHAT_TIMEOUT_MS,
      responseFormat: env.LLM_CHAT_RESPONSE_FORMAT,
    },
    {
      system: OPERATOR_DRAFT_SYSTEM_PROMPT,
      user: buildDraftUserPrompt(question, hits),
    },
  );
  return parseBotDraftLlmOutput(raw);
}

// Query embedding - only a 1536-vector is sent. Other sizes stay on trigram search.
async function embedQuestion(question: string): Promise<string | null> {
  const env = parseLlmClientEnv(process.env);
  const baseUrl = env.LLM_EMBEDDING_BASE_URL || env.LLM_CHAT_BASE_URL;
  const apiKey = env.LLM_EMBEDDING_API_KEY || env.LLM_CHAT_API_KEY;
  if (!baseUrl || !apiKey) return null;
  const [vector] = await embedOpenAiTexts(
    {
      baseUrl,
      apiKey,
      model: env.LLM_EMBEDDING_MODEL,
      timeoutMs: env.LLM_EMBEDDING_TIMEOUT_MS,
    },
    [question],
  );
  if (!vector || vector.length !== KNOWLEDGE_EMBEDDING_DIMENSIONS) {
    logAssistant(vector ? 'EMBEDDING_DIMENSIONS' : 'EMBEDDING_SHAPE');
    return null;
  }
  return JSON.stringify(vector);
}

// askAssistantAction - operator retrieval in the panel. It records a run and does not send WhatsApp.
export async function askAssistantAction(
  _previous: AssistantActionState,
  formData: FormData,
): Promise<AssistantActionState> {
  const operator = await requirePageRole(['admin', 'area_lead', 'operator', 'support']);
  const question = readText(formData, 'question')?.trim() ?? '';
  if (question.length < 2) return { status: 'error', message: esAR.assistant.errors.required };
  const supabase = await createServerSupabase();
  let queryEmbedding: string | null = null;
  try {
    queryEmbedding = await embedQuestion(question);
  } catch (error) {
    queryEmbedding = null;
    logAssistant(error instanceof Error ? error.message : 'EMBEDDING_FAILED');
  }
  const [{ data: cardData, error: cardError }, { data, error }] = await Promise.all([
    supabase.rpc('operator_search_knowledge_cards', {
      p_query: question,
      p_limit: 5,
    }),
    supabase.rpc('operator_search_knowledge', {
      p_query: question,
      p_limit: 5,
      p_query_embedding: queryEmbedding,
    }),
  ]);
  if (error || cardError) return { status: 'error', message: esAR.assistant.errors.failed };
  const { data: memberships } = await supabase
    .from('area_members')
    .select('area_id')
    .eq('user_id', operator.id);
  const actorAreaIds = (memberships ?? []).map((row) => row.area_id);
  const cardHits: AudienceKnowledgeHit[] = (cardData ?? []).map((row) => ({
    chunkId: row.result_card_id,
    documentId: row.result_document_id,
    title: row.result_title,
    content: row.result_content,
    score: Number(row.result_score ?? 0),
    visibility: row.result_visibility as KnowledgeVisibility,
    citizenUse: row.result_citizen_use as CitizenUse,
    internalUse: row.result_internal_use as InternalUse,
    areaId: row.result_area_id,
    shareWithAreaIds: row.result_share_with_area_ids ?? [],
    storagePath: row.result_storage_path,
    isActive: true,
  }));
  const chunkHits: AudienceKnowledgeHit[] = (data ?? []).map((row) => ({
    chunkId: row.result_chunk_id,
    documentId: row.result_document_id,
    title: row.result_title,
    content: row.result_content,
    score: Number(row.result_score ?? 0),
    visibility: row.result_visibility as KnowledgeVisibility,
    citizenUse: row.result_citizen_use as CitizenUse,
    internalUse: row.result_internal_use as InternalUse,
    areaId: row.result_area_id,
    shareWithAreaIds: row.result_share_with_area_ids ?? [],
    storagePath: row.result_storage_path,
    isActive: true,
  }));
  const hits: AudienceKnowledgeHit[] = [...cardHits, ...chunkHits];
  const visibleHits = filterHitsForAudience(hits, {
    audience: 'operator',
    actorAreaIds,
    actorIsAdmin: operator.role === 'admin',
  });
  let llmDraft = null;
  try {
    llmDraft = await draftWithConfiguredModel(question, visibleHits);
  } catch (error) {
    llmDraft = null;
    logAssistant(error instanceof Error ? error.message : 'CHAT_FAILED');
  }
  const result = runOperatorAsk({
    question,
    hits: visibleHits,
    llmDraft,
    actorAreaIds,
    actorIsAdmin: operator.role === 'admin',
  });
  const conversationId = readText(formData, 'conversationId') || null;
  const env = parseLlmClientEnv(process.env);
  const recorded = await supabase.rpc('record_operator_assistant_run', {
    p_decision: result.decision,
    p_answer: result.answerText,
    p_sources: result.sources,
    p_confidence: result.confidence,
    p_model: llmDraft ? env.LLM_CHAT_MODEL : 'rules+rag',
    p_conversation_id: conversationId,
    p_handoff_reason:
      result.decision === 'handoff'
        ? result.sources.length > 0
          ? 'low_confidence'
          : 'empty_knowledge'
        : null,
  });
  if (recorded.error || !recorded.data) {
    return { status: 'error', message: esAR.assistant.errors.failed };
  }
  const queued = await supabase.rpc('enqueue_assistant_ask', {
    p_question: question,
    p_conversation_id: conversationId,
    p_recorded_run_id: recorded.data,
  });
  if (queued.error) {
    logAssistant('ASSISTANT_ENQUEUE_FAILED');
    return { status: 'error', message: esAR.assistant.errors.failed };
  }
  return {
    status: 'ok',
    message: result.answerText,
    answerText: result.answerText,
    sources: result.sources,
    proposedAttachDocumentIds: operator.role === 'support' ? [] : result.proposedAttachDocumentIds,
  };
}

// attachAssistantDocumentAction - links a shareable file to a note or task without WhatsApp.
export async function attachAssistantDocumentAction(
  _previous: AssistantActionState,
  formData: FormData,
): Promise<AssistantActionState> {
  await requirePageRole(['admin', 'area_lead', 'operator']);
  const documentId = readText(formData, 'documentId') ?? '';
  const taskId = readText(formData, 'taskId') || null;
  const conversationId = readText(formData, 'conversationId') || null;
  if (!documentId || (!taskId && !conversationId)) {
    return { status: 'error', message: esAR.assistant.errors.attachTarget };
  }
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc('attach_shared_knowledge', {
    p_document_id: documentId,
    p_task_id: taskId,
    p_conversation_id: conversationId,
    p_target_area_id: readText(formData, 'targetAreaId') || null,
  });
  if (error) return { status: 'error', message: esAR.assistant.errors.attachFailed };
  return { status: 'ok', message: esAR.assistant.attached };
}
