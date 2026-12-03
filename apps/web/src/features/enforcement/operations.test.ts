import { describe, expect, it, vi } from 'vitest';
import { RepositoryError } from '@/infrastructure/repositories/errors';
import {
  recordAttentionCall,
  recordInfraction,
  recordRabies,
  sanitizeFilename,
  voidAttentionCall,
  markDeceased,
} from './operations';

const animalId = '7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d';
const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);

describe('sanitizeFilename', () => {
  it('strips path separators and keeps a short basename', () => {
    expect(sanitizeFilename('folder/acta final.JPG')).toBe('acta-final.JPG');
  });
});

describe('recordAttentionCall', () => {
  it('records a valid call', async () => {
    const record = vi.fn().mockResolvedValue(undefined);
    await expect(recordAttentionCall({ animalId, areaSlug: 'inspectoria' }, { record })).resolves.toEqual({ status: 'ok' });
    expect(record).toHaveBeenCalledWith(animalId);
  });

  it('maps ANIMAL_DECEASED from SQL', async () => {
    const record = vi.fn().mockRejectedValue(new RepositoryError('ANIMAL_DECEASED', 'ANIMAL_DECEASED'));
    await expect(recordAttentionCall({ animalId, areaSlug: 'inspectoria' }, { record })).resolves.toEqual({
      status: 'rejected',
      code: 'ANIMAL_DECEASED',
    });
  });
});

describe('voidAttentionCall', () => {
  it('rejects a short reason before calling SQL', async () => {
    const voidCall = vi.fn();
    await expect(voidAttentionCall({ callId: animalId, areaSlug: 'inspectoria', reason: 'x' }, { voidCall })).resolves.toEqual({
      status: 'invalid',
    });
    expect(voidCall).not.toHaveBeenCalled();
  });
});

describe('recordInfraction', () => {
  it('uploads a sniffed JPEG then records the path', async () => {
    const uploadObject = vi.fn().mockResolvedValue(undefined);
    const record = vi.fn().mockResolvedValue(undefined);
    const removeObject = vi.fn();
    const result = await recordInfraction(
      { animalId, areaSlug: 'inspectoria' },
      { bytes: JPEG, name: 'acta.jpg' },
      {
        animalId,
        orgId: 'org',
        areaId: 'area',
        generateId: () => 'uuid',
        uploadObject,
        removeObject,
        record,
      },
    );
    expect(result).toEqual({ status: 'ok' });
    expect(uploadObject).toHaveBeenCalledWith('org/area/7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d/infraction/uuid.jpg', JPEG, 'image/jpeg');
    expect(record).toHaveBeenCalledWith({
      storagePath: 'org/area/7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d/infraction/uuid.jpg',
      mimeType: 'image/jpeg',
      filename: 'acta.jpg',
    });
    expect(removeObject).not.toHaveBeenCalled();
  });

  it('rejects an executable and does not upload', async () => {
    const uploadObject = vi.fn();
    const result = await recordInfraction(
      { animalId, areaSlug: 'inspectoria' },
      { bytes: Uint8Array.from([0x4d, 0x5a]), name: 'x.exe' },
      {
        animalId,
        orgId: 'org',
        areaId: 'area',
        generateId: () => 'uuid',
        uploadObject,
        removeObject: vi.fn(),
        record: vi.fn(),
      },
    );
    expect(result).toEqual({ status: 'invalid' });
    expect(uploadObject).not.toHaveBeenCalled();
  });

  it('deletes the object when SQL rejects the row', async () => {
    const removeObject = vi.fn().mockResolvedValue(undefined);
    const result = await recordInfraction(
      { animalId, areaSlug: 'inspectoria' },
      { bytes: JPEG, name: 'acta.jpg' },
      {
        animalId,
        orgId: 'org',
        areaId: 'area',
        generateId: () => 'uuid',
        uploadObject: vi.fn().mockResolvedValue(undefined),
        removeObject,
        record: vi.fn().mockRejectedValue(new RepositoryError('ANIMAL_DECEASED', 'ANIMAL_DECEASED')),
      },
    );
    expect(result).toEqual({ status: 'rejected', code: 'ANIMAL_DECEASED' });
    expect(removeObject).toHaveBeenCalled();
  });
});

describe('recordRabies', () => {
  it('passes the vaccination date to the recorder', async () => {
    const record = vi.fn().mockResolvedValue(undefined);
    const result = await recordRabies(
      { animalId, areaSlug: 'inspectoria', vaccinatedOn: '2026-03-01' },
      { bytes: JPEG, name: 'ficha.jpg' },
      {
        animalId,
        orgId: 'org',
        areaId: 'area',
        generateId: () => 'id',
        uploadObject: vi.fn().mockResolvedValue(undefined),
        removeObject: vi.fn(),
        record,
      },
    );
    expect(result).toEqual({ status: 'ok' });
    expect(record.mock.calls[0]?.[0]).toMatchObject({ vaccinatedOn: '2026-03-01', mimeType: 'image/jpeg' });
  });
});

describe('markDeceased', () => {
  it('forwards the confirmed date', async () => {
    const mark = vi.fn().mockResolvedValue(undefined);
    await expect(
      markDeceased({ animalId, areaSlug: 'inspectoria', deceasedOn: '2026-10-01', expectedStatus: 'active' }, { mark }),
    ).resolves.toEqual({ status: 'ok' });
    expect(mark).toHaveBeenCalledWith(animalId, '2026-10-01', 'active');
  });
});
