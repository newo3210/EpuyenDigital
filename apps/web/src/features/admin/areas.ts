import type { Profile } from '@epuyen/shared';
import {
  areaMemberInputSchema,
  createAreaInputSchema,
  updateAreaInputSchema,
  type AreaMemberInput,
  type CreateAreaInput,
} from '@/contracts/admin';
import { esAR } from '@/i18n/es-AR';
import { RepositoryError } from '@/infrastructure/repositories/errors';
import { isActiveAdmin } from './guard';

const messages = esAR.admin.errors;

// Area admin ports - caller profile plus user-scoped repository writes (RLS: admin of the org).
export type AreaAdminDeps = {
  caller: Profile;
  insertArea: (orgId: string, area: CreateAreaInput) => Promise<{ id: string }>;
  updateArea: (areaId: string, patch: { name?: string; isActive?: boolean }) => Promise<void>;
  insertMember: (member: AreaMemberInput) => Promise<void>;
  deleteMember: (member: { areaId: string; userId: string }) => Promise<void>;
};

// Admin outcome - ok, field errors, forbidden caller, or a mapped failure code with es-AR copy.
export type AdminFieldErrors = Record<string, string>;
export type AreaAdminResult =
  | { status: 'ok' }
  | { status: 'invalid'; fieldErrors: AdminFieldErrors }
  | { status: 'forbidden'; code: 'FORBIDDEN' }
  | { status: 'failed'; code: 'SLUG_TAKEN' | 'MEMBER_REJECTED' | 'FAILED'; message: string };

const FORBIDDEN = { status: 'forbidden', code: 'FORBIDDEN' } as const;

// firstFieldErrors - one message per field from a Zod flatten.
export function firstFieldErrors(fieldErrors: Record<string, string[] | undefined>): AdminFieldErrors {
  return Object.fromEntries(
    Object.entries(fieldErrors).flatMap(([field, list]) => (list?.[0] ? [[field, list[0]]] : [])),
  );
}

// failure - repository error code mapped to a stable result code.
function failure(error: unknown): AreaAdminResult {
  const code = error instanceof RepositoryError ? error.code : '';
  if (code === 'areas.slug_taken') return { status: 'failed', code: 'SLUG_TAKEN', message: messages.slugTaken };
  if (code === 'area_members.rejected') {
    return { status: 'failed', code: 'MEMBER_REJECTED', message: messages.memberRejected };
  }
  return { status: 'failed', code: 'FAILED', message: messages.saveFailed };
}

// runWrite - repository write that never throws.
async function runWrite(write: () => Promise<unknown>): Promise<AreaAdminResult> {
  try {
    await write();
    return { status: 'ok' };
  } catch (error) {
    return failure(error);
  }
}

// createArea - new area in the caller's organization.
export async function createArea(input: unknown, deps: AreaAdminDeps): Promise<AreaAdminResult> {
  if (!isActiveAdmin(deps.caller)) return FORBIDDEN;
  const parsed = createAreaInputSchema.safeParse(input);
  if (!parsed.success) return { status: 'invalid', fieldErrors: firstFieldErrors(parsed.error.flatten().fieldErrors) };
  return runWrite(() => deps.insertArea(deps.caller.orgId, parsed.data));
}

// updateArea - rename and/or activate/deactivate; only provided fields are written.
export async function updateArea(input: unknown, deps: AreaAdminDeps): Promise<AreaAdminResult> {
  if (!isActiveAdmin(deps.caller)) return FORBIDDEN;
  const parsed = updateAreaInputSchema.safeParse(input);
  if (!parsed.success) return { status: 'invalid', fieldErrors: firstFieldErrors(parsed.error.flatten().fieldErrors) };
  const { areaId, name, isActive } = parsed.data;
  const patch = { ...(name !== undefined && { name }), ...(isActive !== undefined && { isActive }) };
  if (Object.keys(patch).length === 0) return { status: 'invalid', fieldErrors: { name: messages.invalid } };
  return runWrite(() => deps.updateArea(areaId, patch));
}

// addAreaMember - membership with lead flag (guard trigger rejects inactive / foreign profiles).
export async function addAreaMember(input: unknown, deps: AreaAdminDeps): Promise<AreaAdminResult> {
  if (!isActiveAdmin(deps.caller)) return FORBIDDEN;
  const parsed = areaMemberInputSchema.safeParse(input);
  if (!parsed.success) return { status: 'invalid', fieldErrors: firstFieldErrors(parsed.error.flatten().fieldErrors) };
  return runWrite(() => deps.insertMember(parsed.data));
}

// removeAreaMember - delete one membership.
export async function removeAreaMember(input: unknown, deps: AreaAdminDeps): Promise<AreaAdminResult> {
  if (!isActiveAdmin(deps.caller)) return FORBIDDEN;
  const parsed = areaMemberInputSchema.safeParse(input);
  if (!parsed.success) return { status: 'invalid', fieldErrors: firstFieldErrors(parsed.error.flatten().fieldErrors) };
  return runWrite(() => deps.deleteMember({ areaId: parsed.data.areaId, userId: parsed.data.userId }));
}
