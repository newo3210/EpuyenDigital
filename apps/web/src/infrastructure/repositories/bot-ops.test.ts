import { createSupabaseMock } from '@/test/supabase-mock';
import {
  BOT_EVENTS_LIMIT,
  FAILED_JOBS_PAGE_SIZE,
  getAreaBotHealth,
  getLatestHeartbeat,
  getSendSettings,
  isAreaLead,
  listAreaLineStatus,
  listFailedJobs,
  listRecentBotEvents,
  resetRegistrationSession,
  retryFailedJob,
  rotateLineWebhookSecret,
  setBotSendMode,
} from './bot-ops';

const AREA_ID = '0b9f6c2e-3d4a-4e5f-8a9b-1c2d3e4f5a6b';
const ORG_ID = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';
const LINE_ID = '3e1f0a2b-4c5d-4e6f-8a7b-9c0d1e2f3a4b';
const JOB_ID = '7d8e9f0a-1b2c-4d3e-8f4a-5b6c7d8e9f0a';
const UPDATED_AT = '2026-10-13T15:04:05.123456+00:00';

// Every select string recorded for a table - used to assert explicit columns.
const selectsFor = (mock: ReturnType<typeof createSupabaseMock>, table: string) =>
  mock
    .callsFor(table)
    .filter((call) => call.method === 'select')
    .map((call) => String(call.args[0]));

// Health read model - area_bot_health parsed into camelCase.
describe('getAreaBotHealth', () => {
  it('calls area_bot_health for the area and parses the jsonb', async () => {
    const mock = createSupabaseMock();
    mock.queue('rpc:area_bot_health', {
      data: { jobs: { pending: 1, processing: 0, failed: 2 }, sessions_by_step: {}, stuck_sessions: [] },
      error: null,
    });

    await expect(getAreaBotHealth(mock.client, AREA_ID)).resolves.toEqual({
      jobs: { pending: 1, processing: 0, failed: 2 },
      sessionsByStep: {},
      stuckSessions: [],
    });
    expect(mock.callsFor('rpc:area_bot_health')).toEqual([{ method: 'rpc', args: [{ p_area_id: AREA_ID }] }]);
  });

  it('throws a stable code on an unexpected shape', async () => {
    const mock = createSupabaseMock();
    mock.queue('rpc:area_bot_health', { data: { jobs: 'x' }, error: null });

    await expect(getAreaBotHealth(mock.client, AREA_ID)).rejects.toMatchObject({ code: 'bot_ops.health_invalid' });
  });
});

// Line status - connection and webhook stamps; never the secrets table.
describe('listAreaLineStatus', () => {
  it('reads the lines of the area with explicit columns', async () => {
    const mock = createSupabaseMock();
    mock.queue('whatsapp_lines', {
      data: [
        {
          id: LINE_ID,
          name: 'Inspectoría',
          display_phone: '+5492944216586',
          connection_state: 'connected',
          connection_checked_at: UPDATED_AT,
          last_webhook_at: UPDATED_AT,
          last_webhook_rejected_at: null,
          last_webhook_rejected_code: null,
        },
      ],
      error: null,
    });

    await expect(listAreaLineStatus(mock.client, AREA_ID)).resolves.toEqual([
      {
        id: LINE_ID,
        name: 'Inspectoría',
        displayPhone: '+5492944216586',
        connectionState: 'connected',
        connectionCheckedAt: UPDATED_AT,
        lastWebhookAt: UPDATED_AT,
        lastWebhookRejectedAt: null,
        lastWebhookRejectedCode: null,
      },
    ]);
    expect(selectsFor(mock, 'whatsapp_lines')[0]).not.toContain('*');
    expect(mock.callsFor('whatsapp_lines')).toContainEqual({ method: 'eq', args: ['area_id', AREA_ID] });
    expect(mock.callsFor('whatsapp_line_secrets')).toEqual([]);
  });
});

// Heartbeat - newest worker of the org.
describe('getLatestHeartbeat', () => {
  it('returns the newest last_seen_at of the org or null', async () => {
    const mock = createSupabaseMock();
    mock.queue('worker_heartbeats', { data: { last_seen_at: UPDATED_AT }, error: null });
    mock.queue('worker_heartbeats', { data: null, error: null });

    await expect(getLatestHeartbeat(mock.client, ORG_ID)).resolves.toBe(UPDATED_AT);
    await expect(getLatestHeartbeat(mock.client, ORG_ID)).resolves.toBeNull();
    expect(mock.callsFor('worker_heartbeats')).toEqual(
      expect.arrayContaining([
        { method: 'eq', args: ['org_id', ORG_ID] },
        { method: 'order', args: ['last_seen_at', { ascending: false }] },
        { method: 'limit', args: [1] },
      ]),
    );
  });
});

