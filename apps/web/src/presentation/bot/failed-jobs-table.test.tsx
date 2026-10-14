import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { esAR } from '@/i18n/es-AR';
import { FailedJobsTable } from './failed-jobs-table';

// Server action mock - returns whatever the test queues.
const { retryJobAction } = vi.hoisted(() => ({
  retryJobAction: vi.fn<(state: unknown, formData: FormData) => Promise<Record<string, unknown>>>(),
}));
vi.mock('@/features/bot-ops/actions', () => ({ retryJobAction }));

const copy = esAR.bot.jobs;
const JOB_ID = '7d8e9f0a-1b2c-4d3e-8f4a-5b6c7d8e9f0a';

// Failed job fixture - media download that exhausted its attempts.
const job = {
  id: JOB_ID,
  jobType: 'download_media',
  attempts: 5,
  maxAttempts: 5,
  error: 'GET https://evolution.local/chat/getBase64FromMediaMessage failed for 5492944216586',
  createdAt: '2026-10-13T14:00:00Z',
  lastAttemptAt: '2026-10-13T14:10:00Z',
};

const pageProps = { page: 1, hasNextPage: false, hrefFor: (page: number) => `?page=${page}` };

beforeEach(() => {
  retryJobAction.mockReset();
});

// Failed jobs - type, attempts, redacted error, times; retry for admins and leads only.
describe('FailedJobsTable', () => {
  it('lists a failed job with its redacted error and no phone or URL', () => {
    render(<FailedJobsTable jobs={[job]} canOperate={false} areaSlug="inspectoria" {...pageProps} />);

    const table = screen.getByRole('table', { name: copy.title });
    expect(within(table).getByText(copy.types.download_media)).toBeInTheDocument();
    expect(within(table).getByText('5 / 5')).toBeInTheDocument();
    expect(table).not.toHaveTextContent('5492944216586');
    expect(table).not.toHaveTextContent('https://');
    expect(within(table).getByText('13/10/2026 11:00')).toBeInTheDocument();
    expect(within(table).getByText('13/10/2026 11:10')).toBeInTheDocument();
    expect(within(table).queryByRole('button')).not.toBeInTheDocument();
  });

  it('shows the empty state', () => {
    render(<FailedJobsTable jobs={[]} canOperate areaSlug="inspectoria" {...pageProps} />);

    expect(screen.getByText(copy.empty)).toBeInTheDocument();
  });

  it('retries after confirmation for admins and leads', async () => {
    retryJobAction.mockResolvedValue({ status: 'ok', message: copy.retryDone });
    const user = userEvent.setup();
    render(<FailedJobsTable jobs={[job]} canOperate areaSlug="inspectoria" {...pageProps} />);

    await user.click(screen.getByRole('button', { name: copy.retry }));
    await user.click(screen.getByRole('button', { name: esAR.bot.sendMode.confirm }));

    await waitFor(() => expect(retryJobAction).toHaveBeenCalledTimes(1));
    expect(Object.fromEntries(retryJobAction.mock.calls[0]?.[1]?.entries() ?? [])).toEqual({
      jobId: JOB_ID,
      areaSlug: 'inspectoria',
    });
    expect(await screen.findByRole('status')).toHaveTextContent(copy.retryDone);
  });

  it('links to the next page when there are more failed jobs', () => {
    render(<FailedJobsTable jobs={[job]} canOperate={false} areaSlug="inspectoria" {...pageProps} hasNextPage />);

    expect(screen.getByRole('link', { name: esAR.conversations.next })).toHaveAttribute('href', '?page=2');
  });
});
