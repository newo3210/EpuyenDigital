import { RepositoryError } from '@/infrastructure/repositories/errors';
import { resetSession, retryJob, rotateSecret, setSendMode } from './operations';

const ID = '0b9f6c2e-3d4a-4e5f-8a9b-1c2d3e4f5a6b';
const UPDATED_AT = '2026-10-13T15:04:05.123456+00:00';
const admin = { role: 'admin', isActive: true } as const;
const lead = { role: 'area_lead', isActive: true } as const;

// setSendMode - admin only; production needs the typed word; DB codes surface as rejected.
describe('setSendMode', () => {
  it('pauses with one confirmation and passes the expected timestamp', async () => {
    const save = vi.fn().mockResolvedValue(undefined);

    await expect(
      setSendMode({ sendMode: 'dry_run', expectedUpdatedAt: UPDATED_AT }, { caller: admin, setSendMode: save }),
    ).resolves.toEqual({ status: 'ok', sendMode: 'dry_run' });
    expect(save).toHaveBeenCalledWith('dry_run', UPDATED_AT);
  });

  it('does not submit production without the typed confirmation', async () => {
    const save = vi.fn();

    await expect(
      setSendMode({ sendMode: 'production', expectedUpdatedAt: UPDATED_AT }, { caller: admin, setSendMode: save }),
    ).resolves.toEqual({ status: 'invalid', reason: 'confirmation' });
    expect(save).not.toHaveBeenCalled();
  });

  it('resumes production with the typed confirmation', async () => {
    const save = vi.fn().mockResolvedValue(undefined);

    await expect(
      setSendMode(
        { sendMode: 'production', confirmation: 'production', expectedUpdatedAt: UPDATED_AT },
        { caller: admin, setSendMode: save },
      ),
    ).resolves.toEqual({ status: 'ok', sendMode: 'production' });
  });

  it('rejects allowlist as invalid input without calling the database', async () => {
    const save = vi.fn();

    await expect(
      setSendMode({ sendMode: 'allowlist', expectedUpdatedAt: UPDATED_AT }, { caller: admin, setSendMode: save }),
    ).resolves.toEqual({ status: 'invalid', reason: 'input' });
    expect(save).not.toHaveBeenCalled();
  });

  it('forbids non-admins before calling the database', async () => {
    const save = vi.fn();

    await expect(
      setSendMode({ sendMode: 'dry_run', expectedUpdatedAt: UPDATED_AT }, { caller: lead, setSendMode: save }),
    ).resolves.toEqual({ status: 'rejected', code: 'FORBIDDEN' });
    expect(save).not.toHaveBeenCalled();
  });

  it('surfaces STALE_SETTINGS and hides unknown failures', async () => {
    const stale = vi.fn().mockRejectedValue(new RepositoryError('STALE_SETTINGS', 'STALE_SETTINGS'));
    const broken = vi.fn().mockRejectedValue(new RepositoryError('bot_ops.rpc_failed', 'connection reset'));

    await expect(
      setSendMode({ sendMode: 'dry_run', expectedUpdatedAt: UPDATED_AT }, { caller: admin, setSendMode: stale }),
    ).resolves.toEqual({ status: 'rejected', code: 'STALE_SETTINGS' });
    await expect(
      setSendMode({ sendMode: 'dry_run', expectedUpdatedAt: UPDATED_AT }, { caller: admin, setSendMode: broken }),
    ).resolves.toEqual({ status: 'failed', code: 'bot_ops.rpc_failed' });
  });
});

