import type { Json } from '@epuyen/shared';
import type {
  InboundMessage,
  InboundStore,
  PersistResult,
  ProcessInboundJob,
} from '@/features/whatsapp-inbound/ingest-event';
import { RepositoryError, type DbClient } from './errors';
import { consumePreviousSecret, findLineByInstance, stampWebhook } from './lines';

// Supabase inbound store - service-role adapter of the webhook store port

// findMessageId - existing row id for a (line, external id) pair; null when absent.
async function findMessageId(client: DbClient, lineId: string, externalId: string): Promise<string | null> {
  const { data, error } = await client
    .from('messages')
    .select('id')
    .eq('line_id', lineId)
    .eq('external_id', externalId)
    .maybeSingle();
  if (error) throw new RepositoryError('inbound.read_failed', error.message);
  return data?.id ?? null;
}

// persistMessage - idempotent upsert on (line_id, external_id); duplicates resolve to the stored id.
async function persistMessage(client: DbClient, message: InboundMessage): Promise<PersistResult> {
  const { data, error } = await client
    .from('messages')
    .upsert(
      {
        org_id: message.orgId,
        area_id: message.areaId,
        line_id: message.lineId,
        external_id: message.externalId,
        direction: message.direction,
        origin: message.origin,
        delivery_status: message.deliveryStatus,
        phone_normalized: message.phoneNormalized,
        kind: message.kind,
        body: message.body,
        media_url: message.mediaUrl,
        media_mime: message.mediaMime,
        latitude: message.latitude,
        longitude: message.longitude,
        push_name: message.pushName,
        raw: message.raw as Json,
      },
      { onConflict: 'line_id,external_id', ignoreDuplicates: true },
    )
    .select('id')
    .maybeSingle();
  if (error) throw new RepositoryError('inbound.write_failed', error.message);
  if (data?.id) return { status: 'inserted', messageId: data.id };

  const existingId = await findMessageId(client, message.lineId, message.externalId);
  if (!existingId) throw new RepositoryError('inbound.write_failed', 'upsert returned no row and none exists');
  return { status: 'duplicate', messageId: existingId };
}

// enqueueProcessInbound - pending job row tagged with org and area; payload follows the shared job contract.
async function enqueueProcessInbound(client: DbClient, job: ProcessInboundJob): Promise<void> {
  const { error } = await client.from('jobs').insert({
    org_id: job.orgId,
    area_id: job.areaId,
    job_type: 'process_inbound',
    status: 'pending',
    payload: { type: 'process_inbound', messageId: job.messageId, lineId: job.lineId, orgId: job.orgId },
  });
  if (error) throw new RepositoryError('inbound.write_failed', error.message);
}

// createSupabaseInboundStore - binds the repository functions to one (admin) client.
export function createSupabaseInboundStore(client: DbClient): InboundStore {
  return {
    findLineByInstance: (instance) => findLineByInstance(client, instance),
    stampWebhook: async (lineId, stamp) => {
      await stampWebhook(client, lineId, stamp);
    },
    consumePreviousSecret: (lineId) => consumePreviousSecret(client, lineId),
    persistMessage: (message) => persistMessage(client, message),
    enqueueProcessInbound: (job) => enqueueProcessInbound(client, job),
  };
}
