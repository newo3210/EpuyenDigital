import type { Profile } from '@epuyen/shared';
import { esAR } from '@/i18n/es-AR';
import { RepositoryError } from '@/infrastructure/repositories/errors';
import { addAreaMember, createArea, removeAreaMember, updateArea, type AreaAdminDeps } from './areas';

// Fixtures - an active admin, an operator and ids of the Epuyén org.
const ORG_ID = '7d3c1f9e-2b4a-4c8d-9e1f-0a2b3c4d5e6f';
const AREA_ID = '5b0c8a4e-1f2d-4c3b-9a8e-7d6c5b4a3f21';
const USER_ID = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';

const admin: Profile = {
  id: '9e8d7c6b-5a4f-4e3d-8c2b-1a0f9e8d7c6b',
  orgId: ORG_ID,
  fullName: 'Admin',
  avatarPath: null,
  role: 'admin',
  isActive: true,
};
const operator: Profile = { ...admin, role: 'operator' };

// makeDeps - repository ports as spies that succeed.
function makeDeps(caller: Profile = admin) {
  return {
    caller,
    insertArea: vi.fn<AreaAdminDeps['insertArea']>(async () => ({ id: AREA_ID })),
    updateArea: vi.fn<AreaAdminDeps['updateArea']>(async () => undefined),
    insertMember: vi.fn<AreaAdminDeps['insertMember']>(async () => undefined),
    deleteMember: vi.fn<AreaAdminDeps['deleteMember']>(async () => undefined),
  };
}

// Last deps - spies of the most recent guarded call.
let lastDeps = makeDeps();
function makeDepsFor(caller: Profile) {
  lastDeps = makeDeps(caller);
  return lastDeps;
}

// Admin guard - non-admin callers get FORBIDDEN and no repository call.
describe('area administration - guard', () => {
  it.each([
    ['createArea', () => createArea({ name: 'Obras', slug: 'obras' }, makeDepsFor(operator))],
    ['updateArea', () => updateArea({ areaId: AREA_ID, isActive: 'false' }, makeDepsFor(operator))],
    ['addAreaMember', () => addAreaMember({ areaId: AREA_ID, userId: USER_ID }, makeDepsFor(operator))],
    ['removeAreaMember', () => removeAreaMember({ areaId: AREA_ID, userId: USER_ID }, makeDepsFor(operator))],
  ])('%s rejects an operator', async (_name, run) => {
    await expect(run()).resolves.toEqual({ status: 'forbidden', code: 'FORBIDDEN' });
    expect(lastDeps.insertArea).not.toHaveBeenCalled();
    expect(lastDeps.updateArea).not.toHaveBeenCalled();
    expect(lastDeps.insertMember).not.toHaveBeenCalled();
    expect(lastDeps.deleteMember).not.toHaveBeenCalled();
  });

  it('rejects an inactive admin', async () => {
    const deps = makeDeps({ ...admin, isActive: false });
    await expect(createArea({ name: 'Obras', slug: 'obras' }, deps)).resolves.toEqual({
      status: 'forbidden',
      code: 'FORBIDDEN',
    });
    expect(deps.insertArea).not.toHaveBeenCalled();
  });
});

// Create area - validated input inserted in the caller's org; duplicate slug mapped to es-AR.
describe('createArea', () => {
  it('inserts the normalized area in the admin org', async () => {
    const deps = makeDeps();

    const result = await createArea({ name: ' Obras ', slug: 'Obras', description: '', color: '' }, deps);

    expect(result).toEqual({ status: 'ok' });
    expect(deps.insertArea).toHaveBeenCalledWith(ORG_ID, {
      name: 'Obras',
      slug: 'obras',
      description: null,
      color: null,
    });
  });

  it('returns field errors without inserting', async () => {
    const deps = makeDeps();
    const result = await createArea({ name: 'O', slug: 'obras' }, deps);
    expect(result).toEqual({ status: 'invalid', fieldErrors: { name: esAR.admin.errors.areaName } });
    expect(deps.insertArea).not.toHaveBeenCalled();
  });

  it('maps a duplicate slug to SLUG_TAKEN', async () => {
    const deps = makeDeps();
    deps.insertArea.mockRejectedValueOnce(new RepositoryError('areas.slug_taken', 'duplicate key'));

    await expect(createArea({ name: 'Inspectoría', slug: 'inspectoria' }, deps)).resolves.toEqual({
      status: 'failed',
      code: 'SLUG_TAKEN',
      message: esAR.admin.errors.slugTaken,
    });
  });

  it('maps any other failure to FAILED', async () => {
    const deps = makeDeps();
    deps.insertArea.mockRejectedValueOnce(new RepositoryError('areas.write_failed', 'boom'));
    await expect(createArea({ name: 'Obras', slug: 'obras' }, deps)).resolves.toEqual({
      status: 'failed',
      code: 'FAILED',
      message: esAR.admin.errors.saveFailed,
    });
  });
});

// Update area - rename / toggle active.
describe('updateArea', () => {
  it('passes only the provided fields', async () => {
    const deps = makeDeps();
    await expect(updateArea({ areaId: AREA_ID, isActive: 'false' }, deps)).resolves.toEqual({ status: 'ok' });
    expect(deps.updateArea).toHaveBeenCalledWith(AREA_ID, { isActive: false });
  });

  it('renames an area', async () => {
    const deps = makeDeps();
    await updateArea({ areaId: AREA_ID, name: ' Inspectoría General ' }, deps);
    expect(deps.updateArea).toHaveBeenCalledWith(AREA_ID, { name: 'Inspectoría General' });
  });
});

// Memberships - add (lead flag) and remove.
describe('area members', () => {
  it('adds a member with the lead flag', async () => {
    const deps = makeDeps();
    await expect(addAreaMember({ areaId: AREA_ID, userId: USER_ID, isLead: 'on' }, deps)).resolves.toEqual({
      status: 'ok',
    });
    expect(deps.insertMember).toHaveBeenCalledWith({ areaId: AREA_ID, userId: USER_ID, isLead: true });
  });

  it('maps an inactive or foreign profile to MEMBER_REJECTED', async () => {
    const deps = makeDeps();
    deps.insertMember.mockRejectedValueOnce(new RepositoryError('area_members.rejected', 'AREA_MEMBER_INACTIVE'));
    await expect(addAreaMember({ areaId: AREA_ID, userId: USER_ID }, deps)).resolves.toEqual({
      status: 'failed',
      code: 'MEMBER_REJECTED',
      message: esAR.admin.errors.memberRejected,
    });
  });

  it('removes a member', async () => {
    const deps = makeDeps();
    await expect(removeAreaMember({ areaId: AREA_ID, userId: USER_ID }, deps)).resolves.toEqual({ status: 'ok' });
    expect(deps.deleteMember).toHaveBeenCalledWith({ areaId: AREA_ID, userId: USER_ID });
  });
});
