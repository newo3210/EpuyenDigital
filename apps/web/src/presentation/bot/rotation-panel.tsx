'use client';

import { useId } from 'react';
import { rotateSecretAction } from '@/features/bot-ops/actions';
import { esAR } from '@/i18n/es-AR';
import { INPUT_CLASS } from '@/presentation/admin/admin-action-form';
import { ConfirmActionForm } from './confirm-action-form';

const copy = esAR.bot.rotation;

// Rotation props - line to rotate and the area slug for revalidation.
type RotationPanelProps = { lineId: string; lineName: string; areaSlug: string };

// Rotation panel - admin rotates after confirmation; the plaintext lives only in this response's state.
export function RotationPanel({ lineId, lineName, areaSlug }: RotationPanelProps) {
  const secretId = useId();

  return (
    <section aria-label={`${copy.title} — ${lineName}`} className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold">{copy.title}</h3>
      <p className="text-sm text-muted">{copy.hint}</p>

      <ConfirmActionForm
        action={rotateSecretAction}
        fields={{ lineId, areaSlug }}
        triggerLabel={copy.rotate}
        confirmText={copy.rotateConfirm}
      >
        {(state) =>
          state.status === 'ok' && state.secret ? (
            <div className="flex flex-col gap-1 rounded-lg border border-notice bg-notice-soft p-3">
              <label htmlFor={secretId} className="text-sm font-medium">
                {copy.secretLabel}
              </label>
              <input
                id={secretId}
                readOnly
                value={state.secret}
                autoComplete="off"
                spellCheck={false}
                onFocus={(event) => event.currentTarget.select()}
                className={`${INPUT_CLASS} font-mono`}
              />
              <p className="text-sm">{copy.instructions}</p>
            </div>
          ) : null
        }
      </ConfirmActionForm>
    </section>
  );
}
