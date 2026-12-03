'use client';

import { useActionState, useState } from 'react';
import {
  markDeceasedAction,
  recordAttentionCallAction,
  recordInfractionAction,
  recordRabiesAction,
  voidAttentionCallAction,
  type EnforcementFormState,
} from '@/features/enforcement/actions';
import { formatCalendarDate } from '@/features/registrations/view-model';
import { esAR } from '@/i18n/es-AR';
import type { AttentionCall } from '@/infrastructure/repositories/enforcement';

const copy = esAR.registrations.enforcement;
const buttonClass =
  'rounded-lg bg-brand-600 px-3 py-2 text-sm font-semibold text-white hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:opacity-60';
const ghostClass =
  'rounded-lg border border-line px-3 py-2 text-sm font-semibold disabled:opacity-60';
const inputClass =
  'w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm outline-none focus-visible:border-brand-600';

type EnforcementPanelProps = {
  animalId: string;
  areaId: string;
  areaSlug: string;
  municipalId: string;
  deceased: boolean;
  lastRabiesOn: string | null;
  attentionCallCount: number;
  infractionCount: number;
  isAdmin: boolean;
  calls: AttentionCall[];
};

const empty: EnforcementFormState = {};

// Enforcement panel - actions beside the animal fields; frozen when deceased.
export function EnforcementPanel({
  animalId,
  areaId,
  areaSlug,
  municipalId,
  deceased,
  lastRabiesOn,
  attentionCallCount,
  infractionCount,
  isAdmin,
  calls,
}: EnforcementPanelProps) {
  const ids = { animalId, areaId, areaSlug };

  return (
    <section aria-label={copy.title} className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4">
      <h2 className="text-base font-semibold">{copy.title}</h2>
      <p className="text-sm">
        {copy.attentionCount}: <span className="tabular font-semibold">{attentionCallCount}</span>
      </p>
      <p className="text-sm">
        {copy.infractionCount}: <span className="tabular font-semibold">{infractionCount}</span>
      </p>
      <p className="text-sm">
        {copy.lastRabies}: <span className="tabular font-semibold">{formatCalendarDate(lastRabiesOn)}</span>
      </p>
      {deceased && <p className="text-sm text-muted">{copy.frozen}</p>}
      <AttentionForm ids={ids} disabled={deceased} />
      <FileForm ids={ids} disabled={deceased} action={recordInfractionAction} label={copy.infraction} />
      <RabiesForm ids={ids} disabled={deceased} />
      <DeathForm ids={ids} municipalId={municipalId} disabled={deceased} />
      <button type="button" disabled className={ghostClass} title={copy.comingSoon}>
        {copy.transfer} · {copy.comingSoon}
      </button>
      <p className="text-sm text-muted" title={copy.ownerRelatedHint}>
        {copy.ownerRelated} · {copy.comingSoon}
      </p>
      {isAdmin && <VoidList ids={ids} calls={calls} />}
    </section>
  );
}

type Ids = { animalId: string; areaId: string; areaSlug: string };

function HiddenIds({ ids }: { ids: Ids }) {
  return (
    <>
      <input type="hidden" name="animalId" value={ids.animalId} />
      <input type="hidden" name="areaId" value={ids.areaId} />
      <input type="hidden" name="areaSlug" value={ids.areaSlug} />
    </>
  );
}

function Outcome({ state }: { state: EnforcementFormState }) {
  if (!state.message) return null;
  return (
    <p className={`text-sm ${state.status === 'error' ? 'text-danger' : 'text-muted'}`} role={state.status === 'error' ? 'alert' : undefined}>
      {state.message}
    </p>
  );
}

function AttentionForm({ ids, disabled }: { ids: Ids; disabled: boolean }) {
  const [confirming, setConfirming] = useState(false);
  const [state, action, pending] = useActionState(recordAttentionCallAction, empty);
  if (!confirming) {
    return (
      <div className="flex flex-col gap-1">
        <button type="button" className={buttonClass} disabled={disabled} onClick={() => setConfirming(true)}>
          {copy.attention}
        </button>
        <Outcome state={state} />
      </div>
    );
  }
  return (
    <form action={action} className="flex flex-col gap-2">
      <HiddenIds ids={ids} />
      <p className="text-sm">{copy.attentionConfirm}</p>
      <div className="flex gap-2">
        <button type="submit" className={buttonClass} disabled={disabled || pending}>
          {copy.confirm}
        </button>
        <button type="button" className={ghostClass} onClick={() => setConfirming(false)}>
          {copy.cancel}
        </button>
      </div>
      <Outcome state={state} />
    </form>
  );
}

