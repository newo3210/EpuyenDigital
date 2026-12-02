'use client';

import { useActionState } from 'react';
import {
  askAssistantAction,
  attachAssistantDocumentAction,
  type AssistantActionState,
} from '@/features/assistant/actions';
import { esAR } from '@/i18n/es-AR';

type AssistantPanelProps = {
  canAttach: boolean;
};

const copy = esAR.assistant;

// Internal assistant - question, draft and optional link to a note or task.
export function AssistantPanel({ canAttach }: AssistantPanelProps) {
  const [state, action, pending] = useActionState<AssistantActionState, FormData>(askAssistantAction, {});
  const [attachState, attachAction, attachPending] = useActionState<AssistantActionState, FormData>(
    attachAssistantDocumentAction,
    {},
  );

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <header>
        <h1 className="text-2xl font-bold">{copy.title}</h1>
        <p className="mt-1 text-sm text-muted">{copy.subtitle}</p>
      </header>

      <form action={action} className="flex flex-col gap-3">
        <label className="flex flex-col gap-1 text-sm">
          {copy.questionLabel}
          <textarea
            name="question"
            required
            minLength={2}
            rows={4}
            placeholder={copy.questionPlaceholder}
            className="rounded border border-line px-2 py-1"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          {copy.conversationLabel}
          <input name="conversationId" className="rounded border border-line px-2 py-1" />
        </label>
        <button type="submit" disabled={pending} className="self-start rounded bg-brand-700 px-3 py-2 text-sm text-white">
          {pending ? copy.asking : copy.ask}
        </button>
      </form>

      {state.answerText ? (
        <section className="flex flex-col gap-2">
          <p className="text-sm whitespace-pre-wrap">{state.answerText}</p>
          <h2 className="text-sm font-semibold">{copy.sources}</h2>
          {state.sources && state.sources.length > 0 ? (
            <ul className="text-sm text-muted">
              {state.sources.map((source) => (
                <li key={source.chunkId}>{source.title}</li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">{copy.emptySources}</p>
          )}
        </section>
      ) : null}
      {state.status === 'error' ? <p className="text-sm text-danger">{state.message}</p> : null}

      {canAttach && state.proposedAttachDocumentIds && state.proposedAttachDocumentIds.length > 0 ? (
        <section className="flex flex-col gap-3 border-t border-line pt-4">
          <h2 className="text-lg font-semibold">{copy.attachTitle}</h2>
          {state.proposedAttachDocumentIds.map((documentId) => (
            <form key={documentId} action={attachAction} className="flex flex-col gap-2 border-b border-line pb-3">
              <input type="hidden" name="documentId" value={documentId} />
              <label className="flex flex-col gap-1 text-sm">
                {copy.taskLabel}
                <input name="taskId" className="rounded border border-line px-2 py-1" />
              </label>
              <label className="flex flex-col gap-1 text-sm">
                {copy.conversationLabel}
                <input name="conversationId" className="rounded border border-line px-2 py-1" />
              </label>
              <button
                type="submit"
                disabled={attachPending}
                className="self-start rounded border border-line px-3 py-2 text-sm"
              >
                {copy.attach}
              </button>
            </form>
          ))}
          {attachState.message ? <p className="text-sm">{attachState.message}</p> : null}
        </section>
      ) : null}
    </div>
  );
}
