'use server';

import { revalidatePath } from 'next/cache';
import type { Profile } from '@epuyen/shared';
import { requirePageRole } from '@/features/auth/server';
import { logServerError } from '@/features/errors/server';
import { esAR } from '@/i18n/es-AR';
import { readAuthOrgSlug } from '@/infrastructure/env';
import {
  areaBelongsToOrg,
  deleteAreaMember,
  insertArea,
  updateArea as updateAreaRow,
  upsertAreaMember,
} from '@/infrastructure/repositories/areas';
import {
  createOperatorAuthUser,
  deleteOperatorAuthUser,
  insertOperatorProfile,
  usernameExists,
} from '@/infrastructure/repositories/operators';
import { createAdminSupabase } from '@/infrastructure/supabase/admin';
import { createServerSupabase } from '@/infrastructure/supabase/server';
import {
  addAreaMember,
  createArea,
  removeAreaMember,
  updateArea,
  type AreaAdminDeps,
  type AreaAdminResult,
} from './areas';
import { createOperator, type CreateOperatorResult } from './create-operator';

const copy = esAR.admin;

// Admin form state - outcome message plus per-field errors (useActionState).
export type AdminFormState = {
  status?: 'ok' | 'error';
  message?: string;
  fieldErrors?: Record<string, string>;
};

// formValues - FormData as a plain object of string values (files ignored).
function formValues(formData: FormData): Record<string, string> {
  const values: Record<string, string> = {};
  formData.forEach((value, key) => {
    if (typeof value === 'string') values[key] = value;
  });
  return values;
}

// toFormState - use-case result to form state; ok results revalidate the admin pages.
function toFormState(result: AreaAdminResult | CreateOperatorResult, okMessage: string): AdminFormState {
  if (result.status === 'invalid') return { status: 'error', message: copy.errors.invalid, fieldErrors: result.fieldErrors };
  if (result.status === 'forbidden') return { status: 'error', message: copy.errors.forbidden };
  if (result.status === 'failed') return { status: 'error', message: result.message };
  revalidatePath('/admin', 'layout');
  return { status: 'ok', message: okMessage };
}

// areaDeps - user-scoped client so RLS (active admin of the org) applies to every area write.
async function areaDeps(caller: Profile): Promise<AreaAdminDeps> {
  const supabase = await createServerSupabase();
  return {
    caller,
    insertArea: (orgId, area) => insertArea(supabase, orgId, area),
    updateArea: (areaId, patch) => updateAreaRow(supabase, areaId, patch),
    insertMember: (member) => upsertAreaMember(supabase, member),
    deleteMember: (member) => deleteAreaMember(supabase, member),
  };
}

// Area actions - create, rename/toggle, add member, remove member.
export async function createAreaAction(_previous: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const caller = await requirePageRole(['admin']);
  return toFormState(await createArea(formValues(formData), await areaDeps(caller)), copy.areas.created);
}

export async function updateAreaAction(_previous: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const caller = await requirePageRole(['admin']);
  return toFormState(await updateArea(formValues(formData), await areaDeps(caller)), copy.areas.saved);
}

export async function addAreaMemberAction(_previous: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const caller = await requirePageRole(['admin']);
  return toFormState(await addAreaMember(formValues(formData), await areaDeps(caller)), copy.areas.saved);
}

export async function removeAreaMemberAction(_previous: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const caller = await requirePageRole(['admin']);
  return toFormState(await removeAreaMember(formValues(formData), await areaDeps(caller)), copy.areas.saved);
}

// Create-operator action - service role only after the admin guard (Auth Admin API has no RLS).
export async function createOperatorAction(_previous: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const caller = await requirePageRole(['admin']);
  const admin = createAdminSupabase();

  const result = await createOperator(formValues(formData), {
    caller,
    orgSlug: readAuthOrgSlug(),
    usernameExists: (username) => usernameExists(admin, username),
    areaInOrg: (areaId, orgId) => areaBelongsToOrg(admin, areaId, orgId),
    createAuthUser: (user) => createOperatorAuthUser(admin, user),
    insertProfile: (profile) => insertOperatorProfile(admin, profile),
    insertMembership: (membership) => upsertAreaMember(admin, { ...membership, isLead: false }),
    deleteAuthUser: (userId) => deleteOperatorAuthUser(admin, userId),
    log: (entry) =>
      void logServerError({
        source: 'web',
        message: entry.msg,
        details: { code: entry.code },
        traceId: crypto.randomUUID(),
        orgId: caller.orgId,
        userId: caller.id,
      }),
  });

  return toFormState(result, copy.operators.created);
}