// rotateSecret - admin only; the plaintext is returned to the caller once and never stored by the app.
describe('rotateSecret', () => {
  it('returns the new plaintext secret to the admin', async () => {
    const rotate = vi.fn().mockResolvedValue('s3cr3t-base64url');

    await expect(rotateSecret({ lineId: ID, areaSlug: 'inspectoria' }, { caller: admin, rotate })).resolves.toEqual({
      status: 'ok',
      secret: 's3cr3t-base64url',
    });
    expect(rotate).toHaveBeenCalledWith(ID);
  });

  it('forbids non-admins and maps LINE_NOT_FOUND', async () => {
    const rotate = vi.fn().mockRejectedValue(new RepositoryError('LINE_NOT_FOUND', 'LINE_NOT_FOUND'));

    await expect(rotateSecret({ lineId: ID, areaSlug: 'inspectoria' }, { caller: lead, rotate })).resolves.toEqual({
      status: 'rejected',
      code: 'FORBIDDEN',
    });
    await expect(rotateSecret({ lineId: ID, areaSlug: 'inspectoria' }, { caller: admin, rotate })).resolves.toEqual({
      status: 'rejected',
      code: 'LINE_NOT_FOUND',
    });
  });

  it('rejects a malformed line id', async () => {
    const rotate = vi.fn();

    await expect(rotateSecret({ lineId: 'nope', areaSlug: 'inspectoria' }, { caller: admin, rotate })).resolves.toEqual({
      status: 'invalid',
      reason: 'input',
    });
    expect(rotate).not.toHaveBeenCalled();
  });
});

// retryJob / resetSession - role + area checks live in SQL; the use case validates and maps codes.
describe('retryJob', () => {
  it('retries a failed job', async () => {
    const retry = vi.fn().mockResolvedValue(undefined);

    await expect(retryJob({ jobId: ID, areaSlug: 'inspectoria' }, { retry })).resolves.toEqual({ status: 'ok' });
    expect(retry).toHaveBeenCalledWith(ID);
  });

  it('maps JOB_NOT_FAILED and FORBIDDEN from the database', async () => {
    const notFailed = vi.fn().mockRejectedValue(new RepositoryError('JOB_NOT_FAILED', 'JOB_NOT_FAILED'));
    const forbidden = vi.fn().mockRejectedValue(new RepositoryError('FORBIDDEN', 'FORBIDDEN'));

    await expect(retryJob({ jobId: ID, areaSlug: 'inspectoria' }, { retry: notFailed })).resolves.toEqual({
      status: 'rejected',
      code: 'JOB_NOT_FAILED',
    });
    await expect(retryJob({ jobId: ID, areaSlug: 'inspectoria' }, { retry: forbidden })).resolves.toEqual({
      status: 'rejected',
      code: 'FORBIDDEN',
    });
  });

  it('rejects a malformed job id', async () => {
    const retry = vi.fn();
    await expect(retryJob({ jobId: '1', areaSlug: 'inspectoria' }, { retry })).resolves.toEqual({
      status: 'invalid',
      reason: 'input',
    });
    expect(retry).not.toHaveBeenCalled();
  });
});

describe('resetSession', () => {
  it('resets with the expected step', async () => {
    const reset = vi.fn().mockResolvedValue(undefined);

    await expect(
      resetSession({ sessionId: ID, expectedStep: 'animal_photos', areaSlug: 'inspectoria' }, { reset }),
    ).resolves.toEqual({ status: 'ok' });
    expect(reset).toHaveBeenCalledWith(ID, 'animal_photos');
  });

  it('maps STALE_STEP and SESSION_NOT_FOUND', async () => {
    const stale = vi.fn().mockRejectedValue(new RepositoryError('STALE_STEP', 'STALE_STEP'));
    const missing = vi.fn().mockRejectedValue(new RepositoryError('SESSION_NOT_FOUND', 'SESSION_NOT_FOUND'));

    await expect(
      resetSession({ sessionId: ID, expectedStep: 'animal_photos', areaSlug: 'inspectoria' }, { reset: stale }),
    ).resolves.toEqual({ status: 'rejected', code: 'STALE_STEP' });
    await expect(
      resetSession({ sessionId: ID, expectedStep: 'animal_photos', areaSlug: 'inspectoria' }, { reset: missing }),
    ).resolves.toEqual({ status: 'rejected', code: 'SESSION_NOT_FOUND' });
  });

  it('turns an unexpected throw into failed without leaking the message', async () => {
    const reset = vi.fn().mockRejectedValue(new Error('socket hang up for 5492944216586'));

    await expect(
      resetSession({ sessionId: ID, expectedStep: 'animal_photos', areaSlug: 'inspectoria' }, { reset }),
    ).resolves.toEqual({ status: 'failed', code: 'unexpected' });
  });
});
