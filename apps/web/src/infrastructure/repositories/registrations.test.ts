import { createSupabaseMock } from '@/test/supabase-mock';
import {
  ANIMAL_DETAIL_COLUMNS,
  findAreaAnimal,
  findAreaCitizen,
  findAreaLineId,
  listAreaCitizens,
  listAreaMapPoints,
  listAreaRegistrations,
  REGISTRATION_PAGE_SIZE,
} from './registrations';

// Fixtures - one area, one animal, one owner with two phones.
const AREA_ID = '0b9f6c2e-3d4a-4e5f-8a9b-1c2d3e4f5a6b';
const ANIMAL_ID = '7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d';
const CITIZEN_ID = '5e6f7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b';
const OTHER_CITIZEN = '6f7a8b9c-0d1e-4f2a-9b3c-4d5e6f7a8b9c';
const LIST_COLUMNS =
  'id, municipal_id, name, species, status, created_at, attention_call_count, infraction_count, last_rabies_on, citizen:citizens(full_name), animal_photos(count)';

const listRow = {
  id: ANIMAL_ID,
  municipal_id: 'EPU-2026-00001',
  name: 'Firulais',
  species: 'dog',
  created_at: '2026-10-13T15:00:00Z',
  status: 'active',
  attention_call_count: 2,
  infraction_count: 1,
  last_rabies_on: '2026-03-01',
  citizen: { full_name: 'Ana Pérez' },
  animal_photos: [{ count: 2 }],
};

// Registrations list - newest first, 25 per page (+1), photo count from the embedded aggregate.
describe('listAreaRegistrations', () => {
  it('lists the area animals with owner name and photo count', async () => {
    const mock = createSupabaseMock();
    mock.queue('animals', { data: [listRow], error: null });

    await expect(listAreaRegistrations(mock.client, { areaId: AREA_ID, page: 2, search: null })).resolves.toEqual({
      hasNextPage: false,
      rows: [
        {
          id: ANIMAL_ID,
          municipalId: 'EPU-2026-00001',
          name: 'Firulais',
          species: 'dog',
          ownerName: 'Ana Pérez',
          createdAt: '2026-10-13T15:00:00Z',
          photoCount: 2,
          attentionCallCount: 2,
          infractionCount: 1,
          lastRabiesOn: '2026-03-01',
          status: 'active',
        },
      ],
    });
    expect(mock.callsFor('animals')).toEqual([
      { method: 'select', args: [LIST_COLUMNS] },
      { method: 'eq', args: ['area_id', AREA_ID] },
      { method: 'order', args: ['created_at', { ascending: false }] },
      { method: 'range', args: [REGISTRATION_PAGE_SIZE, REGISTRATION_PAGE_SIZE * 2] },
    ]);
  });

  it('filters a municipal id search by exact id', async () => {
    const mock = createSupabaseMock();
    mock.queue('animals', { data: [listRow], error: null });

    await listAreaRegistrations(mock.client, {
      areaId: AREA_ID,
      page: 1,
      search: { kind: 'municipalId', value: 'EPU-2026-00001' },
    });

    expect(mock.callsFor('animals')).toContainEqual({ method: 'eq', args: ['municipal_id', 'EPU-2026-00001'] });
  });

  it('resolves a document search through citizens and filters by citizen id', async () => {
    const mock = createSupabaseMock();
    mock.queue('citizens', { data: [{ id: CITIZEN_ID }], error: null });
    mock.queue('animals', { data: [listRow], error: null });

    await listAreaRegistrations(mock.client, { areaId: AREA_ID, page: 1, search: { kind: 'document', value: '30123456' } });

    expect(mock.callsFor('citizens')).toEqual([
      { method: 'select', args: ['id'] },
      { method: 'eq', args: ['document_id', '30123456'] },
      { method: 'limit', args: [50] },
    ]);
    expect(mock.callsFor('animals')).toContainEqual({ method: 'in', args: ['citizen_id', [CITIZEN_ID]] });
  });

  it('returns no rows without querying animals when no citizen has the document', async () => {
    const mock = createSupabaseMock();
    mock.queue('citizens', { data: [], error: null });

    await expect(
      listAreaRegistrations(mock.client, { areaId: AREA_ID, page: 1, search: { kind: 'document', value: '30123456' } }),
    ).resolves.toEqual({ rows: [], hasNextPage: false });
    expect(mock.callsFor('animals')).toEqual([]);
  });

  it('matches a text search on animal name or owner name', async () => {
    const mock = createSupabaseMock();
    mock.queue('citizens', { data: [{ id: CITIZEN_ID }, { id: OTHER_CITIZEN }], error: null });
    mock.queue('animals', { data: [], error: null });

    await listAreaRegistrations(mock.client, { areaId: AREA_ID, page: 1, search: { kind: 'text', value: 'Ana' } });

    expect(mock.callsFor('citizens')).toEqual([
      { method: 'select', args: ['id'] },
      { method: 'ilike', args: ['full_name', '%Ana%'] },
      { method: 'limit', args: [50] },
    ]);
    expect(mock.callsFor('animals')).toContainEqual({
      method: 'or',
      args: [`name.ilike."%Ana%",citizen_id.in.(${CITIZEN_ID},${OTHER_CITIZEN})`],
    });
  });

  it('matches only the animal name when no owner matches', async () => {
    const mock = createSupabaseMock();
    mock.queue('citizens', { data: [], error: null });
    mock.queue('animals', { data: [], error: null });

    await listAreaRegistrations(mock.client, { areaId: AREA_ID, page: 1, search: { kind: 'text', value: 'Toby' } });

    expect(mock.callsFor('animals')).toContainEqual({ method: 'or', args: ['name.ilike."%Toby%"'] });
  });

  it('throws registrations.read_failed on error', async () => {
    const mock = createSupabaseMock();
    mock.queue('animals', { data: null, error: { message: 'boom' } });
    await expect(listAreaRegistrations(mock.client, { areaId: AREA_ID, page: 1, search: null })).rejects.toMatchObject({
      code: 'registrations.read_failed',
    });
  });
});

