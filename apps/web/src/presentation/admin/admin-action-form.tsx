'use client';

import { startTransition, useActionState, useEffect, useRef, type FormEvent, type ReactNode } from 'react';
import type { AdminFormState } from '@/features/admin/actions';

const INITIAL_STATE: AdminFormState = {};

// Shared input classes - matches the profile form inputs.
export const INPUT_CLASS =
  'w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm outline-none focus-visible:border-brand-600 focus-visible:ring-2 focus-visible:ring-brand-600/30 aria-invalid:border-danger';
export const PRIMARY_BUTTON_CLASS =
  'rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:opacity-60';
export const SECONDARY_BUTTON_CLASS =
  'rounded-lg border border-line bg-surface px-3 py-1.5 text-sm font-semibold hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:opacity-60';

// Form props - server action, optional reset on success, and a render prop receiving pending + field errors.
type AdminActionFormProps = {
  action: (state: AdminFormState, formData: FormData) => Promise<AdminFormState>;
  resetOnSuccess?: boolean;
  showSuccess?: boolean;
  className?: string;
  label?: string;
  children: (form: { pending: boolean; fieldErrors: Record<string, string> }) => ReactNode;
};

// Admin action form - submits the native form data through useActionState and renders the outcome.
export function AdminActionForm({
  action,
  resetOnSuccess = false,
  showSuccess = true,
  className,
  label,
  children,
}: AdminActionFormProps) {
  const [state, formAction, pending] = useActionState(action, INITIAL_STATE);
  const formRef = useRef<HTMLFormElement>(null);

  // Success reset - clears typed values (e.g. the initial password) once the server accepted them.
  useEffect(() => {
    if (resetOnSuccess && state.status === 'ok') formRef.current?.reset();
  }, [resetOnSuccess, state]);

  // Submit handler - native FormData so unchecked checkboxes and empty selects keep their browser semantics.
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  };

  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate aria-label={label} className={className}>
      {children({ pending, fieldErrors: state.fieldErrors ?? {} })}

      {/* Outcome - server confirmation or failure message. */}
      {showSuccess && state.status === 'ok' && state.message && (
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

// Field error props - message and the id referenced by aria-describedby.
type FieldErrorProps = { id: string; message?: string };

// Field error - inline message under an input.
export function FieldError({ id, message }: FieldErrorProps) {
  if (!message) return null;
  return (
    <p id={id} className="text-sm text-danger">
      {message}
    </p>
  );
}

// fieldA11y - aria attributes for an input with an optional error.
export function fieldA11y(errorId: string, message?: string) {
  return {
    'aria-invalid': message ? true : undefined,
    'aria-describedby': message ? errorId : undefined,
  } as const;
}
