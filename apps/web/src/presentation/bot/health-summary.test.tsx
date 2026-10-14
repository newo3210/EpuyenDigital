import { render, screen, within } from '@testing-library/react';
import { esAR } from '@/i18n/es-AR';
import { HealthSummary } from './health-summary';

const copy = esAR.bot;
const LINE_ID = '3e1f0a2b-4c5d-4e6f-8a7b-9c0d1e2f3a4b';

// Line fixture - connected line with an accepted and a rejected webhook stamp.
const line = {
  id: LINE_ID,
  name: 'Inspectoría',
  displayPhone: '+5492944216586',
  connectionState: 'connected',
  connectionCheckedAt: '2026-10-13T14:58:00Z',
  lastWebhookAt: '2026-10-13T14:59:00Z',
  lastWebhookRejectedAt: '2026-10-13T14:30:00Z',
  lastWebhookRejectedCode: 'UNAUTHORIZED',
};

const baseProps = {
  worker: { state: 'active' } as const,
  banner: null,
  sendMode: 'production',
  jobs: { pending: 2, processing: 1, failed: 4 },
  lines: [line],
};

// Health summary - worker, send mode warnings, per-line connection and webhook stamps, job counts.
describe('HealthSummary', () => {
  it('shows a prominent warning with the last heartbeat when the worker stopped', () => {
    render(<HealthSummary {...baseProps} worker={{ state: 'stopped', minutesAgo: 3 }} />);

    const alert = screen.getAllByRole('alert').find((node) => node.textContent?.includes(copy.banners.workerStopped));
    expect(alert).toBeDefined();
    expect(alert).toHaveTextContent('último latido hace 3 min');
  });

  it('warns when the worker never connected', () => {
    render(<HealthSummary {...baseProps} worker={{ state: 'never' }} />);

    expect(screen.getByRole('alert')).toHaveTextContent(copy.banners.workerStopped);
    expect(screen.getByRole('alert')).toHaveTextContent(copy.banners.workerNever);
  });

  it('shows the kill-switch banner', () => {
    render(<HealthSummary {...baseProps} sendMode="dry_run" banner={{ tone: 'danger', text: copy.banners.dryRun }} />);

    expect(screen.getByRole('alert')).toHaveTextContent('Bot en modo simulación: no se envían mensajes');
    expect(screen.getByText('simulación')).toBeInTheDocument();
  });

  it('shows no alert when everything is healthy', () => {
    render(<HealthSummary {...baseProps} />);

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText(copy.health.workerActive)).toBeInTheDocument();
    expect(screen.getByText('producción')).toBeInTheDocument();
  });

  it('shows connection state and both webhook stamps with the rejection code', () => {
    render(<HealthSummary {...baseProps} />);

    const card = screen.getByRole('region', { name: 'Inspectoría' });
    expect(within(card).getByText('conectado')).toBeInTheDocument();
    expect(within(card).getByText(/13\/10\/2026 11:59/)).toBeInTheDocument();
    expect(within(card).getByText(/13\/10\/2026 11:30/)).toHaveTextContent('UNAUTHORIZED');
  });

  it('shows "nunca" for missing stamps and a notice without lines', () => {
    const { rerender } = render(
      <HealthSummary
        {...baseProps}
        lines={[{ ...line, lastWebhookAt: null, lastWebhookRejectedAt: null, lastWebhookRejectedCode: null }]}
      />,
    );
    expect(screen.getAllByText(copy.health.never)).toHaveLength(2);

    rerender(<HealthSummary {...baseProps} lines={[]} />);
    expect(screen.getByText(copy.health.noLines)).toBeInTheDocument();
  });

  it('shows job counts by status', () => {
    render(<HealthSummary {...baseProps} />);

    const jobs = screen.getByRole('list', { name: copy.health.jobs });
    expect(within(jobs).getByText(copy.jobStatuses.pending).parentElement).toHaveTextContent('2');
    expect(within(jobs).getByText(copy.jobStatuses.processing).parentElement).toHaveTextContent('1');
    expect(within(jobs).getByText(copy.jobStatuses.failed).parentElement).toHaveTextContent('4');
  });
});
