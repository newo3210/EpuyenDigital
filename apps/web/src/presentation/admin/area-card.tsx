'use client';

import { addAreaMemberAction, removeAreaMemberAction, updateAreaAction } from '@/features/admin/actions';
import { esAR } from '@/i18n/es-AR';
import type { AreaWithMembers } from '@/infrastructure/repositories/areas';
import type { OperatorSummary } from '@/infrastructure/repositories/operators';
import { AdminActionForm, INPUT_CLASS, SECONDARY_BUTTON_CLASS } from './admin-action-form';

const copy = esAR.admin.areas;

// Card props - one area with its memberships and the org operators (names + add-member candidates).
type AreaCardProps = {
  area: AreaWithMembers;
  operators: OperatorSummary[];
};

// Area card - status, rename, activate/deactivate, member list with remove, add-member form.
export function AreaCard({ area, operators }: AreaCardProps) {
  const byId = new Map(operators.map((operator) => [operator.id, operator]));
  const memberIds = new Set(area.members.map((member) => member.userId));
  const candidates = operators.filter((operator) => operator.isActive && !memberIds.has(operator.id));
  const headingId = `area-${area.id}-title`;

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-4">
      {/* Header - name, slug and activation badge. */}
      <header className="flex flex-wrap items-center gap-2">
        {area.color && <span aria-hidden="true" className="size-3 rounded-full" style={{ backgroundColor: area.color }} />}
        <h3 id={headingId} className="text-base font-semibold">
          {area.name}
        </h3>
        <span className="font-mono text-xs text-muted">/{area.slug}</span>
        <span
          className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
            area.isActive ? 'bg-brand-50 text-brand-800' : 'bg-canvas text-muted'
          }`}
        >
          {area.isActive ? copy.active : copy.inactive}
        </span>
      </header>

      {/* Area settings - rename and toggle activation. */}
      <div className="flex flex-wrap items-end gap-3">
        <AdminActionForm action={updateAreaAction} className="flex flex-wrap items-end gap-2">
          {({ pending }) => (
            <>
              <input type="hidden" name="areaId" value={area.id} />
              <input
                name="name"
                type="text"
                defaultValue={area.name}
                aria-label={`${copy.nameLabel} ${area.name}`}
                className={`${INPUT_CLASS} max-w-xs`}
              />
              <button type="submit" disabled={pending} className={SECONDARY_BUTTON_CLASS}>
                {pending ? copy.renaming : copy.rename}
              </button>
            </>
          )}
        </AdminActionForm>
        <AdminActionForm action={updateAreaAction} showSuccess={false}>
          {({ pending }) => (
            <>
              <input type="hidden" name="areaId" value={area.id} />
              <input type="hidden" name="isActive" value={area.isActive ? 'false' : 'true'} />
              <button type="submit" disabled={pending} className={SECONDARY_BUTTON_CLASS}>
                {area.isActive ? copy.deactivate : copy.activate}
              </button>
            </>
          )}
        </AdminActionForm>
      </div>

      {/* Members - name, lead badge and a remove button per membership. */}
      <div className="flex flex-col gap-2">
        <h4 className="text-sm font-semibold">{copy.members}</h4>
        {area.members.length === 0 ? (
          <p className="text-sm text-muted">{copy.noMembers}</p>
        ) : (
          <ul aria-label={copy.members} className="flex flex-col gap-1">
            {area.members.map((member) => {
              const name = byId.get(member.userId)?.fullName ?? member.userId;
              return (
                <li key={member.userId} className="flex flex-wrap items-center gap-2 text-sm">
                  <span>{name}</span>
                  {member.isLead && (
                    <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-800">
                      {copy.lead}
                    </span>
                  )}
                  <AdminActionForm action={removeAreaMemberAction} showSuccess={false}>
                    {({ pending }) => (
                      <>
                        <input type="hidden" name="areaId" value={area.id} />
                        <input type="hidden" name="userId" value={member.userId} />
                        <button
                          type="submit"
                          disabled={pending}
                          aria-label={`${copy.removeMember} ${name}`}
                          className="text-xs font-semibold text-danger underline-offset-2 hover:underline disabled:opacity-60"
                        >
                          {copy.removeMember}
                        </button>
                      </>
                    )}
                  </AdminActionForm>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Add member - active operators not yet in the area, optional lead flag. */}
      {candidates.length > 0 && (
        <AdminActionForm action={addAreaMemberAction} className="flex flex-wrap items-end gap-2">
          {({ pending }) => (
            <>
              <input type="hidden" name="areaId" value={area.id} />
              <div className="flex flex-col gap-1">
                <label htmlFor={`area-${area.id}-member`} className="text-sm font-medium">
                  {copy.memberLabel}
                </label>
                <select id={`area-${area.id}-member`} name="userId" className={INPUT_CLASS}>
                  {candidates.map((operator) => (
                    <option key={operator.id} value={operator.id}>
                      {`${operator.fullName} (${operator.username})`}
                    </option>
                  ))}
                </select>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="isLead" />
                {copy.leadLabel}
              </label>
              <button type="submit" disabled={pending} className={SECONDARY_BUTTON_CLASS}>
                {copy.addMember}
              </button>
            </>
          )}
        </AdminActionForm>
      )}
    </section>
  );
}
