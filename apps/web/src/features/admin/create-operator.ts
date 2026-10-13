import { redactText, usernameToAuthEmail, type Profile, type Role } from '@epuyen/shared';
import { createOperatorInputSchema } from '@/contracts/admin';
import { esAR } from '@/i18n/es-AR';
import { RepositoryError } from '@/infrastructure/repositories/errors';
import { firstFieldErrors, type AdminFieldErrors } from './areas';
import { isActiveAdmin } from './guard';

const messages = esAR.admin.errors;

// Create-operator ports - service-role Auth Admin API and table writes, plus a code-only logger.
export type CreateOperatorDeps = {
  caller: Profile;
  orgSlug: string;
  usernameExists: (username: string) => Promise<boolean>;
  areaInOrg: (areaId: string, orgId: string) => Promise<boolean>;
  createAuthUser: (params: { email: string; password: string; emailConfirm: true }) => Promise<{ id: string }>;
  insertProfile: (profile: { id: string; orgId: string; username: string; fullName: string; role: Role }) => Promise<void>;
  insertMembership: (membership: { areaId: string; userId: string }) => Promise<void>;
  deleteAuthUser: (userId: string) => Promise<void>;
  log: (entry: { msg: string; code: string }) => void;
};

// Create-operator outcome - created username, field errors, forbidden caller or a mapped failure.
export type CreateOperatorResult =
  | { status: 'ok'; username: string }
  | { status: 'invalid'; fieldErrors: AdminFieldErrors }
  | { status: 'forbidden'; code: 'FORBIDDEN' }
  | { status: 'failed'; code: 'USERNAME_TAKEN' | 'FAILED'; message: string };

const USERNAME_TAKEN = { status: 'failed', code: 'USERNAME_TAKEN', message: messages.usernameTaken } as const;
const FAILED = { status: 'failed', code: 'FAILED', message: messages.createFailed } as const;
const TAKEN_CODES = new Set(['auth.email_exists', 'profiles.username_taken']);

// errorCode - repository code, or a redacted message for unexpected errors (never the password).
function errorCode(error: unknown, password: string): string {
  if (error instanceof RepositoryError) return error.code;
  const message = error instanceof Error ? error.message : String(error);
  return redactText(message.split(password).join('[redacted]')).slice(0, 200);
}

// compensate - remove the half-created auth user (its profile and memberships cascade).
async function compensate(userId: string, deps: CreateOperatorDeps, password: string): Promise<void> {
  try {
    await deps.deleteAuthUser(userId);
  } catch (error) {
    deps.log({ msg: 'create_operator_compensation_failed', code: errorCode(error, password) });
  }
}

// createOperator - active admin only; auth user with synthetic email, profile, optional first membership (D16).
export async function createOperator(input: unknown, deps: CreateOperatorDeps): Promise<CreateOperatorResult> {
  if (!isActiveAdmin(deps.caller)) return { status: 'forbidden', code: 'FORBIDDEN' };

  const parsed = createOperatorInputSchema.safeParse(input);
  if (!parsed.success) return { status: 'invalid', fieldErrors: firstFieldErrors(parsed.error.flatten().fieldErrors) };
  const { username, fullName, role, password, areaId } = parsed.data;

  if (await deps.usernameExists(username)) return USERNAME_TAKEN;
  if (areaId && !(await deps.areaInOrg(areaId, deps.caller.orgId))) {
    return { status: 'invalid', fieldErrors: { areaId: messages.areaUnknown } };
  }

  let userId: string;
  try {
    const created = await deps.createAuthUser({
      email: usernameToAuthEmail(username, deps.orgSlug),
      password,
      emailConfirm: true,
    });
    userId = created.id;
  } catch (error) {
    const code = errorCode(error, password);
    if (TAKEN_CODES.has(code)) return USERNAME_TAKEN;
    deps.log({ msg: 'create_operator_auth_failed', code });
    return FAILED;
  }

  try {
    await deps.insertProfile({ id: userId, orgId: deps.caller.orgId, username, fullName, role });
    if (areaId) await deps.insertMembership({ areaId, userId });
  } catch (error) {
    const code = errorCode(error, password);
    deps.log({ msg: 'create_operator_write_failed', code });
    await compensate(userId, deps, password);
    return TAKEN_CODES.has(code) ? USERNAME_TAKEN : FAILED;
  }

  return { status: 'ok', username };
}
