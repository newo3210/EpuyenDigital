'use server';

import {
  OPERATOR_DRAFT_SYSTEM_PROMPT,
  buildDraftUserPrompt,
  parseBotDraftLlmOutput,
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

// Optional panel LLM - same OpenAI-compatible endpoint as the worker, skipped when unset.
async function draftWithConfiguredModel(question: string, hits: AudienceKnowledgeHit[]) {
  const baseUrl = process.env.LLM_CHAT_BASE_URL;
  const apiKey = process.env.LLM_CHAT_API_KEY;
  if (!baseUrl || !apiKey || hits.length === 0) return null;
  const response = await fetch(`${baseUrl.replace(/\/$/, '')}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: process.env.LLM_CHAT_MODEL || 'gpt-4o-mini',
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: OPERATOR_DRAFT_SYSTEM_PROMPT },
        { role: 'user', content: buildDraftUserPrompt(question, hits) },
      ],
    }),
  });
  if (!response.ok) return null;
  const json = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
  return parseBotDraftLlmOutput(json.choices?.[0]?.message?.content ?? '');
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
  const { data, error } = await supabase.rpc('operator_search_knowledge', {
    p_query: question,
    p_limit: 5,
  });
  if (error) return { status: 'error', message: esAR.assistant.errors.failed };
  const { data: memberships } = await supabase
    .from('area_members')
    .select('area_id')
    .eq('user_id', operator.id);
  const actorAreaIds = (memberships ?? []).map((row) => row.area_id);
  const hits: AudienceKnowledgeHit[] = (data ?? []).map((row) => ({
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
  let llmDraft = null;
  try {
    llmDraft = await draftWithConfiguredModel(question, hits);
  } catch {
    llmDraft = null;
  }
  const result = runOperatorAsk({
    question,
    hits,
    llmDraft,
    actorAreaIds,
    actorIsAdmin: operator.role === 'admin',
  });
  const conversationId = readText(formData, 'conversationId') || null;
  await supabase.rpc('record_operator_assistant_run', {
    p_decision: result.decision,
    p_answer: result.answerText,
    p_sources: result.sources,
    p_confidence: result.confidence,
    p_model: llmDraft ? process.env.LLM_CHAT_MODEL || 'chat' : 'rules+rag',
    p_conversation_id: conversationId,
    p_handoff_reason:
      result.decision === 'handoff'
        ? result.sources.length > 0
          ? 'low_confidence'
          : 'empty_knowledge'
        : null,
  });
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
