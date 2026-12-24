'use server';

import { revalidatePath } from 'next/cache';
import { knowledgeCardWriteSchema, knowledgePolicySchema, type Json } from '@epuyen/shared';
import { requirePageRole } from '@/features/auth/server';
import { esAR } from '@/i18n/es-AR';
import { createAdminSupabase } from '@/infrastructure/supabase/admin';
import { createServerSupabase } from '@/infrastructure/supabase/server';

export type KnowledgeActionState = {
  status?: 'ok' | 'error';
  message?: string;
};

function readText(formData: FormData, key: string): string | undefined {
  const value = formData.get(key);
  return typeof value === 'string' ? value : undefined;
}

function readShares(formData: FormData): string[] {
  return formData
    .getAll('shareAreaId')
    .filter((value): value is string => typeof value === 'string' && value.length > 0);
}

// upsertKnowledgeDocumentAction - admin or area lead registers text or a PDF and enqueues indexing.
export async function upsertKnowledgeDocumentAction(
  _previous: KnowledgeActionState,
  formData: FormData,
): Promise<KnowledgeActionState> {
  const operator = await requirePageRole(['admin', 'area_lead']);
  const title = readText(formData, 'title')?.trim() ?? '';
  const bodyText = readText(formData, 'bodyText')?.trim() ?? '';
  const id = readText(formData, 'id') || undefined;
  const areaId = readText(formData, 'areaId') || null;
  const sourceKind = readText(formData, 'sourceKind') || 'text';
  const policy = knowledgePolicySchema.safeParse({
    visibility: readText(formData, 'visibility') || 'public_guidance',
    citizenUse: readText(formData, 'citizenUse') || 'cite_title',
    internalUse: readText(formData, 'internalUse') || 'cite',
    areaId,
    shareWithAreaIds: readShares(formData),
  });
  if (!policy.success) {
    return { status: 'error', message: esAR.knowledge.errors.invalidPolicy };
  }
  const file = formData.get('file');
  let storagePath: string | null = null;
  let resolvedKind = sourceKind;
  if (file instanceof File && file.size > 0) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const safeName = file.name.replace(/[^\w.\-]+/g, '_').slice(0, 80);
    storagePath = `${operator.orgId}/${crypto.randomUUID()}-${safeName}`;
    const admin = createAdminSupabase();
    const { error: uploadError } = await admin.storage.from('knowledge-docs').upload(storagePath, bytes, {
      contentType: file.type || 'application/octet-stream',
      upsert: false,
    });
    if (uploadError) return { status: 'error', message: esAR.knowledge.errors.saveFailed };
    resolvedKind = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf') ? 'pdf' : 'text';
  }
  if (title.length < 2 || (bodyText.length < 2 && !storagePath)) {
    return { status: 'error', message: esAR.knowledge.errors.required };
  }
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc('upsert_knowledge_document', {
    p_id: id ?? null,
    p_title: title,
    p_source_kind: resolvedKind,
    p_body_text: bodyText || null,
    p_storage_path: storagePath,
    p_area_id: policy.data.areaId,
    p_is_active: true,
    p_valid_until: null,
    p_visibility: policy.data.visibility,
    p_citizen_use: policy.data.citizenUse,
    p_internal_use: policy.data.internalUse,
    p_share_with_area_ids: policy.data.shareWithAreaIds,
  });
  if (error) {
    const invalid = error.message.includes('INVALID_FIELD') || error.message.includes('23514');
    return {
      status: 'error',
      message: invalid ? esAR.knowledge.errors.invalidPolicy : esAR.knowledge.errors.saveFailed,
    };
  }
  revalidatePath('/settings/knowledge');
  return { status: 'ok', message: esAR.knowledge.saved };
}

// setKnowledgeDocumentActiveAction - activate or deactivate a document for retrieval.
export async function setKnowledgeDocumentActiveAction(
  _previous: KnowledgeActionState,
  formData: FormData,
): Promise<KnowledgeActionState> {
  await requirePageRole(['admin', 'area_lead']);
  const id = readText(formData, 'id') ?? '';
  const active = readText(formData, 'active') === 'true';
  if (!id) return { status: 'error', message: esAR.knowledge.errors.saveFailed };
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc('set_knowledge_document_active', {
    p_id: id,
    p_is_active: active,
  });
  if (error) return { status: 'error', message: esAR.knowledge.errors.saveFailed };
  revalidatePath('/settings/knowledge');
  return { status: 'ok', message: active ? esAR.knowledge.activated : esAR.knowledge.deactivated };
}

// reindexKnowledgeDocumentAction - re-enqueue indexing for an existing document.
export async function reindexKnowledgeDocumentAction(
  _previous: KnowledgeActionState,
  formData: FormData,
): Promise<KnowledgeActionState> {
  await requirePageRole(['admin', 'area_lead']);
  const id = readText(formData, 'id') ?? '';
  if (!id) return { status: 'error', message: esAR.knowledge.errors.saveFailed };
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc('reindex_knowledge_document', { p_id: id });
  if (error) return { status: 'error', message: esAR.knowledge.errors.saveFailed };
  revalidatePath('/settings/knowledge');
  return { status: 'ok', message: esAR.knowledge.reindexQueued };
}