// Send settings - mode, allowlist size (not the phones) and the optimistic-lock timestamp.
describe('getSendSettings', () => {
  it('maps the org settings row', async () => {
    const mock = createSupabaseMock();
    mock.queue('org_settings', {
      data: { send_mode: 'allowlist', allowlist_phones: ['5492944000001', '5492944000002'], updated_at: UPDATED_AT },
      error: null,
    });

    await expect(getSendSettings(mock.client, ORG_ID)).resolves.toEqual({
      sendMode: 'allowlist',
      allowlistSize: 2,
      updatedAt: UPDATED_AT,
    });
  });

  it('returns null when the org has no settings row', async () => {
    const mock = createSupabaseMock();
    mock.queue('org_settings', { data: null, error: null });

    await expect(getSendSettings(mock.client, ORG_ID)).resolves.toBeNull();
  });
});

// Failed jobs - newest first, 25 per page (+1 look-ahead), never the payload column.
describe('listFailedJobs', () => {
  it('lists failed jobs of the area without payload', async () => {
    const mock = createSupabaseMock();
    mock.queue('jobs', {
      data: [
        {
          id: JOB_ID,
          job_type: 'download_media',
          attempts: 5,
          max_attempts: 5,
          error: 'EVOLUTION_HTTP_500',
          created_at: '2026-10-13T14:00:00Z',
          updated_at: '2026-10-13T14:10:00Z',
        },
      ],
      error: null,
    });

    await expect(listFailedJobs(mock.client, AREA_ID, 2)).resolves.toEqual({
      hasNextPage: false,
      jobs: [
        {
          id: JOB_ID,
          jobType: 'download_media',
          attempts: 5,
          maxAttempts: 5,
          error: 'EVOLUTION_HTTP_500',
          createdAt: '2026-10-13T14:00:00Z',
          lastAttemptAt: '2026-10-13T14:10:00Z',
        },
      ],
    });
    const [columns] = selectsFor(mock, 'jobs');
    expect(columns).not.toContain('payload');
    expect(columns).not.toContain('*');
    expect(mock.callsFor('jobs')).toEqual(
      expect.arrayContaining([
        { method: 'eq', args: ['area_id', AREA_ID] },
        { method: 'eq', args: ['status', 'failed'] },
        { method: 'order', args: ['created_at', { ascending: false }] },
        { method: 'range', args: [FAILED_JOBS_PAGE_SIZE, FAILED_JOBS_PAGE_SIZE * 2] },
      ]),
    );
  });

  it('detects a next page from the look-ahead row', async () => {
    const mock = createSupabaseMock();
    const row = {
      id: JOB_ID,
      job_type: 'send_outbound',
      attempts: 5,
      max_attempts: 5,
      error: null,
      created_at: '2026-10-13T14:00:00Z',
      updated_at: '2026-10-13T14:10:00Z',
    };
    mock.queue('jobs', { data: Array.from({ length: FAILED_JOBS_PAGE_SIZE + 1 }, () => row), error: null });

    const result = await listFailedJobs(mock.client, AREA_ID, 1);
    expect(result.hasNextPage).toBe(true);
    expect(result.jobs).toHaveLength(FAILED_JOBS_PAGE_SIZE);
  });
});

// Events - latest 20 of the area plus org-wide ones (send mode), with the actor name.
describe('listRecentBotEvents', () => {
  it('reads the latest events for the area and the org', async () => {
    const mock = createSupabaseMock();
    mock.queue('bot_config_events', {
      data: [
        {
          id: JOB_ID,
          event_type: 'send_mode_changed',
          details: { from: 'production', to: 'dry_run' },
          created_at: UPDATED_AT,
          actor: { full_name: 'Ana Admin' },
        },
      ],
      error: null,
    });

    await expect(listRecentBotEvents(mock.client, AREA_ID)).resolves.toEqual([
      {
        id: JOB_ID,
        eventType: 'send_mode_changed',
        details: { from: 'production', to: 'dry_run' },
        createdAt: UPDATED_AT,
        actorName: 'Ana Admin',
      },
    ]);
    expect(BOT_EVENTS_LIMIT).toBe(20);
    expect(mock.callsFor('bot_config_events')).toEqual(
      expect.arrayContaining([
        { method: 'or', args: [`area_id.eq.${AREA_ID},area_id.is.null`] },
        { method: 'order', args: ['created_at', { ascending: false }] },
        { method: 'limit', args: [BOT_EVENTS_LIMIT] },
      ]),
    );
  });
});

