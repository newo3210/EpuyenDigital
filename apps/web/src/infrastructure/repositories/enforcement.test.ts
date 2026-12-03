import { createSupabaseMock } from '@/test/supabase-mock';
import {
  listAnimalAttentionCalls,
  listAnimalInfractions,
  listAnimalRabiesRecords,
  recordAnimalAttentionCall,
  recordAnimalInfraction,
} from './enforcement';

const ANIMAL_ID = '7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d';

describe('recordAnimalAttentionCall', () => {
  it('calls the SQL function with the animal id', async () => {
    const mock = createSupabaseMock();
    mock.queue('rpc:record_animal_attention_call', { data: null, error: null });

    await expect(recordAnimalAttentionCall(mock.client, ANIMAL_ID)).resolves.toBeUndefined();
    expect(mock.callsFor('rpc:record_animal_attention_call')).toEqual([{ method: 'rpc', args: [{ p_animal_id: ANIMAL_ID }] }]);
  });

  it('keeps ANIMAL_DECEASED from P0001', async () => {
    const mock = createSupabaseMock();
    mock.queue('rpc:record_animal_attention_call', { data: null, error: { message: 'ANIMAL_DECEASED', code: 'P0001' } });

    await expect(recordAnimalAttentionCall(mock.client, ANIMAL_ID)).rejects.toMatchObject({ code: 'ANIMAL_DECEASED' });
  });
});

describe('recordAnimalInfraction', () => {
  it('forwards the sniffed file to SQL', async () => {
    const mock = createSupabaseMock();
    mock.queue('rpc:record_animal_infraction', { data: null, error: null });

    await recordAnimalInfraction(mock.client, {
      animalId: ANIMAL_ID,
      storagePath: 'org/area/animal/infraction/uuid.jpg',
      mimeType: 'image/jpeg',
      filename: 'acta.jpg',
    });

    expect(mock.callsFor('rpc:record_animal_infraction')).toEqual([
      {
        method: 'rpc',
        args: [
          {
            p_animal_id: ANIMAL_ID,
            p_storage_path: 'org/area/animal/infraction/uuid.jpg',
            p_mime_type: 'image/jpeg',
            p_original_filename: 'acta.jpg',
          },
        ],
      },
    ]);
  });
});

describe('listAnimalAttentionCalls', () => {
  it('maps call rows newest first', async () => {
    const mock = createSupabaseMock();
    mock.queue('animal_attention_calls', {
      data: [{ id: 'c1', created_at: '2026-10-13T15:00:00Z', voided_at: null, void_reason: null }],
      error: null,
    });

    await expect(listAnimalAttentionCalls(mock.client, ANIMAL_ID)).resolves.toEqual([
      { id: 'c1', createdAt: '2026-10-13T15:00:00Z', voidedAt: null, voidReason: null },
    ]);
    expect(mock.callsFor('animal_attention_calls')).toEqual([
      { method: 'select', args: ['id, created_at, voided_at, void_reason'] },
      { method: 'eq', args: ['animal_id', ANIMAL_ID] },
      { method: 'order', args: ['created_at', { ascending: false }] },
    ]);
  });
});

describe('listAnimalInfractions', () => {
  it('maps stored documents', async () => {
    const mock = createSupabaseMock();
    mock.queue('animal_infractions', {
      data: [
        {
          id: 'i1',
          storage_path: 'org/area/animal/infraction/a.jpg',
          mime_type: 'image/jpeg',
          original_filename: 'acta.jpg',
          created_at: '2026-10-13T15:00:00Z',
        },
      ],
      error: null,
    });

    await expect(listAnimalInfractions(mock.client, ANIMAL_ID)).resolves.toEqual([
      {
        id: 'i1',
        storagePath: 'org/area/animal/infraction/a.jpg',
        mimeType: 'image/jpeg',
        originalFilename: 'acta.jpg',
        createdAt: '2026-10-13T15:00:00Z',
      },
    ]);
  });
});

describe('listAnimalRabiesRecords', () => {
  it('includes the vaccination date', async () => {
    const mock = createSupabaseMock();
    mock.queue('animal_rabies_records', {
      data: [
        {
          id: 'r1',
          storage_path: 'org/area/animal/rabies/f.jpg',
          mime_type: 'image/jpeg',
          original_filename: 'ficha.jpg',
          created_at: '2026-10-13T15:00:00Z',
          vaccinated_on: '2026-03-01',
        },
      ],
      error: null,
    });

    await expect(listAnimalRabiesRecords(mock.client, ANIMAL_ID)).resolves.toEqual([
      {
        id: 'r1',
        storagePath: 'org/area/animal/rabies/f.jpg',
        mimeType: 'image/jpeg',
        originalFilename: 'ficha.jpg',
        createdAt: '2026-10-13T15:00:00Z',
        vaccinatedOn: '2026-03-01',
      },
    ]);
  });
});
