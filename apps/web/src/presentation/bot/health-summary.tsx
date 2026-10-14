import type { Banner, WorkerStatus } from '@/features/bot-ops/health';
import { connectionLabel } from '@/features/bot-ops/health';
import { sendModeLabel } from '@/features/bot-ops/view-model';
import { formatMessageTime } from '@/features/conversations/view-model';
import { esAR } from '@/i18n/es-AR';
import type { LineStatus } from '@/infrastructure/repositories/bot-ops';

const copy = esAR.bot;

// Alert tone classes - danger for stopped worker / kill switch, notice for the read-only allowlist.
const ALERT_CLASS: Record<Banner['tone'], string> = {
  danger: 'rounded-lg border border-danger bg-danger-soft p-3 text-sm font-semibold text-danger',
  warn: 'rounded-lg border border-notice bg-notice-soft p-3 text-sm font-semibold text-notice',
};

// Summary props - worker status, send-mode banner, effective mode, job counts and line stamps.
type HealthSummaryProps = {
  worker: WorkerStatus;
  banner: Banner | null;
  sendMode: string;
  jobs: { pending: number; processing: number; failed: number };
  lines: LineStatus[];
};

// Health summary - prominent warnings first, then worker / mode / jobs and one card per line.
export function HealthSummary({ worker, banner, sendMode, jobs, lines }: HealthSummaryProps) {
  return (
    <section aria-labelledby="bot-health-title" className="flex flex-col gap-3">
      <h2 id="bot-health-title" className="font-semibold">
        {copy.health.title}
      </h2>

      {/* Warnings - stopped worker and kill switch / allowlist. */}
      {worker.state !== 'active' && (
        <p role="alert" className={ALERT_CLASS.danger}>
          {copy.banners.workerStopped}
          {' — '}
          {worker.state === 'stopped'
            ? copy.banners.lastHeartbeat.replace('{minutes}', String(worker.minutesAgo))
            : copy.banners.workerNever}
        </p>
      )}
      {banner && (
        <p role="alert" className={ALERT_CLASS[banner.tone]}>
          {banner.text}
        </p>
      )}

      {/* Overview - worker state, effective send mode and job counts of the area. */}
      <dl className="grid grid-cols-1 gap-2 rounded-lg border border-line bg-surface p-4 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-muted">{copy.health.worker}</dt>
          <dd className="font-semibold">
            {worker.state === 'active' ? copy.health.workerActive : copy.health.workerStopped}
          </dd>
        </div>
        <div>
          <dt className="text-muted">{copy.health.sendMode}</dt>
          <dd className="font-semibold">{sendModeLabel(sendMode)}</dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="text-muted">{copy.health.jobs}</dt>
          <dd>
            <ul aria-label={copy.health.jobs} className="flex flex-wrap gap-4">
              {(['pending', 'processing', 'failed'] as const).map((status) => (
                <li key={status}>
                  <span>{copy.jobStatuses[status]}</span> <strong>{jobs[status]}</strong>
                </li>
              ))}
            </ul>
          </dd>
        </div>
      </dl>

      {/* Lines - connection reported by the worker and webhook stamps. */}
      {lines.length === 0 ? (
        <p className="text-sm text-muted">{copy.health.noLines}</p>
      ) : (
        lines.map((line) => <LineCard key={line.id} line={line} />)
      )}
    </section>
  );
}

// Line card - connection state with check time, last accepted and last rejected webhook (with code).
function LineCard({ line }: { line: LineStatus }) {
  const titleId = `line-${line.id}`;
  return (
    <section aria-labelledby={titleId} className="rounded-lg border border-line bg-surface p-4 text-sm">
      <h3 id={titleId} className="font-semibold">
        {line.name}
      </h3>
      <dl className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
        <div>
          <dt className="text-muted">{copy.health.connection}</dt>
          <dd>
            <span className="font-semibold">{connectionLabel(line.connectionState)}</span>
            {line.connectionCheckedAt && (
              <span className="block text-xs text-muted">
                {copy.health.checkedAt.replace('{time}', formatMessageTime(line.connectionCheckedAt))}
              </span>
            )}
          </dd>
        </div>
        <div>
          <dt className="text-muted">{copy.health.lastWebhook}</dt>
          <dd>{line.lastWebhookAt ? <span>{formatMessageTime(line.lastWebhookAt)}</span> : <span>{copy.health.never}</span>}</dd>
        </div>
        <div>
          <dt className="text-muted">{copy.health.lastRejected}</dt>
          <dd>
            {line.lastWebhookRejectedAt ? (
              <span>
                {formatMessageTime(line.lastWebhookRejectedAt)}
                {line.lastWebhookRejectedCode ? ` · ${line.lastWebhookRejectedCode}` : ''}
              </span>
            ) : (
              <span>{copy.health.never}</span>
            )}
          </dd>
        </div>
      </dl>
    </section>
  );
}
