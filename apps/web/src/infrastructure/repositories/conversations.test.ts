import { createSupabaseMock } from '@/test/supabase-mock';
import { listAreaThreads, listThreadMessages, THREAD_PAGE_SIZE } from './conversations';

const AREA_ID = '0b9f6c2e-3d4a-4e5f-8a9b-1c2d3e4f5a6b';
const LINE_ID = '3e1f0a2b-4c5d-4e6f-8a7b-9c0d1e2f3a4b';
const PHONE = '5492944216586';

// RPC row - list_area_threads output shape.
const threadRow = {
  line_id: LINE_ID,
  phone_normalized: PHONE,
  last_message_at: '2026-10-13T15:04:00Z',
  last_message_body: 'Hola',
  last_message_kind: 'text',
  last_message_direction: 'inbound',
  last_message_origin: 'citizen',
  last_delivery_status: null,
  push_name: 'Anita',
  citizen_name: null,
  open_step: 'full_name',
};

// Thread list - list_area_threads with 25 per page (+1 row to detect a next page).
describe('listAreaThreads', () => {
  it('calls list_area_threads for the page and maps rows', async () => {
    const mock = createSupabaseMock();
    mock.queue('rpc:list_area_threads', { data: [threadRow], error: null });

    await expect(listAreaThreads(mock.client, AREA_ID, 2)).resolves.toEqual({
      hasNextPage: false,
      threads: [
        {
          lineId: LINE_ID,
          phone: PHONE,
          lastMessageAt: '2026-10-13T15:04:00Z',
          lastMessageBody: 'Hola',
          lastMessageKind: 'text',
          lastMessageDirection: 'inbound',
          lastMessageOrigin: 'citizen',
          lastDeliveryStatus: null,
          pushName: 'Anita',
          citizenName: null,
          openStep: 'full_name',
        },
      ],
    });
    expect(mock.callsFor('rpc:list_area_threads')).toEqual([
      { method: 'rpc', args: [{ p_area_id: AREA_ID, p_limit: THREAD_PAGE_SIZE + 1, p_offset: THREAD_PAGE_SIZE }] },
    ]);
  });

  it('reports a next page and trims the extra row', async () => {
    const mock = createSupabaseMock();
    const rows = Array.from({ length: THREAD_PAGE_SIZE + 1 }, (_, index) => ({
      ...threadRow,
      phone_normalized: `54929440000${String(index).padStart(2, '0')}`,
    }));
    mock.queue('rpc:list_area_threads', { data: rows, error: null });

    const result = await listAreaThreads(mock.client, AREA_ID, 1);
    expect(result.hasNextPage).toBe(true);
    expect(result.threads).toHaveLength(THREAD_PAGE_SIZE);
  });

  it('throws conversations.read_failed on error', async () => {
    const mock = createSupabaseMock();
    mock.queue('rpc:list_area_threads', { data: null, error: { message: 'boom' } });
    await expect(listAreaThreads(mock.client, AREA_ID, 1)).rejects.toMatchObject({ code: 'conversations.read_failed' });
  });
});

// Thread messages - explicit column list (never `raw`), area + line + phone, chronological, capped.
describe('listThreadMessages', () => {
  const row = {
    id: 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d',
    direction: 'outbound',
    kind: 'text',
    body: 'Hola, soy el bot',
    storage_path: null,
    latitude: null,
    longitude: null,
    delivery_status: 'simulated',
    origin: 'bot',
    error_code: null,
    created_at: '2026-10-13T15:05:00Z',
  };

  it('selects explicit columns without raw and maps rows', async () => {
    const mock = createSupabaseMock();
    mock.queue('messages', { data: [row], error: null });

    await expect(listThreadMessages(mock.client, { areaId: AREA_ID, lineId: LINE_ID, phone: PHONE })).resolves.toEqual({
      truncated: false,
      messages: [
        {
          id: row.id,
          direction: 'outbound',
          kind: 'text',
          body: 'Hola, soy el bot',
          storagePath: null,
          latitude: null,
          longitude: null,
          deliveryStatus: 'simulated',
          origin: 'bot',
          errorCode: null,
          createdAt: '2026-10-13T15:05:00Z',
        },
      ],
    });

    const calls = mock.callsFor('messages');
    const select = calls.find((call) => call.method === 'select');
    expect(select?.args[0]).toBe(
      'id, direction, kind, body, storage_path, latitude, longitude, delivery_status, origin, error_code, created_at',
    );
    expect(String(select?.args[0])).not.toMatch(/\braw\b|\*/);
    expect(calls).toEqual([
      select,
      { method: 'eq', args: ['area_id', AREA_ID] },
      { method: 'eq', args: ['line_id', LINE_ID] },
      { method: 'eq', args: ['phone_normalized', PHONE] },
      { method: 'order', args: ['created_at', { ascending: false }] },
      { method: 'limit', args: [501] },
    ]);
  });

  it('returns the newest 500 in chronological order and flags truncation', async () => {
    const mock = createSupabaseMock();
    const rows = Array.from({ length: 501 }, (_, index) => ({
      ...row,
      id: `id-${index}`,
      created_at: new Date(Date.UTC(2026, 9, 13, 15, 0, 0) - index * 1000).toISOString(),
    }));
    mock.queue('messages', { data: rows, error: null });

    const result = await listThreadMessages(mock.client, { areaId: AREA_ID, lineId: LINE_ID, phone: PHONE });
    expect(result.truncated).toBe(true);
    expect(result.messages).toHaveLength(500);
    expect(result.messages[0]?.id).toBe('id-499');
    expect(result.messages.at(-1)?.id).toBe('id-0');
  });

  it('throws conversations.read_failed on error', async () => {
    const mock = createSupabaseMock();
    mock.queue('messages', { data: null, error: { message: 'permission denied for column raw' } });
    await expect(
      listThreadMessages(mock.client, { areaId: AREA_ID, lineId: LINE_ID, phone: PHONE }),
    ).rejects.toMatchObject({ code: 'conversations.read_failed' });
  });
});
