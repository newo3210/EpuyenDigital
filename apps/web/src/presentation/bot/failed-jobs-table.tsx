import { retryJobAction } from '@/features/bot-ops/actions';
import { jobErrorLabel, jobTypeLabel } from '@/features/bot-ops/view-model';
import { formatMessageTime } from '@/features/conversations/view-model';
import { esAR } from '@/i18n/es-AR';
import type { FailedJob } from '@/infrastructure/repositories/bot-ops';
import { PageLinks } from '@/presentation/ui/page-links';
import { ConfirmActionForm } from './confirm-action-form';

const copy = esAR.bot.jobs;

// Table props - failed jobs page, retry permission, area slug and pagination.
type FailedJobsTableProps = {
  jobs: FailedJob[];
  canOperate: boolean;
  areaSlug: string;
  page: number;
  hasNextPage: boolean;
  hrefFor: (page: number) => string;
};

// Failed jobs - type, attempts, redacted error and times (never the payload); retry for admins and leads.
export function FailedJobsTable({ jobs, canOperate, areaSlug, page, hasNextPage, hrefFor }: FailedJobsTableProps) {
  return (
    <section aria-labelledby="bot-jobs-title" className="flex flex-col gap-3">
      <h2 id="bot-jobs-title" className="font-semibold">
        {copy.title}
      </h2>

      {jobs.length === 0 ? (
        <p className="text-sm text-muted">{copy.empty}</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-line bg-surface">
          <table aria-label={copy.title} className="w-full text-left text-sm">
            <thead className="border-b border-line text-muted">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">{copy.columns.type}</th>
                <th scope="col" className="px-3 py-2 font-medium">{copy.columns.attempts}</th>
                <th scope="col" className="px-3 py-2 font-medium">{copy.columns.error}</th>
                <th scope="col" className="px-3 py-2 font-medium">{copy.columns.createdAt}</th>
                <th scope="col" className="px-3 py-2 font-medium">{copy.columns.lastAttempt}</th>
                {canOperate && <th scope="col" className="px-3 py-2 font-medium">{copy.columns.actions}</th>}
              </tr>
            </thead>
            <tbody>
              {jobs.map((job) => (
                <tr key={job.id} className="border-b border-line last:border-0 align-top">
                  <td className="px-3 py-2">{jobTypeLabel(job.jobType)}</td>
                  <td className="px-3 py-2">{`${job.attempts} / ${job.maxAttempts}`}</td>
                  <td className="px-3 py-2 font-mono text-xs break-all">{jobErrorLabel(job.error)}</td>
                  <td className="px-3 py-2">{formatMessageTime(job.createdAt)}</td>
                  <td className="px-3 py-2">{formatMessageTime(job.lastAttemptAt)}</td>
                  {canOperate && (
                    <td className="px-3 py-2">
                      <ConfirmActionForm
                        action={retryJobAction}
                        fields={{ jobId: job.id, areaSlug }}
                        triggerLabel={copy.retry}
                        confirmText={copy.retryConfirm}
                      />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <PageLinks page={page} hasNextPage={hasNextPage} hrefFor={hrefFor} />
    </section>
  );
}