// Lead check - is_area_lead RPC under the user session.
describe('isAreaLead', () => {
  it('returns the RPC boolean', async () => {
    const mock = createSupabaseMock();
    mock.queue('rpc:is_area_lead', { data: true, error: null });

    await expect(isAreaLead(mock.client, AREA_ID)).resolves.toBe(true);
    expect(mock.callsFor('rpc:is_area_lead')).toEqual([{ method: 'rpc', args: [{ p_area_id: AREA_ID }] }]);
  });
});

// Panel RPCs - D5 functions; P0001 codes become RepositoryError codes, anything else is generic.
describe('panel RPCs', () => {
  it('sets the send mode with the expected timestamp (null when no row exists)', async () => {
    const mock = createSupabaseMock();
    mock.queue('rpc:set_bot_send_mode', { data: UPDATED_AT, error: null });
    mock.queue('rpc:set_bot_send_mode', { data: UPDATED_AT, error: null });

    await setBotSendMode(mock.client, 'dry_run', UPDATED_AT);
    await setBotSendMode(mock.client, 'production', null);
    expect(mock.callsFor('rpc:set_bot_send_mode')).toEqual([
      { method: 'rpc', args: [{ p_send_mode: 'dry_run', p_expected_updated_at: UPDATED_AT }] },
      { method: 'rpc', args: [{ p_send_mode: 'production', p_expected_updated_at: null }] },
    ]);
  });

  it('maps a known P0001 code', async () => {
    const mock = createSupabaseMock();
    mock.queue('rpc:set_bot_send_mode', { data: null, error: { message: 'STALE_SETTINGS', code: 'P0001' } });

    await expect(setBotSendMode(mock.client, 'dry_run', UPDATED_AT)).rejects.toMatchObject({ code: 'STALE_SETTINGS' });
  });

  it('maps unknown errors to a generic code', async () => {
    const mock = createSupabaseMock();
    mock.queue('rpc:retry_failed_job', { data: null, error: { message: 'permission denied', code: '42501' } });
    mock.queue('rpc:retry_failed_job', { data: null, error: { message: 'NOT_A_CODE', code: 'P0001' } });

    await expect(retryFailedJob(mock.client, JOB_ID)).rejects.toMatchObject({ code: 'bot_ops.rpc_failed' });
    await expect(retryFailedJob(mock.client, JOB_ID)).rejects.toMatchObject({ code: 'bot_ops.rpc_failed' });
  });

  it('rotates a line secret and returns the plaintext', async () => {
    const mock = createSupabaseMock();
    mock.queue('rpc:rotate_line_webhook_secret', { data: 'new-secret', error: null });

    await expect(rotateLineWebhookSecret(mock.client, LINE_ID)).resolves.toBe('new-secret');
    expect(mock.callsFor('rpc:rotate_line_webhook_secret')).toEqual([{ method: 'rpc', args: [{ p_line_id: LINE_ID }] }]);
  });

  it('fails when rotation returns no secret', async () => {
    const mock = createSupabaseMock();
    mock.queue('rpc:rotate_line_webhook_secret', { data: null, error: null });

    await expect(rotateLineWebhookSecret(mock.client, LINE_ID)).rejects.toMatchObject({ code: 'bot_ops.rpc_failed' });
  });

  it('retries a job and resets a session with the expected step', async () => {
    const mock = createSupabaseMock();

    await retryFailedJob(mock.client, JOB_ID);
    await resetRegistrationSession(mock.client, JOB_ID, 'animal_photos');
    expect(mock.callsFor('rpc:retry_failed_job')).toEqual([{ method: 'rpc', args: [{ p_job_id: JOB_ID }] }]);
    expect(mock.callsFor('rpc:reset_registration_session')).toEqual([
      { method: 'rpc', args: [{ p_session_id: JOB_ID, p_expected_step: 'animal_photos' }] },
    ]);
  });
});
