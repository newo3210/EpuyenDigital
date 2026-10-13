import { RepositoryError, type DbClient } from './errors';

// Page sizes - 25 threads per page (spec); thread view capped at the newest 500 messages.
export const THREAD_PAGE_SIZE = 25;
export const THREAD_MESSAGE_LIMIT = 500;

// Thread summary - one (line, phone) with its last message, names and open registration step.
export type AreaThread = {
  lineId: string;
  phone: string;
  lastMessageAt: string;
  lastMessageBody: string | null;
  lastMessageKind: string;
  lastMessageDirection: string;
  lastMessageOrigin: string | null;
  lastDeliveryStatus: string | null;
  pushName: string | null;
  citizenName: string | null;
  openStep: string | null;
};

// Thread message - panel columns only (`raw` has no column grant and is never selected).
export type ThreadMessage = {
  id: string;
  direction: string;
  kind: string;
  body: string | null;
  storagePath: string | null;
  latitude: number | null;
  longitude: number | null;
  deliveryStatus: string | null;
  origin: string | null;
  errorCode: string | null;
  createdAt: string;
};

const MESSAGE_COLUMNS =
  'id, direction, kind, body, storage_path, latitude, longitude, delivery_status, origin, error_code, created_at';

// listAreaThreads - list_area_threads (invoker, RLS) for a 1-based page; one extra row detects a next page.
export async function listAreaThreads(
  client: DbClient,
  areaId: string,
  page: number,
): Promise<{ threads: AreaThread[]; hasNextPage: boolean }> {
  const { data, error } = await client.rpc('list_area_threads', {
    p_area_id: areaId,
    p_limit: THREAD_PAGE_SIZE + 1,
    p_offset: (page - 1) * THREAD_PAGE_SIZE,
  });
  if (error) throw new RepositoryError('conversations.read_failed', error.message);

  const rows = data ?? [];
  return {
    hasNextPage: rows.length > THREAD_PAGE_SIZE,
    threads: rows.slice(0, THREAD_PAGE_SIZE).map((row) => ({
      lineId: row.line_id,
      phone: row.phone_normalized,
      lastMessageAt: row.last_message_at,
      lastMessageBody: row.last_message_body,
      lastMessageKind: row.last_message_kind,
      lastMessageDirection: row.last_message_direction,
      lastMessageOrigin: row.last_message_origin,
      lastDeliveryStatus: row.last_delivery_status,
      pushName: row.push_name,
      citizenName: row.citizen_name,
      openStep: row.open_step,
    })),
  };
}

// listThreadMessages - newest 500 messages of one (line, phone) in the area, returned oldest first.
export async function listThreadMessages(
  client: DbClient,
  ref: { areaId: string; lineId: string; phone: string },
): Promise<{ messages: ThreadMessage[]; truncated: boolean }> {
  const { data, error } = await client
    .from('messages')
    .select(MESSAGE_COLUMNS)
    .eq('area_id', ref.areaId)
    .eq('line_id', ref.lineId)
    .eq('phone_normalized', ref.phone)
    .order('created_at', { ascending: false })
    .limit(THREAD_MESSAGE_LIMIT + 1);
  if (error) throw new RepositoryError('conversations.read_failed', error.message);

  const rows = data ?? [];
  return {
    truncated: rows.length > THREAD_MESSAGE_LIMIT,
    messages: rows
      .slice(0, THREAD_MESSAGE_LIMIT)
      .reverse()
      .map((row) => ({
        id: row.id,
        direction: row.direction,
        kind: row.kind,
        body: row.body,
        storagePath: row.storage_path,
        latitude: row.latitude,
        longitude: row.longitude,
        deliveryStatus: row.delivery_status,
        origin: row.origin,
        errorCode: row.error_code,
        createdAt: row.created_at,
      })),
  };
}
