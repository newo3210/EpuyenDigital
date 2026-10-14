import { maskPhone, registrationStepSchema } from '@epuyen/shared';
import type { StuckSession } from '@/contracts/bot-ops';
import { resetSessionAction } from '@/features/bot-ops/actions';
import { formatMessageTime, stepLabel } from '@/features/conversations/view-model';
import { esAR } from '@/i18n/es-AR';
import { ConfirmActionForm } from './confirm-action-form';

const copy = esAR.bot.sessions;

// Step order - registration flow order; unknown steps go last.
const STEP_ORDER: readonly string[] = registrationStepSchema.options;
const stepRank = (step: string) => {
  const index = STEP_ORDER.indexOf(step);
  return index === -1 ? STEP_ORDER.length : index;
};

// Overview props - open sessions by step, stuck list, reset permission and area slug.
type SessionsOverviewProps = {
  byStep: Record<string, number>;
  stuck: StuckSession[];
  canOperate: boolean;
  areaSlug: string;
};

// Sessions overview - counts per step, then stuck sessions (masked phone) with reset for admins and leads.
export function SessionsOverview({ byStep, stuck, canOperate, areaSlug }: SessionsOverviewProps) {
  const steps = Object.entries(byStep).sort(([a], [b]) => stepRank(a) - stepRank(b));

  return (
    <section aria-labelledby="bot-sessions-title" className="flex flex-col gap-3">
      <h2 id="bot-sessions-title" className="font-semibold">
        {copy.title}
      </h2>

      {/* Sessions by step - open (not done, not expired) sessions of the area. */}
      {steps.length === 0 ? (
        <p className="text-sm text-muted">{copy.byStepEmpty}</p>
      ) : (
        <ul aria-label={copy.title} className="flex flex-wrap gap-4 text-sm">
          {steps.map(([step, count]) => (
            <li key={step}>
              <span>{stepLabel(step)}</span> <strong>{count}</strong>
            </li>
          ))}
        </ul>
      )}

      {/* Stuck sessions - idle over 30 minutes or with an expired processing lease. */}
      <h3 className="text-sm font-semibold">{copy.stuckTitle}</h3>
      <p className="text-sm text-muted">{copy.stuckHint}</p>
      {stuck.length === 0 ? (
        <p className="text-sm text-muted">{copy.stuckEmpty}</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-line bg-surface">
          <table aria-label={copy.stuckTitle} className="w-full text-left text-sm">
            <thead className="border-b border-line text-muted">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">{copy.columns.phone}</th>
                <th scope="col" className="px-3 py-2 font-medium">{copy.columns.step}</th>
                <th scope="col" className="px-3 py-2 font-medium">{copy.columns.updatedAt}</th>
                {canOperate && <th scope="col" className="px-3 py-2 font-medium">{copy.columns.actions}</th>}
              </tr>
            </thead>
            <tbody>
              {stuck.map((session) => (
                <tr key={session.id} className="border-b border-line last:border-0">
                  <td className="px-3 py-2">{maskPhone(session.phone)}</td>
                  <td className="px-3 py-2">{stepLabel(session.step)}</td>
                  <td className="px-3 py-2">
                    <span>{formatMessageTime(session.updatedAt)}</span>
                    {session.leaseExpired && <span className="block text-xs text-notice">{copy.leaseExpired}</span>}
                  </td>
                  {canOperate && (
                    <td className="px-3 py-2">
                      <ConfirmActionForm
                        action={resetSessionAction}
                        fields={{ sessionId: session.id, expectedStep: session.step, areaSlug }}
                        triggerLabel={copy.reset}
                        confirmText={copy.resetConfirm}
                      />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