// Animal detail - explicit columns (no traits), owner card and photos, scoped to the area.
describe('findAreaAnimal', () => {
  const detailRow = {
    id: ANIMAL_ID,
    municipal_id: 'EPU-2026-00001',
    name: 'Firulais',
    species: 'dog',
    sex: 'male',
    breed_color: 'Mestizo negro',
    size: 'medium',
    age_stage: 'Adulto',
    sterilized: 'unknown',
    rabies_status: 'unknown',
    microchip: null,
    status: 'active',
    latitude: null,
    longitude: null,
    created_at: '2026-10-13T15:00:00Z',
    attention_call_count: 0,
    infraction_count: 0,
    last_rabies_on: null,
    deceased_on: null,
    citizen: {
      id: CITIZEN_ID,
      full_name: 'Ana Pérez',
      document_id: '30123456',
      address_line: 'Los Cipreses 123',
      latitude: null,
      longitude: null,
      citizen_phones: [{ phone_normalized: '5492944216586' }],
    },
    animal_photos: [{ id: 'p1', kind: 'animal', storage_path: 'o/a/1.jpg', created_at: '2026-10-13T15:01:00Z' }],
  };

  it('selects explicit columns without traits and maps the detail', async () => {
    const mock = createSupabaseMock();
    mock.queue('animals', { data: detailRow, error: null });

    const detail = await findAreaAnimal(mock.client, { areaId: AREA_ID, animalId: ANIMAL_ID });

    expect(ANIMAL_DETAIL_COLUMNS).not.toMatch(/traits|\*/);
    expect(mock.callsFor('animals')).toEqual([
      { method: 'select', args: [ANIMAL_DETAIL_COLUMNS] },
      { method: 'eq', args: ['id', ANIMAL_ID] },
      { method: 'eq', args: ['area_id', AREA_ID] },
      { method: 'maybeSingle', args: [] },
    ]);
    expect(detail).toEqual({
      id: ANIMAL_ID,
      municipalId: 'EPU-2026-00001',
      name: 'Firulais',
      species: 'dog',
      sex: 'male',
      breedColor: 'Mestizo negro',
      size: 'medium',
      ageStage: 'Adulto',
      sterilized: 'unknown',
      rabiesStatus: 'unknown',
      microchip: null,
      status: 'active',
      latitude: null,
      longitude: null,
      createdAt: '2026-10-13T15:00:00Z',
      attentionCallCount: 0,
      infractionCount: 0,
      lastRabiesOn: null,
      deceasedOn: null,
      owner: {
        id: CITIZEN_ID,
        fullName: 'Ana Pérez',
        documentId: '30123456',
        addressLine: 'Los Cipreses 123',
        latitude: null,
        longitude: null,
        phones: ['5492944216586'],
      },
      photos: [{ id: 'p1', kind: 'animal', storagePath: 'o/a/1.jpg', createdAt: '2026-10-13T15:01:00Z' }],
    });
  });

  it('returns null when the animal is not visible in the area', async () => {
    const mock = createSupabaseMock();
    mock.queue('animals', { data: null, error: null });
    await expect(findAreaAnimal(mock.client, { areaId: AREA_ID, animalId: ANIMAL_ID })).resolves.toBeNull();
  });
});

