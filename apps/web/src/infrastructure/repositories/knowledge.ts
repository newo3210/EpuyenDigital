import type { SupabaseClient } from '@supabase/supabase-js';

export type KnowledgeDocumentListItem = {
  id: string;
  title: string;
  sourceKind: string;
  isActive: boolean;
  indexStatus: string;
  validUntil: string | null;
  areaId: string | null;
  updatedAt: string;
  visibility: string;
  citizenUse: string;
  internalUse: string;
  shareWithAreaIds: string[];
};

export type KnowledgeListFilters = {
  areaId?: string;
  visibility?: string;
  isActive?: boolean;
  indexStatus?: string;
  includeOrgWide?: boolean;
};

export type BotRunListItem = {
  id: string;
  decision: string;
  answer: string | null;
  confidence: number | null;
  handoffReason: string | null;
  sources: unknown;
  topic: string | null;
  urgency: string | null;
  createdAt: string;
};

// listKnowledgeDocuments - catalog metadata filtered by area and policy flags.
export async function listKnowledgeDocuments(
  client: SupabaseClient,
  filters: KnowledgeListFilters = {},
): Promise<KnowledgeDocumentListItem[]> {
  const { data, error } = await client.rpc('list_knowledge_documents', {
    p_area_id: filters.areaId ?? null,
    p_visibility: filters.visibility ?? null,
    p_is_active: filters.isActive ?? null,
    p_index_status: filters.indexStatus ?? null,
    p_include_org_wide: filters.includeOrgWide ?? true,
  });
  if (error || !data) return [];
  return (data as Array<Record<string, unknown>>).map((row) => ({
    id: row.result_id as string,
    title: row.result_title as string,
    sourceKind: row.result_source_kind as string,
    isActive: Boolean(row.result_is_active),
    indexStatus: row.result_index_status as string,
    validUntil: (row.result_valid_until as string | null) ?? null,
    areaId: (row.result_area_id as string | null) ?? null,
    updatedAt: row.result_updated_at as string,
    visibility: (row.result_visibility as string) ?? 'public_guidance',
    citizenUse: (row.result_citizen_use as string) ?? 'cite_title',
    internalUse: (row.result_internal_use as string) ?? 'cite',
    shareWithAreaIds: (row.result_share_with_area_ids as string[] | null) ?? [],
  }));
}

// listBotRuns - citizen decision log for a conversation the caller can open.
export async function listBotRuns(
  client: SupabaseClient,
  conversationId: string,
): Promise<BotRunListItem[]> {
  const { data, error } = await client.rpc('list_bot_runs', {
    p_conversation_id: conversationId,
  });
  if (error || !data) return [];
  return (data as Array<Record<string, unknown>>).map((row) => ({
    id: row.result_id as string,
    decision: row.result_decision as string,
    answer: (row.result_answer as string | null) ?? null,
    confidence: row.result_confidence == null ? null : Number(row.result_confidence),
    handoffReason: (row.result_handoff_reason as string | null) ?? null,
    sources: row.result_sources,
    topic: (row.result_topic as string | null) ?? null,
    urgency: (row.result_urgency as string | null) ?? null,
    createdAt: row.result_created_at as string,
  }));
}

export async function getOrgBotPaused(client: SupabaseClient): Promise<boolean> {
  const { data } = await client.from('org_settings').select('bot_paused').maybeSingle();
  return Boolean(data?.bot_paused);
}

export type KnowledgeDocumentDetail = {
  id: string;
  title: string;
  sourceKind: string;
  storagePath: string | null;
  bodyText: string | null;
  extractedText: string | null;
  extractedPages: Array<{ page: number; text: string }>;
  manualText: string | null;
  extractionStatus: string;
  extractionError: string | null;
  indexStatus: string;
  indexError: string | null;
  areaId: string | null;
  visibility: string;
  citizenUse: string;
  internalUse: string;
  isActive: boolean;
};

export type KnowledgeCardListItem = {
  id: string;
  title: string;
  topic: string;
  audience: string;
  status: string;
  areaId: string | null;
  summary: string;
  validUntil: string | null;
  validatedAt: string | null;
};

// getKnowledgeDocument - consultation of original metadata and separate sources.
export async function getKnowledgeDocument(
  client: SupabaseClient,
  id: string,
): Promise<KnowledgeDocumentDetail | null> {
  const { data, error } = await client.rpc('get_knowledge_document', { p_id: id });
  if (error || !data || !Array.isArray(data) || data.length === 0) return null;
  const row = data[0] as Record<string, unknown>;
  const pages = Array.isArray(row.result_extracted_pages)
    ? (row.result_extracted_pages as Array<{ page: number; text: string }>)
    : [];
  return {
    id: row.result_id as string,
    title: row.result_title as string,
    sourceKind: row.result_source_kind as string,
    storagePath: (row.result_storage_path as string | null) ?? null,
    bodyText: (row.result_body_text as string | null) ?? null,
    extractedText: (row.result_extracted_text as string | null) ?? null,
    extractedPages: pages,
    manualText: (row.result_manual_text as string | null) ?? null,
    extractionStatus: (row.result_extraction_status as string) ?? 'pending',
    extractionError: (row.result_extraction_error as string | null) ?? null,
    indexStatus: row.result_index_status as string,
    indexError: (row.result_index_error as string | null) ?? null,
    areaId: (row.result_area_id as string | null) ?? null,
    visibility: (row.result_visibility as string) ?? 'public_guidance',
    citizenUse: (row.result_citizen_use as string) ?? 'cite_title',
    internalUse: (row.result_internal_use as string) ?? 'cite',
    isActive: Boolean(row.result_is_active),
  };
}

// listLeadAreaIds - areas the caller leads, used to hide publish on other areas.
export async function listLeadAreaIds(client: SupabaseClient, userId: string): Promise<string[]> {
  const { data, error } = await client
    .from('area_members')
    .select('area_id')
    .eq('user_id', userId)
    .eq('is_lead', true);
  if (error || !data) return [];
  return data.map((row) => row.area_id);
}

// listKnowledgeCards - card ladder for catalog and document consultation.
export async function listKnowledgeCards(
  client: SupabaseClient,
  documentId?: string,
): Promise<KnowledgeCardListItem[]> {
  const { data, error } = await client.rpc('list_knowledge_cards', {
    p_document_id: documentId ?? null,
  });
  if (error || !data) return [];
  return (data as Array<Record<string, unknown>>).map((row) => ({
    id: row.result_id as string,
    title: row.result_title as string,
    topic: row.result_topic as string,
    audience: row.result_audience as string,
    status: row.result_status as string,
    areaId: (row.result_area_id as string | null) ?? null,
    summary: row.result_summary as string,
    validUntil: (row.result_valid_until as string | null) ?? null,
    validatedAt: (row.result_validated_at as string | null) ?? null,
  }));
}
