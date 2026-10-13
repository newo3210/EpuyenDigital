import type { Role } from '@epuyen/shared';
import { RepositoryError, type DbClient } from './errors';

// Operator read model - admin list row (username is the login identifier, D16).
export type OperatorSummary = { id: string; username: string; fullName: string; role: Role; isActive: boolean };

// Write shapes - Auth Admin API attributes and the profile row of a new operator.
export type NewAuthUser = { email: string; password: string; emailConfirm: true };
export type NewOperatorProfile = { id: string; orgId: string; username: string; fullName: string; role: Role };

const UNIQUE_VIOLATION = '23505';

// listOrgOperators - every profile of the org ordered by username.
export async function listOrgOperators(client: DbClient, orgId: string): Promise<OperatorSummary[]> {
  const { data, error } = await client
    .from('profiles')
    .select('id, username, full_name, role, is_active')
    .eq('org_id', orgId)
    .order('username');
  if (error) throw new RepositoryError('profiles.read_failed', error.message);
  return (data ?? []).map((row) => ({
    id: row.id,
    username: row.username,
    fullName: row.full_name,
    role: row.role,
    isActive: row.is_active,
  }));
}

// usernameExists - global lookup (service role); usernames are lowercase by check constraint.
export async function usernameExists(client: DbClient, username: string): Promise<boolean> {
  const { data, error } = await client.from('profiles').select('id').eq('username', username).limit(1);
  if (error) throw new RepositoryError('profiles.read_failed', error.message);
  return (data ?? []).length > 0;
}

// createOperatorAuthUser - confirmed auth user via the Auth Admin API; driver messages are never logged with the password.
export async function createOperatorAuthUser(client: DbClient, user: NewAuthUser): Promise<{ id: string }> {
  const { data, error } = await client.auth.admin.createUser({
    email: user.email,
    password: user.password,
    email_confirm: user.emailConfirm,
  });
  if (error || !data.user) {
    if (error?.code === 'email_exists') throw new RepositoryError('auth.email_exists', 'email already registered');
    throw new RepositoryError('auth.create_failed', `status ${error?.status ?? 'unknown'}`);
  }
  return { id: data.user.id };
}

// deleteOperatorAuthUser - compensation for a half-created operator (profile and memberships cascade).
export async function deleteOperatorAuthUser(client: DbClient, userId: string): Promise<void> {
  const { error } = await client.auth.admin.deleteUser(userId);
  if (error) throw new RepositoryError('auth.delete_failed', `status ${error.status ?? 'unknown'}`);
}

// insertOperatorProfile - profile row for a new auth user; unique username violation maps to profiles.username_taken.
export async function insertOperatorProfile(client: DbClient, profile: NewOperatorProfile): Promise<void> {
  const { error } = await client.from('profiles').insert({
    id: profile.id,
    org_id: profile.orgId,
    username: profile.username,
    full_name: profile.fullName,
    role: profile.role,
  });
  if (error) {
    const code = error.code === UNIQUE_VIOLATION ? 'profiles.username_taken' : 'profiles.write_failed';
    throw new RepositoryError(code, error.message);
  }
}