// Area line - first line of the area for owner conversation links.
describe('findAreaLineId', () => {
  it('returns the line id of the area', async () => {
    const mock = createSupabaseMock();
    mock.queue('whatsapp_lines', { data: { id: 'line-1' }, error: null });

    await expect(findAreaLineId(mock.client, AREA_ID)).resolves.toBe('line-1');
    expect(mock.callsFor('whatsapp_lines')).toEqual([
      { method: 'select', args: ['id'] },
      { method: 'eq', args: ['area_id', AREA_ID] },
      { method: 'order', args: ['created_at'] },
      { method: 'limit', args: [1] },
      { method: 'maybeSingle', args: [] },
    ]);
  });
});

// Owner card - citizen linked to the area (inner join on citizen_areas).
describe('findAreaCitizen', () => {
  it('loads the owner only through its link to the area', async () => {
    const mock = createSupabaseMock();
    mock.queue('citizens', {
      data: {
        id: CITIZEN_ID,
        full_name: 'Ana Pérez',
        document_id: '30123456',
        address_line: null,
        latitude: -42.2213,
        longitude: -71.4302,
        citizen_phones: [{ phone_normalized: '5492944216586' }],
      },
      error: null,
    });

    await expect(findAreaCitizen(mock.client, { areaId: AREA_ID, citizenId: CITIZEN_ID })).resolves.toEqual({
      id: CITIZEN_ID,
      fullName: 'Ana Pérez',
      documentId: '30123456',
      addressLine: null,
      latitude: -42.2213,
      longitude: -71.4302,
      phones: ['5492944216586'],
    });
    expect(mock.callsFor('citizens')).toEqual([
      {
        method: 'select',
        args: ['id, full_name, document_id, address_line, latitude, longitude, citizen_phones(phone_normalized), citizen_areas!inner(area_id)'],
      },
      { method: 'eq', args: ['id', CITIZEN_ID] },
      { method: 'eq', args: ['citizen_areas.area_id', AREA_ID] },
      { method: 'maybeSingle', args: [] },
    ]);
  });
});

