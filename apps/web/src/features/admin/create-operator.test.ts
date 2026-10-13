import type { Profile } from '@epuyen/shared';
import { esAR } from '@/i18n/es-AR';
import { RepositoryError } from '@/infrastructure/repositories/errors';
import { createOperator, type CreateOperatorDeps } from './create-operator';

// Fixtures - active admin of the Epuyén org, a new auth user id and a valid form.
const ORG_ID = '7d3c1f9e-2b4a-4c8d-9e1f-0a2b3c4d5e6f';
const AREA_ID = '5b0c8a4e-1f2d-4c3b-9a8e-7d6c5b4a3f21';
const NEW_USER_ID = '2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e';
const PASSWORD = 'clave-segura-1';

const admin: Profile = {
  id: '9e8d7c6b-5a4f-4e3d-8c2b-1a0f9e8d7c6b',
  orgId: ORG_ID,
  fullName: 'Admin',
  avatarPath: null,
  role: 'admin',
  isActive: true,
};

const validInput = {
  username: 'Inspector.Juan',
  fullName: 'Juan Pérez',
  role: 'operator',
  password: PASSWORD,
  areaId: AREA_ID,
};

// makeDeps - service-role ports as spies (username free, area in org, every write succeeds).
function makeDeps(caller: Profile = admin) {
  return {
    caller,
    orgSlug: 'epuyen',
    usernameExists: vi.fn<CreateOperatorDeps['usernameExists']>(async () => false),
    areaInOrg: vi.fn<CreateOperatorDeps['areaInOrg']>(async () => true),
    createAuthUser: vi.fn<CreateOperatorDeps['createAuthUser']>(async () => ({ id: NEW_USER_ID })),
    insertProfile: vi.fn<CreateOperatorDeps['insertProfile']>(async () => undefined),
    insertMembership: vi.fn<CreateOperatorDeps['insertMembership']>(async () => undefined),
    deleteAuthUser: vi.fn<CreateOperatorDeps['deleteAuthUser']>(async () => undefined),
    log: vi.fn<CreateOperatorDeps['log']>(),
  };
}

// noWrites - nothing reached Supabase Auth or the tables.
function expectNoWrites(deps: ReturnType<typeof makeDeps>) {
  expect(deps.createAuthUser).not.toHaveBeenCalled();
  expect(deps.insertProfile).not.toHaveBeenCalled();
  expect(deps.insertMembership).not.toHaveBeenCalled();
}

// Guard - only an active admin may create accounts (checked before any service-role call).
describe('createOperator - guard', () => {
  it.each([
    ['operator', { ...admin, role: 'operator' as const }],
    ['area lead', { ...admin, role: 'area_lead' as const }],
    ['inactive admin', { ...admin, isActive: false }],
  ])('returns FORBIDDEN for %s', async (_label, caller) => {
    const deps = makeDeps(caller);

    await expect(createOperator(validInput, deps)).resolves.toEqual({ status: 'forbidden', code: 'FORBIDDEN' });
    expect(deps.usernameExists).not.toHaveBeenCalled();
    expectNoWrites(deps);
  });
});

// Happy path - synthetic email, confirmed, profile in the admin org, initial membership.
describe('createOperator - success', () => {
  it('creates auth user, profile and membership', async () => {
    const deps = makeDeps();

    const result = await createOperator(validInput, deps);

    expect(result).toEqual({ status: 'ok', username: 'inspector.juan' });
    expect(deps.usernameExists).toHaveBeenCalledWith('inspector.juan');
    expect(deps.areaInOrg).toHaveBeenCalledWith(AREA_ID, ORG_ID);
    expect(deps.createAuthUser).toHaveBeenCalledWith({
      email: 'inspector.juan@users.epuyen.invalid',
      password: PASSWORD,
      emailConfirm: true,
    });
    expect(deps.insertProfile).toHaveBeenCalledWith({
      id: NEW_USER_ID,
      orgId: ORG_ID,
      username: 'inspector.juan',
      fullName: 'Juan Pérez',
      role: 'operator',
    });
    expect(deps.insertMembership).toHaveBeenCalledWith({ areaId: AREA_ID, userId: NEW_USER_ID });
    expect(deps.deleteAuthUser).not.toHaveBeenCalled();
  });

  it('skips the membership when no initial area is chosen', async () => {
    const deps = makeDeps();

    await expect(createOperator({ ...validInput, areaId: '' }, deps)).resolves.toMatchObject({ status: 'ok' });
    expect(deps.areaInOrg).not.toHaveBeenCalled();
    expect(deps.insertMembership).not.toHaveBeenCalled();
  });
});

