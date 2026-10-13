import { describe, expect, it } from 'vitest';
import { createSupabaseMock } from '@/test/supabase-mock';
import {
  areaBelongsToOrg,
  deleteAreaMember,
  insertArea,
  listAccessibleAreas,
  listAreasWithMembers,
  updateArea,
  upsertAreaMember,
} from './areas';

// Fixtures - one organization, one area and one operator.
const ORG_ID = '7d3c1f9e-2b4a-4c8d-9e1f-0a2b3c4d5e6f';
const AREA_ID = '0b9f6c2e-3d4a-4e5f-8a9b-1c2d3e4f5a6b';
const USER_ID = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';

// Area list - org areas with embedded memberships, mapped to camelCase.
describe('listAreasWithMembers', () => {
  it('maps areas and their members', async () => {
    const mock = createSupabaseMock();
    mock.queue('areas', {
      data: [
        {
          id: AREA_ID,
          name: 'Inspectoría',
          slug: 'inspectoria',
          description: null,
          color: '#0f766e',
          is_active: true,
          area_members: [{ user_id: USER_ID, is_lead: true }],
        },
      ],
      error: null,
    });

    await expect(listAreasWithMembers(mock.client, ORG_ID)).resolves.toEqual([
      {
        id: AREA_ID,
        name: 'Inspectoría',
        slug: 'inspectoria',
        description: null,
        color: '#0f766e',
        isActive: true,
        members: [{ userId: USER_ID, isLead: true }],
      },
    ]);
    expect(mock.callsFor('areas')).toEqual([
      { method: 'select', args: ['id, name, slug, description, color, is_active, area_members(user_id, is_lead)'] },
      { method: 'eq', args: ['org_id', ORG_ID] },
      { method: 'order', args: ['name'] },
    ]);
  });

  it('throws areas.read_failed on error', async () => {
    const mock = createSupabaseMock();
    mock.queue('areas', { data: null, error: { message: 'boom' } });
    await expect(listAreasWithMembers(mock.client, ORG_ID)).rejects.toMatchObject({ code: 'areas.read_failed' });
  });
});

// Area insert - unique (org_id, slug) violation maps to areas.slug_taken.
describe('insertArea', () => {
  const area = { name: 'Tránsito', slug: 'transito', description: null, color: null };

  it('inserts the area for the org and returns its id', async () => {
    const mock = createSupabaseMock();
    mock.queue('areas', { data: { id: AREA_ID }, error: null });

    await expect(insertArea(mock.client, ORG_ID, area)).resolves.toEqual({ id: AREA_ID });
    expect(mock.callsFor('areas')).toEqual([
      { method: 'insert', args: [{ org_id: ORG_ID, name: 'Tránsito', slug: 'transito', description: null, color: null }] },
      { method: 'select', args: ['id'] },
      { method: 'single', args: [] },
    ]);
  });

  it('maps a unique violation to areas.slug_taken', async () => {
    const mock = createSupabaseMock();
    mock.queue('areas', { data: null, error: { message: 'duplicate key', code: '23505' } });
    await expect(insertArea(mock.client, ORG_ID, area)).rejects.toMatchObject({ code: 'areas.slug_taken' });
  });

  it('maps other errors to areas.write_failed', async () => {
    const mock = createSupabaseMock();
    mock.queue('areas', { data: null, error: { message: 'rls', code: '42501' } });
    await expect(insertArea(mock.client, ORG_ID, area)).rejects.toMatchObject({ code: 'areas.write_failed' });
  });
});

// Area update - only provided columns; zero rows means RLS rejected it.
describe('updateArea', () => {
  it('writes only the provided columns', async () => {
    const mock = createSupabaseMock();
    mock.queue('areas', { data: [{ id: AREA_ID }], error: null });

    await updateArea(mock.client, AREA_ID, { isActive: false });

    expect(mock.callsFor('areas')).toEqual([
      { method: 'update', args: [{ is_active: false }] },
      { method: 'eq', args: ['id', AREA_ID] },
      { method: 'select', args: ['id'] },
    ]);
  });

  it('throws areas.not_updated when no row changed', async () => {
    const mock = createSupabaseMock();
    mock.queue('areas', { data: [], error: null });
    await expect(updateArea(mock.client, AREA_ID, { name: 'Otra' })).rejects.toMatchObject({ code: 'areas.not_updated' });
  });
});

