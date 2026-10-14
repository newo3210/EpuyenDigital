'use client';

import { startTransition, useActionState, useState, type FormEvent, type ReactNode } from 'react';
import type { BotOpsFormState } from '@/features/bot-ops/actions';
import { esAR } from '@/i18n/es-AR';
import { PRIMARY_BUTTON_CLASS, SECONDARY_BUTTON_CLASS } from '@/presentation/admin/admin-action-form';

const copy = esAR.bot.sendMode;
const INITIAL_STATE: BotOpsFormState = {};

// Confirm form props - server action, hidden fields, trigger label, confirmation question and optional result slot.
type ConfirmActionFormProps = {
  action: (state: BotOpsFormState, formData: FormData) => Promise<BotOpsFormState>;
  fields: Record<string, string>;
  triggerLabel: string;
  confirmText: string;
  children?: (state: BotOpsFormState) => ReactNode;
};

// Confirm action form - first click asks, "Confirmar" submits the hidden fields, then shows the outcome.
export function ConfirmActionForm({ action, fields, triggerLabel, confirmText, children }: ConfirmActionFormProps) {
  const [state, formAction, pending] = useActionState(action, INITIAL_STATE);
  const [confirming, setConfirming] = useState(false);

  // Submit handler - native FormData from the hidden fields; closes the confirmation step.
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setConfirming(false);
    startTransition(() => formAction(formData));
  };

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2">
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}

      {/* Trigger or confirmation step - nothing is sent until "Confirmar". */}
      {confirming ? (
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm">{confirmText}</p>
          <button type="submit" disabled={pending} className={PRIMARY_BUTTON_CLASS}>
            {copy.confirm}
          </button>
          <button type="button" onClick={() => setConfirming(false)} className={SECONDARY_BUTTON_CLASS}>
            {copy.cancel}
          </button>
        </div>
      ) : (
        <div>
          <button type="button" disabled={pending} onClick={() => setConfirming(true)} className={SECONDARY_BUTTON_CLASS}>
            {triggerLabel}
          </button>
        </div>
      )}

      {/* Outcome - confirmation, failure message and the optional result slot. */}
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
      {children?.(state)}
    </form>
  );
}
