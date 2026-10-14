'use server';

import { revalidatePath } from 'next/cache';
import type { Profile } from '@epuyen/shared';
import { areaSlugSchema } from '@/contracts/registrations';
import { getCurrentOperator } from '@/features/auth/server';
import { logServerError } from '@/features/errors/server';
import { esAR } from '@/i18n/es-AR';
import {
  resetRegistrationSession,
  retryFailedJob,
  rotateLineWebhookSecret,
  setBotSendMode,
} from '@/infrastructure/repositories/bot-ops';
import { createServerSupabase } from '@/infrastructure/supabase/server';
import { resetSession, retryJob, rotateSecret, setSendMode, type BotOpResult } from './operations';
import { botOpsErrorMessage } from './view-model';

const copy = esAR.bot;

// Bot form state - outcome message; `secret` carries the rotated plaintext to this response only.
export type BotOpsFormState = {
  status?: 'ok' | 'error';
  message?: string;
  secret?: string;
};

// formValues - FormData as a plain object of string values.
function formValues(formData: FormData): Record<string, string> {
  const values: Record<string, string> = {};
  formData.forEach((value, key) => {
    if (typeof value === 'string') values[key] = value;
  });
  return values;
}

// revalidateBotPage - refresh the Bot page of the submitted area (slug validated before building the path).
function revalidateBotPage(values: Record<string, string>): void {
  const slug = areaSlugSchema.safeParse(values.areaSlug);
  if (slug.success) revalidatePath(`/areas/${slug.data}/bot`);
}

// toFormState - failures to es-AR messages; unexpected failures are logged by code only.
function toFormState(result: BotOpResult, caller: Profile, okMessage: string, values: Record<string, string>): BotOpsFormState {
  if (result.status === 'invalid') {
    return { status: 'error', message: result.reason === 'confirmation' ? copy.errors.confirmation : copy.errors.invalid };
  }
  if (result.status === 'rejected') return { status: 'error', message: botOpsErrorMessage(result.code) };
  if (result.status === 'failed') {
    void logServerError({
      source: 'web',
      message: 'bot_ops_action_failed',
      details: { code: result.code },
      traceId: crypto.randomUUID(),
      orgId: caller.orgId,
      userId: caller.id,
    });
    return { status: 'error', message: copy.errors.failed };
  }
  revalidateBotPage(values);
  return { status: 'ok', message: okMessage };
}

// Send-mode action - pause (dry_run) or resume (production, typed word); admin-only in the use case and SQL.
export async function setSendModeAction(_previous: BotOpsFormState, formData: FormData): Promise<BotOpsFormState> {
  const caller = await getCurrentOperator();
  const supabase = await createServerSupabase();
  const values = formValues(formData);
  const result = await setSendMode(values, {
    caller,
    setSendMode: (mode, expectedUpdatedAt) => setBotSendMode(supabase, mode, expectedUpdatedAt),
  });
  const okMessage = result.status === 'ok' && result.sendMode === 'dry_run' ? copy.sendMode.paused : copy.sendMode.resumed;
  return toFormState(result, caller, okMessage, values);
}

// Rotation action - the plaintext is returned in this response only; it is never logged or stored by the app.
export async function rotateSecretAction(_previous: BotOpsFormState, formData: FormData): Promise<BotOpsFormState> {
  const caller = await getCurrentOperator();
  const supabase = await createServerSupabase();
  const values = formValues(formData);
  const result = await rotateSecret(values, { caller, rotate: (lineId) => rotateLineWebhookSecret(supabase, lineId) });
  if (result.status !== 'ok') return toFormState(result, caller, '', values);
  revalidateBotPage(values);
  return { status: 'ok', secret: result.secret };
}

// Retry / reset actions - admins and area leads; role and area are enforced by the SQL functions.
export async function retryJobAction(_previous: BotOpsFormState, formData: FormData): Promise<BotOpsFormState> {
  const caller = await getCurrentOperator();
  const supabase = await createServerSupabase();
  const values = formValues(formData);
  const result = await retryJob(values, { retry: (jobId) => retryFailedJob(supabase, jobId) });
  return toFormState(result, caller, copy.jobs.retryDone, values);
}

export async function resetSessionAction(_previous: BotOpsFormState, formData: FormData): Promise<BotOpsFormState> {
  const caller = await getCurrentOperator();
  const supabase = await createServerSupabase();
  const values = formValues(formData);
  const result = await resetSession(values, {
    reset: (sessionId, expectedStep) => resetRegistrationSession(supabase, sessionId, expectedStep),
  });
  return toFormState(result, caller, copy.sessions.resetDone, values);
}