// Membership writes - upsert keeps the lead flag editable; guard trigger rejections map to area_members.rejected.
describe('upsertAreaMember', () => {
  it('upserts on the composite key', async () => {
    const mock = createSupabaseMock();
    mock.queue('area_members', { data: null, error: null });

    await upsertAreaMember(mock.client, { areaId: AREA_ID, userId: USER_ID, isLead: true });

    expect(mock.callsFor('area_members')).toEqual([
      { method: 'upsert', args: [{ area_id: AREA_ID, user_id: USER_ID, is_lead: true }, { onConflict: 'area_id,user_id' }] },
    ]);
  });

  it('maps the guard trigger exception to area_members.rejected', async () => {
    const mock = createSupabaseMock();
    mock.queue('area_members', { data: null, error: { message: 'AREA_MEMBER_INACTIVE', code: 'P0001' } });
    await expect(
      upsertAreaMember(mock.client, { areaId: AREA_ID, userId: USER_ID, isLead: false }),
    ).rejects.toMatchObject({ code: 'area_members.rejected' });
  });

  it('maps a foreign key violation to area_members.rejected', async () => {
    const mock = createSupabaseMock();
    mock.queue('area_members', { data: null, error: { message: 'fk', code: '23503' } });
    await expect(
      upsertAreaMember(mock.client, { areaId: AREA_ID, userId: USER_ID, isLead: false }),
    ).rejects.toMatchObject({ code: 'area_members.rejected' });
  });
});

describe('deleteAreaMember', () => {
  it('deletes by area and user', async () => {
    const mock = createSupabaseMock();
    mock.queue('area_members', { data: [{ user_id: USER_ID }], error: null });

    await deleteAreaMember(mock.client, { areaId: AREA_ID, userId: USER_ID });

    expect(mock.callsFor('area_members')).toEqual([
      { method: 'delete', args: [] },
      { method: 'eq', args: ['area_id', AREA_ID] },
      { method: 'eq', args: ['user_id', USER_ID] },
      { method: 'select', args: ['user_id'] },
    ]);
  });

  it('throws area_members.not_deleted when no row matched', async () => {
    const mock = createSupabaseMock();
    mock.queue('area_members', { data: [], error: null });
    await expect(deleteAreaMember(mock.client, { areaId: AREA_ID, userId: USER_ID })).rejects.toMatchObject({
      code: 'area_members.not_deleted',
    });
  });
});

// Accessible areas - current_area_ids() (members: their areas; admins: every org area) narrowed to active ones.
describe('listAccessibleAreas', () => {
  it('reads current_area_ids() then the active areas among them', async () => {
    const mock = createSupabaseMock();
    mock.queue('rpc:current_area_ids', { data: [AREA_ID], error: null });
    mock.queue('areas', { data: [{ id: AREA_ID, name: 'Inspectoría', slug: 'inspectoria', color: null }], error: null });

    await expect(listAccessibleAreas(mock.client)).resolves.toEqual([
      { id: AREA_ID, name: 'Inspectoría', slug: 'inspectoria', color: null },
    ]);
    expect(mock.callsFor('rpc:current_area_ids')).toEqual([{ method: 'rpc', args: [undefined] }]);
    expect(mock.callsFor('areas')).toEqual([
      { method: 'select', args: ['id, name, slug, color'] },
      { method: 'in', args: ['id', [AREA_ID]] },
      { method: 'eq', args: ['is_active', true] },
      { method: 'order', args: ['name'] },
    ]);
  });

  it('returns no areas without querying when the caller has none', async () => {
    const mock = createSupabaseMock();
    mock.queue('rpc:current_area_ids', { data: [], error: null });

    await expect(listAccessibleAreas(mock.client)).resolves.toEqual([]);
    expect(mock.callsFor('areas')).toEqual([]);
  });

  it('throws areas.read_failed when the helper fails', async () => {
    const mock = createSupabaseMock();
    mock.queue('rpc:current_area_ids', { data: null, error: { message: 'boom' } });
    await expect(listAccessibleAreas(mock.client)).rejects.toMatchObject({ code: 'areas.read_failed' });
  });
});

// Area ownership - service-role check that an area id belongs to the org.
describe('areaBelongsToOrg', () => {
  it('returns true when the area exists in the org', async () => {
    const mock = createSupabaseMock();
    mock.queue('areas', { data: { id: AREA_ID }, error: null });

    await expect(areaBelongsToOrg(mock.client, AREA_ID, ORG_ID)).resolves.toBe(true);
    expect(mock.callsFor('areas')).toEqual([
      { method: 'select', args: ['id'] },
      { method: 'eq', args: ['id', AREA_ID] },
      { method: 'eq', args: ['org_id', ORG_ID] },
      { method: 'maybeSingle', args: [] },
    ]);
  });

  it('returns false when it does not', async () => {
    const mock = createSupabaseMock();
    mock.queue('areas', { data: null, error: null });
    await expect(areaBelongsToOrg(mock.client, AREA_ID, ORG_ID)).resolves.toBe(false);
  });
});