// Validation - field errors, nothing created.
describe('createOperator - invalid input', () => {
  it('requires a password of at least 10 characters', async () => {
    const deps = makeDeps();

    await expect(createOperator({ ...validInput, password: 'corta-123' }, deps)).resolves.toEqual({
      status: 'invalid',
      fieldErrors: { password: esAR.admin.errors.passwordLength },
    });
    expectNoWrites(deps);
  });

  it('rejects an area outside the admin org', async () => {
    const deps = makeDeps();
    deps.areaInOrg.mockResolvedValueOnce(false);

    await expect(createOperator(validInput, deps)).resolves.toEqual({
      status: 'invalid',
      fieldErrors: { areaId: esAR.admin.errors.areaUnknown },
    });
    expectNoWrites(deps);
  });
});

// Duplicates - case-insensitive username, before or during creation.
describe('createOperator - duplicate username', () => {
  it('stops before Supabase Auth when the username exists (case-insensitive)', async () => {
    const deps = makeDeps();
    deps.usernameExists.mockResolvedValueOnce(true);

    await expect(createOperator({ ...validInput, username: 'ANA' }, deps)).resolves.toEqual({
      status: 'failed',
      code: 'USERNAME_TAKEN',
      message: esAR.admin.errors.usernameTaken,
    });
    expect(deps.usernameExists).toHaveBeenCalledWith('ana');
    expectNoWrites(deps);
  });

  it('maps an existing auth email to USERNAME_TAKEN', async () => {
    const deps = makeDeps();
    deps.createAuthUser.mockRejectedValueOnce(new RepositoryError('auth.email_exists', 'already registered'));

    await expect(createOperator(validInput, deps)).resolves.toMatchObject({ code: 'USERNAME_TAKEN' });
    expect(deps.insertProfile).not.toHaveBeenCalled();
  });

  it('deletes the auth user when the profile insert hits the unique username index', async () => {
    const deps = makeDeps();
    deps.insertProfile.mockRejectedValueOnce(new RepositoryError('profiles.username_taken', 'duplicate key'));

    await expect(createOperator(validInput, deps)).resolves.toMatchObject({ code: 'USERNAME_TAKEN' });
    expect(deps.deleteAuthUser).toHaveBeenCalledWith(NEW_USER_ID);
    expect(deps.insertMembership).not.toHaveBeenCalled();
  });
});

// Compensation - a failed profile or membership write removes the auth user (profile cascades).
describe('createOperator - compensating delete', () => {
  it('deletes the auth user when the profile insert fails', async () => {
    const deps = makeDeps();
    deps.insertProfile.mockRejectedValueOnce(new RepositoryError('profiles.write_failed', 'boom'));

    await expect(createOperator(validInput, deps)).resolves.toEqual({
      status: 'failed',
      code: 'FAILED',
      message: esAR.admin.errors.createFailed,
    });
    expect(deps.deleteAuthUser).toHaveBeenCalledWith(NEW_USER_ID);
  });

  it('deletes the auth user when the membership insert fails', async () => {
    const deps = makeDeps();
    deps.insertMembership.mockRejectedValueOnce(new RepositoryError('area_members.rejected', 'boom'));

    await expect(createOperator(validInput, deps)).resolves.toMatchObject({ status: 'failed', code: 'FAILED' });
    expect(deps.deleteAuthUser).toHaveBeenCalledWith(NEW_USER_ID);
  });

  it('still returns FAILED when the compensating delete itself fails', async () => {
    const deps = makeDeps();
    deps.insertProfile.mockRejectedValueOnce(new RepositoryError('profiles.write_failed', 'boom'));
    deps.deleteAuthUser.mockRejectedValueOnce(new Error('auth down'));

    await expect(createOperator(validInput, deps)).resolves.toMatchObject({ status: 'failed', code: 'FAILED' });
    expect(deps.log).toHaveBeenCalledWith(expect.objectContaining({ msg: 'create_operator_compensation_failed' }));
  });
});

// Secrets - the initial password never reaches logs or results.
describe('createOperator - password handling', () => {
  it('never passes the password to the logger or the result', async () => {
    const deps = makeDeps();
    deps.insertProfile.mockRejectedValueOnce(new RepositoryError('profiles.write_failed', `boom ${PASSWORD}`));
    deps.deleteAuthUser.mockRejectedValueOnce(new Error(`auth down ${PASSWORD}`));

    const result = await createOperator(validInput, deps);

    expect(deps.log).toHaveBeenCalled();
    expect(JSON.stringify(deps.log.mock.calls)).not.toContain(PASSWORD);
    expect(JSON.stringify(result)).not.toContain(PASSWORD);
  });
});