// setOrgBotPausedAction - global mesa bot pause. Administrators only.
export async function setOrgBotPausedAction(
  _previous: KnowledgeActionState,
  formData: FormData,
): Promise<KnowledgeActionState> {
  await requirePageRole(['admin']);
  const paused = readText(formData, 'paused') === 'true';
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc('set_org_bot_paused', { p_paused: paused });
  if (error) return { status: 'error', message: esAR.knowledge.errors.saveFailed };
  revalidatePath('/settings/knowledge');
  return {
    status: 'ok',
    message: paused ? esAR.knowledge.botPaused : esAR.knowledge.botResumed,
  };
}

function actionError(error: { message: string } | null): KnowledgeActionState {
  if (!error) return { status: 'ok' };
  if (error.message.includes('FORBIDDEN')) {
    return { status: 'error', message: esAR.knowledge.errors.forbidden };
  }
  if (error.message.includes('SOURCE_NOT_REVIEWABLE')) {
    return { status: 'error', message: esAR.knowledge.errors.sourceNotReviewable };
  }
  return { status: 'error', message: esAR.knowledge.errors.saveFailed };
}

// saveKnowledgeManualTextAction - stores a transcription beside the original.
export async function saveKnowledgeManualTextAction(
  _previous: KnowledgeActionState,
  formData: FormData,
): Promise<KnowledgeActionState> {
  await requirePageRole(['admin', 'area_lead']);
  const id = readText(formData, 'id') ?? '';
  const manualText = readText(formData, 'manualText')?.trim() ?? '';
  if (!id || manualText.length < 2) return { status: 'error', message: esAR.knowledge.errors.required };
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc('save_knowledge_manual_text', {
    p_id: id,
    p_manual_text: manualText,
  });
  if (error) return actionError(error);
  revalidatePath('/settings/knowledge');
  revalidatePath(`/settings/knowledge/${id}`);
  return { status: 'ok', message: esAR.knowledge.manualSaved };
}

// upsertKnowledgeCardAction - creates or corrects a draft card. Status stays in SQL.
export async function upsertKnowledgeCardAction(
  _previous: KnowledgeActionState,
  formData: FormData,
): Promise<KnowledgeActionState> {
  await requirePageRole(['admin', 'area_lead']);
  const documentId = readText(formData, 'documentId') ?? '';
  const pageRaw = readText(formData, 'page');
  const parsed = knowledgeCardWriteSchema.safeParse({
    id: readText(formData, 'id') || null,
    areaId: readText(formData, 'areaId') || null,
    title: readText(formData, 'title') ?? '',
    topic: readText(formData, 'topic') ?? '',
    audience: readText(formData, 'audience') || 'citizen',
    summary: readText(formData, 'summary') ?? '',
    structured: {},
    validUntil: null,
    sources: [
      {
        documentId,
        page: pageRaw ? Number(pageRaw) : null,
        section: readText(formData, 'section') || null,
      },
    ],
  });
  if (!parsed.success) return { status: 'error', message: esAR.knowledge.errors.required };
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc('upsert_knowledge_card', {
    p_id: parsed.data.id,
    p_area_id: parsed.data.areaId,
    p_title: parsed.data.title,
    p_topic: parsed.data.topic,
    p_audience: parsed.data.audience,
    p_summary: parsed.data.summary,
    p_structured: parsed.data.structured as Json,
    p_valid_until: parsed.data.validUntil,
    p_sources: parsed.data.sources as Json,
  });
  if (error) return actionError(error);
  revalidatePath('/settings/knowledge');
  revalidatePath(`/settings/knowledge/${documentId}`);
  return { status: 'ok', message: esAR.knowledge.cardSaved };
}

// submitKnowledgeCardReviewAction - draft to in_review through the SQL transition.
export async function submitKnowledgeCardReviewAction(
  _previous: KnowledgeActionState,
  formData: FormData,
): Promise<KnowledgeActionState> {
  await requirePageRole(['admin', 'area_lead']);
  const id = readText(formData, 'id') ?? '';
  const documentId = readText(formData, 'documentId') ?? '';
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc('set_knowledge_card_status', {
    p_id: id,
    p_expected: 'draft',
    p_next: 'in_review',
    p_note: 'submitted',
  });
  if (error) return actionError(error);
  revalidatePath(`/settings/knowledge/${documentId}`);
  return { status: 'ok', message: esAR.knowledge.cardInReview };
}

// publishKnowledgeCardAction - admin or owning area lead. Operators are rejected in SQL.
export async function publishKnowledgeCardAction(
  _previous: KnowledgeActionState,
  formData: FormData,
): Promise<KnowledgeActionState> {
  await requirePageRole(['admin', 'area_lead']);
  const id = readText(formData, 'id') ?? '';
  const documentId = readText(formData, 'documentId') ?? '';
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc('publish_knowledge_card', { p_id: id });
  if (error) return actionError(error);
  revalidatePath(`/settings/knowledge/${documentId}`);
  return { status: 'ok', message: esAR.knowledge.cardPublished };
}
