'use client';

// Catalog navigation - client filters and document actions for the knowledge admin view.
import Link from 'next/link';
import { useActionState } from 'react';
import {
  reindexKnowledgeDocumentAction,
  setKnowledgeDocumentActiveAction,
  setOrgBotPausedAction,
  upsertKnowledgeDocumentAction,
  type KnowledgeActionState,
} from '@/features/knowledge/actions';
import type { KnowledgeDocumentListItem } from '@/infrastructure/repositories/knowledge';
import { esAR } from '@/i18n/es-AR';

type AreaOption = { id: string; name: string };

type KnowledgeFilters = {
  areaId?: string;
  visibility?: string;
  active?: string;
  indexStatus?: string;
};

type KnowledgeAdminProps = {
  documents: KnowledgeDocumentListItem[];
  areas: AreaOption[];
  botPaused: boolean;
  canPause: boolean;
  canSetOrgWide: boolean;
  filters: KnowledgeFilters;
};

const copy = esAR.knowledge;

// Knowledge catalog - area, visibility and use flags for admins and area leads.
export function KnowledgeAdmin({
  documents,
  areas,
  botPaused,
  canPause,
  canSetOrgWide,
  filters,
}: KnowledgeAdminProps) {
  const [docState, docAction, docPending] = useActionState<KnowledgeActionState, FormData>(
    upsertKnowledgeDocumentAction,
    {},
  );
  const [pauseState, pauseAction, pausePending] = useActionState<KnowledgeActionState, FormData>(
    setOrgBotPausedAction,
    {},
  );
  const [toggleState, toggleAction, togglePending] = useActionState<KnowledgeActionState, FormData>(
    setKnowledgeDocumentActiveAction,
    {},
  );
  const [reindexState, reindexAction, reindexPending] = useActionState<KnowledgeActionState, FormData>(
    reindexKnowledgeDocumentAction,
    {},
  );
  const areaName = (id: string | null) => areas.find((area) => area.id === id)?.name ?? copy.orgWide;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-8">
      <header>
        <h1 className="text-2xl font-bold">{copy.title}</h1>
        <p className="mt-1 text-sm text-muted">{copy.subtitle}</p>
      </header>

      {canPause ? (
        <section className="flex flex-col gap-3 border-b border-line pb-6">
          <h2 className="text-lg font-semibold">{copy.pauseTitle}</h2>
          <p className="text-sm text-muted">{botPaused ? copy.botPausedHint : copy.botActiveHint}</p>
          <form action={pauseAction}>
            <input type="hidden" name="paused" value={botPaused ? 'false' : 'true'} />
            <button type="submit" disabled={pausePending} className="rounded bg-brand-700 px-3 py-2 text-sm text-white">
              {botPaused ? copy.resumeBot : copy.pauseBot}
            </button>
          </form>
          {pauseState.message ? <p className="text-sm">{pauseState.message}</p> : null}
        </section>
      ) : null}

      <section className="flex flex-col gap-3 border-b border-line pb-6">
        <h2 className="text-lg font-semibold">{copy.filterTitle}</h2>
        <form method="get" className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm">
            {copy.areaLabel}
            <select name="areaId" defaultValue={filters.areaId ?? ''} className="rounded border border-line px-2 py-1">
              <option value="">{copy.all}</option>
              {areas.map((area) => (
                <option key={area.id} value={area.id}>
                  {area.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            {copy.visibilityLabel}
            <select name="visibility" defaultValue={filters.visibility ?? ''} className="rounded border border-line px-2 py-1">
              <option value="">{copy.all}</option>
              {Object.entries(copy.visibilities).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            {copy.status}
            <select name="indexStatus" defaultValue={filters.indexStatus ?? ''} className="rounded border border-line px-2 py-1">
              <option value="">{copy.all}</option>
              {Object.entries(copy.indexStatuses).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            {copy.listTitle}
            <select name="active" defaultValue={filters.active ?? ''} className="rounded border border-line px-2 py-1">
              <option value="">{copy.all}</option>
              <option value="true">{copy.activeOnly}</option>
              <option value="false">{copy.inactiveOnly}</option>
            </select>
          </label>
          <div className="flex gap-2">
            <button type="submit" className="rounded bg-brand-700 px-3 py-2 text-sm text-white">
              {copy.applyFilter}
            </button>
            <Link href="/settings/knowledge" className="rounded border border-line px-3 py-2 text-sm">
              {copy.clearFilter}
            </Link>
          </div>
        </form>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">{copy.uploadTitle}</h2>
        <form action={docAction} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-sm">
            {copy.titleLabel}
            <input name="title" required className="rounded border border-line px-2 py-1" />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            {copy.areaLabel}
            <select name="areaId" required={!canSetOrgWide} className="rounded border border-line px-2 py-1">
              {canSetOrgWide ? <option value="">{copy.orgWide}</option> : null}
              {areas.map((area) => (
                <option key={area.id} value={area.id}>
                  {area.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            {copy.visibilityLabel}
            <select name="visibility" defaultValue="public_guidance" className="rounded border border-line px-2 py-1">
              {Object.entries(copy.visibilities).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            {copy.citizenUseLabel}
            <select name="citizenUse" defaultValue="cite_title" className="rounded border border-line px-2 py-1">
              {Object.entries(copy.citizenUses).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            {copy.internalUseLabel}
            <select name="internalUse" defaultValue="cite" className="rounded border border-line px-2 py-1">
              {Object.entries(copy.internalUses).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <fieldset className="flex flex-col gap-1 text-sm">
            <legend>{copy.shareLabel}</legend>
            {areas.map((area) => (
              <label key={area.id} className="flex items-center gap-2">
                <input type="checkbox" name="shareAreaId" value={area.id} />
                {area.name}
              </label>
            ))}
          </fieldset>
          <label className="flex flex-col gap-1 text-sm">
            {copy.bodyLabel}
            <textarea name="bodyText" rows={6} className="rounded border border-line px-2 py-1" />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            {copy.fileLabel}
            <input name="file" type="file" accept="application/pdf,text/plain,.pdf,.txt" />
          </label>
          <button type="submit" disabled={docPending} className="self-start rounded bg-brand-700 px-3 py-2 text-sm text-white">
            {copy.save}
          </button>
        </form>
        {docState.message ? <p className="text-sm">{docState.message}</p> : null}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">{copy.listTitle}</h2>
        {documents.length === 0 ? (
          <p className="text-sm text-muted">{copy.empty}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {documents.map((doc) => (
              <li key={doc.id} className="border-b border-line py-2 text-sm">
                <p className="font-medium">{doc.title}</p>
                <p className="text-muted">
                  {areaName(doc.areaId)} · {copy.visibilities[doc.visibility as keyof typeof copy.visibilities] ?? doc.visibility}
                  {' · '}
                  {copy.status}: {copy.indexStatuses[doc.indexStatus as keyof typeof copy.indexStatuses] ?? doc.indexStatus}
                  {doc.isActive ? '' : ` · ${copy.inactive}`}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <a href={`/settings/knowledge/${doc.id}`} className="rounded border border-line px-2 py-1 text-xs">
                    {copy.consult}
                  </a>
                  <form action={toggleAction}>
                    <input type="hidden" name="id" value={doc.id} />
                    <input type="hidden" name="active" value={doc.isActive ? 'false' : 'true'} />
                    <button type="submit" disabled={togglePending} className="rounded border border-line px-2 py-1 text-xs">
                      {doc.isActive ? copy.deactivate : copy.activate}
                    </button>
                  </form>
                  <form action={reindexAction}>
                    <input type="hidden" name="id" value={doc.id} />
                    <button type="submit" disabled={reindexPending} className="rounded border border-line px-2 py-1 text-xs">
                      {copy.reindex}
                    </button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        )}
        {toggleState.message ? <p className="text-sm">{toggleState.message}</p> : null}
        {reindexState.message ? <p className="text-sm">{reindexState.message}</p> : null}
      </section>
    </div>
  );
}