// Citizens tab - citizens linked to the area with animal count (area animals) and last contact.
describe('listAreaCitizens', () => {
  it('counts animals per citizen and takes the latest message of any of their phones', async () => {
    const mock = createSupabaseMock();
    mock.queue('citizen_areas', {
      data: [
        {
          first_seen_at: '2026-10-01T10:00:00Z',
          citizen: {
            id: CITIZEN_ID,
            full_name: 'Ana Pérez',
            document_id: '30123456',
            citizen_phones: [{ phone_normalized: '5492944216586' }, { phone_normalized: '5492944000011' }],
          },
        },
      ],
      error: null,
    });
    mock.queue('animals', { data: [{ citizen_id: CITIZEN_ID }, { citizen_id: CITIZEN_ID }], error: null });
    mock.queue('messages', {
      data: [
        { phone_normalized: '5492944000011', created_at: '2026-10-13T16:00:00Z' },
        { phone_normalized: '5492944216586', created_at: '2026-10-13T15:00:00Z' },
      ],
      error: null,
    });

    await expect(listAreaCitizens(mock.client, { areaId: AREA_ID, page: 1 })).resolves.toEqual({
      hasNextPage: false,
      rows: [
        {
          id: CITIZEN_ID,
          fullName: 'Ana Pérez',
          documentId: '30123456',
          phone: '5492944216586',
          animalCount: 2,
          lastContactAt: '2026-10-13T16:00:00Z',
        },
      ],
    });
    expect(mock.callsFor('animals')).toEqual([
      { method: 'select', args: ['citizen_id'] },
      { method: 'eq', args: ['area_id', AREA_ID] },
      { method: 'in', args: ['citizen_id', [CITIZEN_ID]] },
    ]);
    expect(mock.callsFor('messages')).toEqual([
      { method: 'select', args: ['phone_normalized, created_at'] },
      { method: 'eq', args: ['area_id', AREA_ID] },
      { method: 'in', args: ['phone_normalized', ['5492944216586', '5492944000011']] },
      { method: 'order', args: ['created_at', { ascending: false }] },
      { method: 'limit', args: [1000] },
    ]);
  });

  it('returns no rows without follow-up queries when the area has no citizens', async () => {
    const mock = createSupabaseMock();
    mock.queue('citizen_areas', { data: [], error: null });

    await expect(listAreaCitizens(mock.client, { areaId: AREA_ID, page: 1 })).resolves.toEqual({ rows: [], hasNextPage: false });
    expect(mock.callsFor('animals')).toEqual([]);
    expect(mock.callsFor('messages')).toEqual([]);
  });
});

const MAP_COLUMNS = 'id, municipal_id, name, status, latitude, longitude, citizen:citizens(latitude, longitude)';

describe('listAreaMapPoints', () => {
  it('uses animal coordinates and counts animals without a point', async () => {
    const mock = createSupabaseMock();
    mock.queue('animals', {
      data: [
        {
          id: ANIMAL_ID,
          municipal_id: 'EPU-2026-00001',
          name: 'Firulais',
          status: 'active',
          latitude: -42.22,
          longitude: -71.43,
          citizen: { latitude: -42.1, longitude: -71.1 },
        },
        {
          id: OTHER_CITIZEN,
          municipal_id: 'EPU-2026-00002',
          name: 'Michi',
          status: 'deceased',
          latitude: null,
          longitude: null,
          citizen: { latitude: null, longitude: null },
        },
      ],
      error: null,
    });

    await expect(listAreaMapPoints(mock.client, AREA_ID)).resolves.toEqual({
      withoutLocation: 1,
      points: [
        {
          id: ANIMAL_ID,
          municipalId: 'EPU-2026-00001',
          name: 'Firulais',
          status: 'active',
          latitude: -42.22,
          longitude: -71.43,
        },
      ],
    });
    expect(mock.callsFor('animals')).toEqual([
      { method: 'select', args: [MAP_COLUMNS] },
      { method: 'eq', args: ['area_id', AREA_ID] },
    ]);
  });

  it('falls back to the owner coordinates', async () => {
    const mock = createSupabaseMock();
    mock.queue('animals', {
      data: [
        {
          id: ANIMAL_ID,
          municipal_id: 'EPU-2026-00001',
          name: 'Firulais',
          status: 'active',
          latitude: null,
          longitude: null,
          citizen: { latitude: -42.1, longitude: -71.1 },
        },
      ],
      error: null,
    });

    await expect(listAreaMapPoints(mock.client, AREA_ID)).resolves.toEqual({
      withoutLocation: 0,
      points: [
        {
          id: ANIMAL_ID,
          municipalId: 'EPU-2026-00001',
          name: 'Firulais',
          status: 'active',
          latitude: -42.1,
          longitude: -71.1,
        },
      ],
    });
  });
});
