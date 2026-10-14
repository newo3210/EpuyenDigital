'use client';

import { startTransition, useActionState, useId, useState, type FormEvent } from 'react';
import { PRODUCTION_CONFIRMATION } from '@epuyen/shared';
import { setSendModeAction, type BotOpsFormState } from '@/features/bot-ops/actions';
import { sendModeLabel } from '@/features/bot-ops/view-model';
import { esAR } from '@/i18n/es-AR';
import { INPUT_CLASS, PRIMARY_BUTTON_CLASS } from '@/presentation/admin/admin-action-form';
import { ConfirmActionForm } from './confirm-action-form';

const copy = esAR.bot.sendMode;
const INITIAL_STATE: BotOpsFormState = {};

// Switch props - effective mode (null = no settings row, worker treats it as dry_run), lock timestamp, admin flag.
type SendModeSwitchProps = {
  sendMode: string | null;
  allowlistSize: number;
  updatedAt: string | null;
  canManage: boolean;
  areaSlug: string;
};

// Send-mode switch - "Pausar envíos" with one confirmation; resume only after typing "production".
export function SendModeSwitch({ sendMode, allowlistSize, updatedAt, canManage, areaSlug }: SendModeSwitchProps) {
  const mode = sendMode ?? 'dry_run';
  const expectedUpdatedAt = updatedAt ?? '';

  return (
    <section aria-labelledby="send-mode-title" className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4">
      <h2 id="send-mode-title" className="font-semibold">
        {copy.title}
      </h2>

      {/* Current mode - allowlist is shown read-only with its size (not editable from the panel). */}
      <p className="text-sm">
        {copy.current}: <strong>{sendModeLabel(mode)}</strong>
        {mode === 'allowlist' && <span className="text-muted"> ({allowlistSize})</span>}
      </p>

      {!canManage && <p className="text-sm text-muted">{copy.readOnly}</p>}

      {/* Pause - available whenever messages may still go out. */}
      {canManage && mode !== 'dry_run' && (
        <ConfirmActionForm
          action={setSendModeAction}
          fields={{ sendMode: 'dry_run', expectedUpdatedAt, areaSlug }}
          triggerLabel={copy.pause}
          confirmText={copy.pauseConfirm}
        />
      )}

      {/* Resume - typed confirmation word required before the button enables. */}
      {canManage && mode !== 'production' && <ResumeForm expectedUpdatedAt={expectedUpdatedAt} areaSlug={areaSlug} />}
    </section>
  );
}

// Resume form props - lock timestamp and area slug for revalidation.
type ResumeFormProps = { expectedUpdatedAt: string; areaSlug: string };

// Resume form - production only when the input reads exactly "production".
function ResumeForm({ expectedUpdatedAt, areaSlug }: ResumeFormProps) {
  const [state, formAction, pending] = useActionState(setSendModeAction, INITIAL_STATE);
  const [typed, setTyped] = useState('');
  const inputId = useId();
  const confirmed = typed.trim() === PRODUCTION_CONFIRMATION;

  // Submit handler - native FormData; clears the typed word after sending.
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!confirmed) return;
    const formData = new FormData(event.currentTarget);
    setTyped('');
    startTransition(() => formAction(formData));
  };

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2">
      <input type="hidden" name="sendMode" value="production" />
      <input type="hidden" name="expectedUpdatedAt" value={expectedUpdatedAt} />
      <input type="hidden" name="areaSlug" value={areaSlug} />

      <label htmlFor={inputId} className="text-sm font-medium">
        {copy.resumeLabel}
      </label>
      <div className="flex flex-wrap gap-2">
        <input
          id={inputId}
          name="confirmation"
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          autoComplete="off"
          spellCheck={false}
          className={`${INPUT_CLASS} max-w-48`}
        />
        <button type="submit" disabled={!confirmed || pending} className={PRIMARY_BUTTON_CLASS}>
          {copy.resume}
        </button>
      </div>

      {state.status === 'ok' && state.message && (
        <p role="status" className="text-sm text-brand-700">
          {state.message}
        </p>
      )}
      {state.status === 'error' && state.message && (
        <p role="alert" className="text-sm text-danger">
          {state.message}
        </p>
      )}
    </form>
  );
}
