import { describe, expect, it } from 'vitest';
import type { InboundMessage } from '@/features/whatsapp-inbound/ingest-event';
import { createSupabaseMock } from '@/test/supabase-mock';
import { createSupabaseInboundStore } from './inbound';

// Fixtures - one inbound citizen text on the Inspectoría line.
const LINE_ID = '00000000-0000-4000-8000-000000000002';
const ORG_ID = '00000000-0000-4000-8000-000000000001';
const AREA_ID = '00000000-0000-4000-8000-000000000003';
const MESSAGE_ID = '00000000-0000-4000-8000-0000000000a1';

const message: InboundMessage = {
  orgId: ORG_ID,
  areaId: AREA_ID,
  lineId: LINE_ID,
  externalId: '3EB0A1B2C3D4E5F60001',
  direction: 'inbound',
  origin: 'citizen',
  deliveryStatus: null,
  phoneNormalized: '5492944000001',
  kind: 'text',
  body: 'hola',
  mediaUrl: null,
  mediaMime: null,
  latitude: null,
  longitude: null,
  pushName: 'Vecina Prueba',
  raw: { event: 'messages.upsert' },
};

// Persist - idempotent upsert on (line_id, external_id) with area, origin and push name columns.
describe('SupabaseInboundStore.persistMessage', () => {
  it('upserts the snake_case row and reports inserted', async () => {
    const mock = createSupabaseMock();
    mock.queue('messages', { data: { id: MESSAGE_ID }, error: null });

    await expect(createSupabaseInboundStore(mock.client).persistMessage(message)).resolves.toEqual({
      status: 'inserted',
      messageId: MESSAGE_ID,
    });
    expect(mock.callsFor('messages')).toEqual([
      {
        method: 'upsert',
        args: [
          {
            org_id: ORG_ID,
            area_id: AREA_ID,
            line_id: LINE_ID,
            external_id: '3EB0A1B2C3D4E5F60001',
            direction: 'inbound',
            origin: 'citizen',
            delivery_status: null,
            phone_normalized: '5492944000001',
            kind: 'text',
            body: 'hola',
            media_url: null,
            media_mime: null,
            latitude: null,
            longitude: null,
            push_name: 'Vecina Prueba',
            raw: { event: 'messages.upsert' },
          },
          { onConflict: 'line_id,external_id', ignoreDuplicates: true },
        ],
      },
      { method: 'select', args: ['id'] },
      { method: 'maybeSingle', args: [] },
    ]);
  });

  it('reports duplicate with the existing id when the upsert ignored the row', async () => {
    const mock = createSupabaseMock();
    mock.queue('messages', { data: null, error: null }, { data: { id: MESSAGE_ID }, error: null });

    await expect(createSupabaseInboundStore(mock.client).persistMessage(message)).resolves.toEqual({
      status: 'duplicate',
      messageId: MESSAGE_ID,
    });
  });

  it('throws inbound.write_failed when the upsert errors', async () => {
    const mock = createSupabaseMock();
    mock.queue('messages', { data: null, error: { message: 'denied' } });

    await expect(createSupabaseInboundStore(mock.client).persistMessage(message)).rejects.toMatchObject({
      code: 'inbound.write_failed',
    });
  });
});

// Enqueue - process_inbound job row tagged with org and area.
describe('SupabaseInboundStore.enqueueProcessInbound', () => {
  it('inserts a pending process_inbound job with the contract payload', async () => {
    const mock = createSupabaseMock();
    mock.queue('jobs', { data: null, error: null });

    await createSupabaseInboundStore(mock.client).enqueueProcessInbound({
      messageId: MESSAGE_ID,
      lineId: LINE_ID,
      orgId: ORG_ID,
      areaId: AREA_ID,
    });

    expect(mock.callsFor('jobs')).toEqual([
      {
        method: 'insert',
        args: [
          {
            org_id: ORG_ID,
            area_id: AREA_ID,
            job_type: 'process_inbound',
            status: 'pending',
            payload: { type: 'process_inbound', messageId: MESSAGE_ID, lineId: LINE_ID, orgId: ORG_ID },
          },
        ],
      },
    ]);
  });

  it('throws inbound.write_failed when the insert errors', async () => {
    const mock = createSupabaseMock();
    mock.queue('jobs', { data: null, error: { message: 'denied' } });

    await expect(
      createSupabaseInboundStore(mock.client).enqueueProcessInbound({
        messageId: MESSAGE_ID,
        lineId: LINE_ID,
        orgId: ORG_ID,
        areaId: AREA_ID,
      }),
    ).rejects.toMatchObject({ code: 'inbound.write_failed' });
  });
});

// Line delegation - stamps and secret consumption go through the lines repository RPCs.
describe('SupabaseInboundStore line operations', () => {
  it('delegates stamp and consume to the database functions', async () => {
    const mock = createSupabaseMock();
    const store = createSupabaseInboundStore(mock.client);

    await store.stampWebhook(LINE_ID, { accepted: false, code: 'UNAUTHORIZED' });
    await store.consumePreviousSecret(LINE_ID);

    expect(mock.callsFor('rpc:stamp_webhook')).toHaveLength(1);
    expect(mock.callsFor('rpc:consume_previous_secret')).toHaveLength(1);
  });
});
