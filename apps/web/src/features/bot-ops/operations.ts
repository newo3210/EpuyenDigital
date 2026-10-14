import type { PanelSendMode, Profile } from '@epuyen/shared';
import {
  botSendModeInputSchema,
  isBotOpsErrorCode,
  resetSessionInputSchema,
  retryJobInputSchema,
  rotateSecretInputSchema,
  type BotOpsErrorCode,
} from '@/contracts/bot-ops';
import { RepositoryError } from '@/infrastructure/repositories/errors';
import { canManageBot } from './permissions';

// Operation outcome - ok, rejected input (missing confirmation word vs other), a D5 code, or a failure code for logs.
type Failure =
  | { status: 'invalid'; reason: 'input' | 'confirmation' }
  | { status: 'rejected'; code: BotOpsErrorCode }
  | { status: 'failed'; code: string };

export type SetSendModeResult = { status: 'ok'; sendMode: PanelSendMode } | Failure;
export type RotateSecretResult = { status: 'ok'; secret: string } | Failure;
export type BotOpResult = { status: 'ok' } | Failure;

type Caller = Pick<Profile, 'role' | 'isActive'>;

// Operation ports - one RPC wrapper each; the caller is only needed for admin-only operations.
export type SetSendModeDeps = { caller: Caller; setSendMode: (mode: PanelSendMode, expectedUpdatedAt: string | null) => Promise<void> };
export type RotateSecretDeps = { caller: Caller; rotate: (lineId: string) => Promise<string> };
export type RetryJobDeps = { retry: (jobId: string) => Promise<void> };
export type ResetSessionDeps = { reset: (sessionId: string, expectedStep: string) => Promise<void> };

// toFailure - D5 codes become rejected; other repository codes and unexpected throws stay generic.
function toFailure(error: unknown): Failure {
  if (error instanceof RepositoryError) {
    return isBotOpsErrorCode(error.code) ? { status: 'rejected', code: error.code } : { status: 'failed', code: error.code };
  }
  return { status: 'failed', code: 'unexpected' };
}

// isMissingConfirmation - production chosen but the typed word is absent or wrong.
function isMissingConfirmation(input: unknown): boolean {
  return typeof input === 'object' && input !== null && (input as { sendMode?: unknown }).sendMode === 'production';
}

// setSendMode - admin-only kill switch; production only with the typed confirmation word.
export async function setSendMode(input: unknown, deps: SetSendModeDeps): Promise<SetSendModeResult> {
  if (!canManageBot(deps.caller)) return { status: 'rejected', code: 'FORBIDDEN' };
  const parsed = botSendModeInputSchema.safeParse(input);
  if (!parsed.success) {
    return { status: 'invalid', reason: isMissingConfirmation(input) ? 'confirmation' : 'input' };
  }

  try {
    await deps.setSendMode(parsed.data.sendMode, parsed.data.expectedUpdatedAt);
    return { status: 'ok', sendMode: parsed.data.sendMode };
  } catch (error) {
    return toFailure(error);
  }
}

// rotateSecret - admin-only; the plaintext goes back to the caller once and is never stored by the app.
export async function rotateSecret(input: unknown, deps: RotateSecretDeps): Promise<RotateSecretResult> {
  if (!canManageBot(deps.caller)) return { status: 'rejected', code: 'FORBIDDEN' };
  const parsed = rotateSecretInputSchema.safeParse(input);
  if (!parsed.success) return { status: 'invalid', reason: 'input' };

  try {
    return { status: 'ok', secret: await deps.rotate(parsed.data.lineId) };
  } catch (error) {
    return toFailure(error);
  }
}

// retryJob - failed → pending; role and area are checked by retry_failed_job.
export async function retryJob(input: unknown, deps: RetryJobDeps): Promise<BotOpResult> {
  const parsed = retryJobInputSchema.safeParse(input);
  if (!parsed.success) return { status: 'invalid', reason: 'input' };

  try {
    await deps.retry(parsed.data.jobId);
    return { status: 'ok' };
  } catch (error) {
    return toFailure(error);
  }
}

// resetSession - expire a stuck session at the step the operator saw; reset_registration_session checks role/area.
export async function resetSession(input: unknown, deps: ResetSessionDeps): Promise<BotOpResult> {
  const parsed = resetSessionInputSchema.safeParse(input);
  if (!parsed.success) return { status: 'invalid', reason: 'input' };

  try {
    await deps.reset(parsed.data.sessionId, parsed.data.expectedStep);
    return { status: 'ok' };
  } catch (error) {
    return toFailure(error);
  }
}
