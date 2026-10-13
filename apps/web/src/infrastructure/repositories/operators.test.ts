import { describe, expect, it } from 'vitest';
import { createSupabaseMock } from '@/test/supabase-mock';
import {
  createOperatorAuthUser,
  deleteOperatorAuthUser,
  insertOperatorProfile,
  listOrgOperators,
  usernameExists,
} from './operators';

// Fixtures - one organization and one operator.
const ORG_ID = '7d3c1f9e-2b4a-4c8d-9e1f-0a2b3c4d5e6f';
const USER_ID = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';
const PASSWORD = 'clave-segura-1';

// Operator list - org profiles by username.
describe('listOrgOperators', () => {
  it('maps profiles to operator summaries', async () => {
    const mock = createSupabaseMock();
    mock.queue('profiles', {
      data: [{ id: USER_ID, username: 'inspector.juan', full_name: 'Juan Pérez', role: 'operator', is_active: true }],
      error: null,
    });

    await expect(listOrgOperators(mock.client, ORG_ID)).resolves.toEqual([
      { id: USER_ID, username: 'inspector.juan', fullName: 'Juan Pérez', role: 'operator', isActive: true },
    ]);
    expect(mock.callsFor('profiles')).toEqual([
      { method: 'select', args: ['id, username, full_name, role, is_active'] },
      { method: 'eq', args: ['org_id', ORG_ID] },
      { method: 'order', args: ['username'] },
    ]);
  });

  it('throws profiles.read_failed on error', async () => {
    const mock = createSupabaseMock();
    mock.queue('profiles', { data: null, error: { message: 'boom' } });
    await expect(listOrgOperators(mock.client, ORG_ID)).rejects.toMatchObject({ code: 'profiles.read_failed' });
  });
});

// Username lookup - usernames are stored lowercase (check constraint), unique across all orgs.
describe('usernameExists', () => {
  it('returns true when a profile has the username', async () => {
    const mock = createSupabaseMock();
    mock.queue('profiles', { data: [{ id: USER_ID }], error: null });

    await expect(usernameExists(mock.client, 'inspector.juan')).resolves.toBe(true);
    expect(mock.callsFor('profiles')).toEqual([
      { method: 'select', args: ['id'] },
      { method: 'eq', args: ['username', 'inspector.juan'] },
      { method: 'limit', args: [1] },
    ]);
  });

  it('returns false when none does', async () => {
    const mock = createSupabaseMock();
    mock.queue('profiles', { data: [], error: null });
    await expect(usernameExists(mock.client, 'nadie')).resolves.toBe(false);
  });
});

// Auth Admin API - confirmed user with synthetic email; duplicate email maps to auth.email_exists.
describe('createOperatorAuthUser', () => {
  it('creates a confirmed auth user and returns its id', async () => {
    const mock = createSupabaseMock();
    mock.queueAdminAuth('createUser', { data: { user: { id: USER_ID } }, error: null });

    await expect(
      createOperatorAuthUser(mock.client, { email: 'inspector.juan@users.epuyen.invalid', password: PASSWORD, emailConfirm: true }),
    ).resolves.toEqual({ id: USER_ID });
    expect(mock.authCalls).toEqual([
      {
        method: 'admin.createUser',
        args: [{ email: 'inspector.juan@users.epuyen.invalid', password: PASSWORD, email_confirm: true }],
      },
    ]);
  });

  it('maps email_exists to auth.email_exists', async () => {
    const mock = createSupabaseMock();
    mock.queueAdminAuth('createUser', {
      data: { user: null },
      error: { message: 'A user with this email address has already been registered', code: 'email_exists', status: 422 },
    });
    await expect(
      createOperatorAuthUser(mock.client, { email: 'x@users.epuyen.invalid', password: PASSWORD, emailConfirm: true }),
    ).rejects.toMatchObject({ code: 'auth.email_exists' });
  });

  it('maps other failures to auth.create_failed without echoing the password', async () => {
    const mock = createSupabaseMock();
    mock.queueAdminAuth('createUser', { data: { user: null }, error: { message: `weak ${PASSWORD}`, status: 500 } });

    const error = await createOperatorAuthUser(mock.client, {
      email: 'x@users.epuyen.invalid',
      password: PASSWORD,
      emailConfirm: true,
    }).catch((caught: Error) => caught);

    expect(error).toMatchObject({ code: 'auth.create_failed' });
    expect((error as Error).message).not.toContain(PASSWORD);
  });
});

describe('deleteOperatorAuthUser', () => {
  it('deletes the auth user by id', async () => {
    const mock = createSupabaseMock();
    await deleteOperatorAuthUser(mock.client, USER_ID);
    expect(mock.authCalls).toEqual([{ method: 'admin.deleteUser', args: [USER_ID] }]);
  });

  it('throws auth.delete_failed on error', async () => {
    const mock = createSupabaseMock();
    mock.queueAdminAuth('deleteUser', { data: { user: null }, error: { message: 'boom', status: 500 } });
    await expect(deleteOperatorAuthUser(mock.client, USER_ID)).rejects.toMatchObject({ code: 'auth.delete_failed' });
  });
});

// Profile insert - username unique index violation maps to profiles.username_taken.
describe('insertOperatorProfile', () => {
  const profile = { id: USER_ID, orgId: ORG_ID, username: 'inspector.juan', fullName: 'Juan Pérez', role: 'operator' as const };

  it('inserts the profile row', async () => {
    const mock = createSupabaseMock();
    mock.queue('profiles', { data: null, error: null });

    await insertOperatorProfile(mock.client, profile);

    expect(mock.callsFor('profiles')).toEqual([
      {
        method: 'insert',
        args: [{ id: USER_ID, org_id: ORG_ID, username: 'inspector.juan', full_name: 'Juan Pérez', role: 'operator' }],
      },
    ]);
  });

  it('maps a unique violation to profiles.username_taken', async () => {
    const mock = createSupabaseMock();
    mock.queue('profiles', { data: null, error: { message: 'duplicate', code: '23505' } });
    await expect(insertOperatorProfile(mock.client, profile)).rejects.toMatchObject({ code: 'profiles.username_taken' });
  });

  it('maps other errors to profiles.write_failed', async () => {
    const mock = createSupabaseMock();
    mock.queue('profiles', { data: null, error: { message: 'check', code: '23514' } });
    await expect(insertOperatorProfile(mock.client, profile)).rejects.toMatchObject({ code: 'profiles.write_failed' });
  });
});
