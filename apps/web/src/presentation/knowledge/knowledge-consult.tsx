'use client';

// Consult navigation - return to the catalog and submit card review actions.
import Link from 'next/link';
import { useActionState } from 'react';
import {
  publishKnowledgeCardAction,
  saveKnowledgeManualTextAction,
  submitKnowledgeCardReviewAction,
  upsertKnowledgeCardAction,
  type KnowledgeActionState,
} from '@/features/knowledge/actions';
import { canPublishKnowledgeCard } from '@epuyen/shared';
import type { KnowledgeCardListItem, KnowledgeDocumentDetail } from '@/infrastructure/repositories/knowledge';
import { esAR } from '@/i18n/es-AR';

// Consult props - original URL, separated sources, cards, and publish ACL inputs.
type KnowledgeConsultProps = {
  document: KnowledgeDocumentDetail;
  cards: KnowledgeCardListItem[];
  originalUrl: string | null;
  actorRole: string;
  leadAreaIds: string[];
};

const copy = esAR.knowledge;

// Knowledge consult - staff reads the original and extracted text without needing a card.
export function KnowledgeConsult({ document, cards, originalUrl, actorRole, leadAreaIds }: KnowledgeConsultProps) {
  const [manualState, manualAction, manualPending] = useActionState<KnowledgeActionState, FormData>(
    saveKnowledgeManualTextAction,
    {},
  );
  const [cardState, cardAction, cardPending] = useActionState<KnowledgeActionState, FormData>(
    upsertKnowledgeCardAction,
    {},
  );
  const [reviewState, reviewAction, reviewPending] = useActionState<KnowledgeActionState, FormData>(
    submitKnowledgeCardReviewAction,
    {},
  );
  const [publishState, publishAction, publishPending] = useActionState<KnowledgeActionState, FormData>(
    publishKnowledgeCardAction,
    {},
  );

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-8">
      <header>
        <Link href="/settings/knowledge" className="text-sm text-muted">
          {copy.backToCatalog}
        </Link>
        <h1 className="mt-2 text-2xl font-bold">{document.title}</h1>
        <p className="mt-1 text-sm text-muted">
          {copy.status}: {copy.indexStatuses[document.indexStatus as keyof typeof copy.indexStatuses] ?? document.indexStatus}
          {' · '}
          {copy.extractionStatus}:{' '}
          {copy.extractionStatuses[document.extractionStatus as keyof typeof copy.extractionStatuses] ??
            document.extractionStatus}
        </p>
      </header>

      <section className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold">{copy.originalTitle}</h2>
          {originalUrl ? (
            <a href={originalUrl} className="text-sm underline" target="_blank" rel="noreferrer">
              {copy.openOriginal}
            </a>
          ) : (
            <pre className="whitespace-pre-wrap rounded border border-line p-3 text-sm">{document.bodyText}</pre>
          )}
          {originalUrl ? (
            <iframe title={copy.originalTitle} src={originalUrl} className="h-[480px] w-full rounded border border-line" />
          ) : null}
        </div>
        <div className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold">{copy.extractedTitle}</h2>
          {/* Extracted pages - show layout text, including pages with no reviewable text. */}
          {document.extractedPages.length > 0 ? (
            document.extractedPages.map((page) => (
              <article key={page.page} className="rounded border border-line p-3">
                <p className="text-xs text-muted">
                  {copy.pageLabel} {page.page}
                </p>
                {page.text.trim() ? (
                  <pre className="mt-2 whitespace-pre-wrap text-sm">{page.text}</pre>
                ) : (
                  <p className="mt-2 text-sm text-muted">{copy.emptyPage}</p>
                )}
              </article>
            ))
          ) : (
            <p className="text-sm text-muted">{document.extractedText ?? copy.noExtracted}</p>
          )}
          {document.extractionError ? <p className="text-sm">{document.extractionError}</p> : null}
        </div>
      </section>

      <section className="flex flex-col gap-3 border-t border-line pt-6">
        <h2 className="text-lg font-semibold">{copy.manualTitle}</h2>
        <p className="text-sm text-muted">{copy.manualHint}</p>
        <form action={manualAction} className="flex flex-col gap-3">
          <input type="hidden" name="id" value={document.id} />
          <textarea
            name="manualText"
            rows={6}
            defaultValue={document.manualText ?? ''}
            className="rounded border border-line px-2 py-1"
          />
          <button type="submit" disabled={manualPending} className="self-start rounded bg-brand-700 px-3 py-2 text-sm text-white">
            {copy.saveManual}
          </button>
        </form>
        {manualState.message ? <p className="text-sm">{manualState.message}</p> : null}
      </section>

      <section className="flex flex-col gap-3 border-t border-line pt-6">
        <h2 className="text-lg font-semibold">{copy.cardsTitle}</h2>
        {cards.length === 0 ? <p className="text-sm text-muted">{copy.cardsEmpty}</p> : null}
        <ul className="flex flex-col gap-3">
          {cards.map((card) => (
            <li key={card.id} className="rounded border border-line p-3 text-sm">
              <p className="font-medium">{card.title}</p>
              <p className="text-muted">
                {copy.cardStatuses[card.status as keyof typeof copy.cardStatuses] ?? card.status}
                {' · '}
                {copy.cardAudiences[card.audience as keyof typeof copy.cardAudiences] ?? card.audience}
              </p>
              <p className="mt-2">{card.summary}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {card.status === 'draft' ? (
                  <form action={reviewAction}>
                    <input type="hidden" name="id" value={card.id} />
                    <input type="hidden" name="documentId" value={document.id} />
                    <button type="submit" disabled={reviewPending} className="rounded border border-line px-2 py-1 text-xs">
                      {copy.submitReview}
                    </button>
                  </form>
                ) : null}
                {card.status === 'in_review' &&
                canPublishKnowledgeCard({
                  role: actorRole,
                  actorLeadAreaIds: leadAreaIds,
                  cardAreaId: card.areaId,
                }) ? (
                  <form action={publishAction}>
                    <input type="hidden" name="id" value={card.id} />
                    <input type="hidden" name="documentId" value={document.id} />
                    <button type="submit" disabled={publishPending} className="rounded bg-brand-700 px-2 py-1 text-xs text-white">
                      {copy.publishCard}
                    </button>
                  </form>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
        {reviewState.message ? <p className="text-sm">{reviewState.message}</p> : null}
        {publishState.message ? <p className="text-sm">{publishState.message}</p> : null}

        <form action={cardAction} className="mt-4 flex flex-col gap-3">
          <input type="hidden" name="documentId" value={document.id} />
          <input type="hidden" name="areaId" value={document.areaId ?? ''} />
          <label className="flex flex-col gap-1 text-sm">
            {copy.cardTitleLabel}
            <input name="title" required className="rounded border border-line px-2 py-1" />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            {copy.cardTopicLabel}
            <input name="topic" required className="rounded border border-line px-2 py-1" />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            {copy.cardAudienceLabel}
            <select name="audience" defaultValue="citizen" className="rounded border border-line px-2 py-1">
              {Object.entries(copy.cardAudiences).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            {copy.cardSummaryLabel}
            <textarea name="summary" required rows={4} className="rounded border border-line px-2 py-1" />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            {copy.pageLabel}
            <input name="page" type="number" min={1} className="rounded border border-line px-2 py-1" />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            {copy.sectionLabel}
            <input name="section" className="rounded border border-line px-2 py-1" />
          </label>
          <button type="submit" disabled={cardPending} className="self-start rounded bg-brand-700 px-3 py-2 text-sm text-white">
            {copy.saveCard}
          </button>
        </form>
        {cardState.message ? <p className="text-sm">{cardState.message}</p> : null}
      </section>
    </div>
  );
}