function FileForm({
  ids,
  disabled,
  action,
  label,
}: {
  ids: Ids;
  disabled: boolean;
  action: typeof recordInfractionAction;
  label: string;
}) {
  const [state, formAction, pending] = useActionState(action, empty);
  return (
    <form action={formAction} className="flex flex-col gap-2">
      <HiddenIds ids={ids} />
      <label className="text-sm font-semibold">
        {label}
        <input type="file" name="file" accept="image/jpeg,image/png,image/webp,application/pdf" required disabled={disabled} className="mt-1 block w-full text-sm" />
      </label>
      <button type="submit" className={buttonClass} disabled={disabled || pending}>
        {label}
      </button>
      <Outcome state={state} />
    </form>
  );
}

function RabiesForm({ ids, disabled }: { ids: Ids; disabled: boolean }) {
  const [state, action, pending] = useActionState(recordRabiesAction, empty);
  return (
    <form action={action} className="flex flex-col gap-2">
      <HiddenIds ids={ids} />
      <label className="text-sm font-semibold">
        {copy.rabies}
        <input type="file" name="file" accept="image/jpeg,image/png,image/webp,application/pdf" required disabled={disabled} className="mt-1 block w-full text-sm" />
      </label>
      <label className="text-sm font-semibold">
        {copy.rabiesDate}
        <input type="date" name="vaccinatedOn" required disabled={disabled} className={`${inputClass} mt-1`} />
      </label>
      <button type="submit" className={buttonClass} disabled={disabled || pending}>
        {copy.rabies}
      </button>
      <Outcome state={state} />
    </form>
  );
}

function DeathForm({ ids, municipalId, disabled }: { ids: Ids; municipalId: string; disabled: boolean }) {
  const [confirming, setConfirming] = useState(false);
  const [state, action, pending] = useActionState(markDeceasedAction, empty);
  if (disabled) return null;
  if (!confirming) {
    return (
      <button type="button" className={buttonClass} onClick={() => setConfirming(true)}>
        {copy.death}
      </button>
    );
  }
  return (
    <form action={action} className="flex flex-col gap-2">
      <HiddenIds ids={ids} />
      <input type="hidden" name="expectedStatus" value="active" />
      <p className="text-sm">{copy.deathConfirm.replace('{id}', municipalId)}</p>
      <label className="text-sm font-semibold">
        {copy.deathDate}
        <input type="date" name="deceasedOn" required className={`${inputClass} mt-1`} />
      </label>
      <div className="flex gap-2">
        <button type="submit" className={buttonClass} disabled={pending}>
          {copy.confirm}
        </button>
        <button type="button" className={ghostClass} onClick={() => setConfirming(false)}>
          {copy.cancel}
        </button>
      </div>
      <Outcome state={state} />
    </form>
  );
}

function VoidList({ ids, calls }: { ids: Ids; calls: AttentionCall[] }) {
  const active = calls.filter((call) => !call.voidedAt);
  if (active.length === 0) return null;
  return (
    <ul className="flex flex-col gap-2 border-t border-line pt-3">
      {active.map((call) => (
        <li key={call.id}>
          <VoidForm ids={ids} callId={call.id} />
        </li>
      ))}
    </ul>
  );
}

function VoidForm({ ids, callId }: { ids: Ids; callId: string }) {
  const [state, action, pending] = useActionState(voidAttentionCallAction, empty);
  return (
    <form action={action} className="flex flex-col gap-1">
      <input type="hidden" name="callId" value={callId} />
      <input type="hidden" name="areaSlug" value={ids.areaSlug} />
      <label className="text-xs font-semibold">
        {copy.voidReason}
        <input name="reason" minLength={2} maxLength={200} required className={`${inputClass} mt-1`} />
      </label>
      <button type="submit" className={ghostClass} disabled={pending}>
        {copy.void}
      </button>
      <Outcome state={state} />
    </form>
  );
}