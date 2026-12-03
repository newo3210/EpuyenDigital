'use server';

import { revalidatePath } from 'next/cache';
import type { Profile } from '@epuyen/shared';
import { areaSlugSchema } from '@/contracts/registrations';
import { getCurrentOperator } from '@/features/auth/server';
import { logServerError } from '@/features/errors/server';
import { esAR } from '@/i18n/es-AR';
import {
  markAnimalDeceased,
  recordAnimalAttentionCall,
  recordAnimalInfraction,
  recordAnimalRabies,
  voidAnimalAttentionCall,
} from '@/infrastructure/repositories/enforcement';
import { removeInspectoriaFile, uploadInspectoriaFile } from '@/infrastructure/storage/inspectoria-files';
import { createServerSupabase } from '@/infrastructure/supabase/server';
import {
  markDeceased,
  recordAttentionCall,
  recordInfraction,
  recordRabies,
  voidAttentionCall,
  type EnforcementResult,
} from './operations';
import { enforcementErrorMessage } from './view-model';

const copy = esAR.registrations.enforcement;

export type EnforcementFormState = { status?: 'ok' | 'error'; message?: string };

function formValues(formData: FormData): Record<string, string> {
  const values: Record<string, string> = {};
  formData.forEach((value, key) => {
    if (typeof value === 'string') values[key] = value;
  });
  return values;
}

function revalidateAnimal(values: Record<string, string>): void {
  const slug = areaSlugSchema.safeParse(values.areaSlug);
  const animalId = values.animalId;
  if (slug.success && animalId) {
    revalidatePath(`/areas/${slug.data}/registrations/${animalId}`);
    revalidatePath(`/areas/${slug.data}/registrations`);
  }
}

function toFormState(result: EnforcementResult, caller: Profile, values: Record<string, string>): EnforcementFormState {
  if (result.status === 'invalid') return { status: 'error', message: copy.errors.invalid };
  if (result.status === 'rejected') return { status: 'error', message: enforcementErrorMessage(result.code) };
  if (result.status === 'failed') {
    void logServerError({
      source: 'web',
      message: 'enforcement_action_failed',
      details: { code: result.code },
      traceId: crypto.randomUUID(),
      orgId: caller.orgId,
      userId: caller.id,
    });
    return { status: 'error', message: copy.errors.failed };
  }
  revalidateAnimal(values);
  return { status: 'ok' };
}

async function readUpload(formData: FormData): Promise<{ bytes: Uint8Array; name: string } | null> {
  const file = formData.get('file');
  if (!(file instanceof File) || file.size === 0) return null;
  return { bytes: new Uint8Array(await file.arrayBuffer()), name: file.name };
}

export async function recordAttentionCallAction(
  _previous: EnforcementFormState,
  formData: FormData,
): Promise<EnforcementFormState> {
  const caller = await getCurrentOperator();
  const supabase = await createServerSupabase();
  const values = formValues(formData);
  const result = await recordAttentionCall(values, {
    record: (animalId) => recordAnimalAttentionCall(supabase, animalId),
  });
  return toFormState(result, caller, values);
}

export async function voidAttentionCallAction(
  _previous: EnforcementFormState,
  formData: FormData,
): Promise<EnforcementFormState> {
  const caller = await getCurrentOperator();
  const supabase = await createServerSupabase();
  const values = formValues(formData);
  const result = await voidAttentionCall(values, {
    voidCall: (callId, reason) => voidAnimalAttentionCall(supabase, callId, reason),
  });
  return toFormState(result, caller, values);
}

export async function recordInfractionAction(
  _previous: EnforcementFormState,
  formData: FormData,
): Promise<EnforcementFormState> {
  const caller = await getCurrentOperator();
  const supabase = await createServerSupabase();
  const values = formValues(formData);
  const file = await readUpload(formData);
  if (!file) return { status: 'error', message: copy.errors.INVALID_FILE };
  const result = await recordInfraction(values, file, {
    animalId: values.animalId ?? '',
    orgId: caller.orgId,
    areaId: values.areaId ?? '',
    generateId: () => crypto.randomUUID(),
    uploadObject: (path, bytes, contentType) => uploadInspectoriaFile(supabase, path, bytes, contentType),
    removeObject: (path) => removeInspectoriaFile(supabase, path),
    record: (input) => recordAnimalInfraction(supabase, { animalId: values.animalId ?? '', ...input }),
  });
  return toFormState(result, caller, values);
}

export async function recordRabiesAction(
  _previous: EnforcementFormState,
  formData: FormData,
): Promise<EnforcementFormState> {
  const caller = await getCurrentOperator();
  const supabase = await createServerSupabase();
  const values = formValues(formData);
  const file = await readUpload(formData);
  if (!file) return { status: 'error', message: copy.errors.INVALID_FILE };
  const result = await recordRabies(values, file, {
    animalId: values.animalId ?? '',
    orgId: caller.orgId,
    areaId: values.areaId ?? '',
    generateId: () => crypto.randomUUID(),
    uploadObject: (path, bytes, contentType) => uploadInspectoriaFile(supabase, path, bytes, contentType),
    removeObject: (path) => removeInspectoriaFile(supabase, path),
    record: (input) => recordAnimalRabies(supabase, { animalId: values.animalId ?? '', ...input }),
  });
  return toFormState(result, caller, values);
}

export async function markDeceasedAction(
  _previous: EnforcementFormState,
  formData: FormData,
): Promise<EnforcementFormState> {
  const caller = await getCurrentOperator();
  const supabase = await createServerSupabase();
  const values = formValues(formData);
  const result = await markDeceased(values, {
    mark: (animalId, deceasedOn, expectedStatus) =>
      markAnimalDeceased(supabase, { animalId, deceasedOn, expectedStatus }),
  });
  return toFormState(result, caller, values);
}
