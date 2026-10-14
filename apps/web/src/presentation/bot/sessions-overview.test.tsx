import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { esAR } from '@/i18n/es-AR';
import { SessionsOverview } from './sessions-overview';

// Server action mock - returns whatever the test queues.
const { resetSessionAction } = vi.hoisted(() => ({
  resetSessionAction: vi.fn<(state: unknown, formData: FormData) => Promise<Record<string, unknown>>>(),
}));
vi.mock('@/features/bot-ops/actions', () => ({ resetSessionAction }));

const copy = esAR.bot.sessions;
const SESSION_ID = '5e000000-0000-4000-8000-000000000001';

// Stuck session fixture - 45 minutes idle at the photo step.
const stuck = {
  id: SESSION_ID,
  phone: '5492944216586',
  step: 'animal_photos',
  updatedAt: '2026-10-13T14:15:00Z',
  leaseExpired: false,
};

beforeEach(() => {
  resetSessionAction.mockReset();
});

// Sessions overview - counts by step, stuck list with masked phones, reset for admins and leads.
describe('SessionsOverview', () => {
  it('lists open sessions by step with es-AR labels', () => {
    render(
      <SessionsOverview byStep={{ animal_photos: 3, full_name: 1 }} stuck={[]} canOperate={false} areaSlug="inspectoria" />,
    );

    const list = screen.getByRole('list', { name: copy.title });
    expect(within(list).getByText('Fotos').parentElement).toHaveTextContent('3');
    expect(within(list).getByText('Nombre').parentElement).toHaveTextContent('1');
    expect(screen.getByText(copy.stuckEmpty)).toBeInTheDocument();
  });

  it('shows empty states', () => {
    render(<SessionsOverview byStep={{}} stuck={[]} canOperate={false} areaSlug="inspectoria" />);

    expect(screen.getByText(copy.byStepEmpty)).toBeInTheDocument();
  });

  it('lists a stuck session with masked phone, step and last update', () => {
    render(
      <SessionsOverview
        byStep={{ animal_photos: 1 }}
        stuck={[stuck, { ...stuck, id: 'other', leaseExpired: true }]}
        canOperate={false}
        areaSlug="inspectoria"
      />,
    );

    const table = screen.getByRole('table', { name: copy.stuckTitle });
    expect(table).not.toHaveTextContent('5492944216586');
    expect(within(table).getAllByText('+54 9 294 ***-**86')).toHaveLength(2);
    expect(within(table).getAllByText('Fotos')).toHaveLength(2);
    expect(within(table).getAllByText('13/10/2026 11:15')).toHaveLength(2);
    expect(within(table).getByText(copy.leaseExpired)).toBeInTheDocument();
    expect(within(table).queryByRole('button')).not.toBeInTheDocument();
  });

  it('lets admins and leads reset after confirmation with the expected step', async () => {
    resetSessionAction.mockResolvedValue({ status: 'ok', message: copy.resetDone });
    const user = userEvent.setup();
    render(<SessionsOverview byStep={{ animal_photos: 1 }} stuck={[stuck]} canOperate areaSlug="inspectoria" />);

    await user.click(screen.getByRole('button', { name: copy.reset }));
    expect(resetSessionAction).not.toHaveBeenCalled();
    expect(screen.getByText(copy.resetConfirm)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: esAR.bot.sendMode.confirm }));

    await waitFor(() => expect(resetSessionAction).toHaveBeenCalledTimes(1));
    expect(Object.fromEntries(resetSessionAction.mock.calls[0]?.[1]?.entries() ?? [])).toEqual({
      sessionId: SESSION_ID,
      expectedStep: 'animal_photos',
      areaSlug: 'inspectoria',
    });
    expect(await screen.findByRole('status')).toHaveTextContent(copy.resetDone);
  });
});
