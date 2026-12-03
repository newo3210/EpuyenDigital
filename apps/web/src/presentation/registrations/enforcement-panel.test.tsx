import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { esAR } from '@/i18n/es-AR';
import { EnforcementPanel } from './enforcement-panel';

const { recordAttentionCallAction } = vi.hoisted(() => ({
  recordAttentionCallAction: vi.fn<(state: unknown, formData: FormData) => Promise<Record<string, unknown>>>(async () => ({})),
}));

vi.mock('@/features/enforcement/actions', () => ({
  recordAttentionCallAction,
  recordInfractionAction: async () => ({}),
  recordRabiesAction: async () => ({}),
  markDeceasedAction: async () => ({}),
  voidAttentionCallAction: async () => ({}),
}));

const copy = esAR.registrations.enforcement;
const CALL_ID = '8a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d';

const baseProps = {
  animalId: '7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d',
  areaId: '0b9f6c2e-3d4a-4e5f-8a9b-1c2d3e4f5a6b',
  areaSlug: 'inspectoria',
  municipalId: 'EPU-2026-00001',
  deceased: false,
  lastRabiesOn: '2026-03-01' as string | null,
  attentionCallCount: 2,
  infractionCount: 1,
  isAdmin: false,
  calls: [] as { id: string; createdAt: string; voidedAt: string | null; voidReason: string | null }[],
};

beforeEach(() => {
  recordAttentionCallAction.mockClear();
});

describe('EnforcementPanel', () => {
  it('shows persisted counts, last rabies date and the coming-soon stubs', () => {
    render(<EnforcementPanel {...baseProps} />);

    const panel = screen.getByRole('region', { name: copy.title });
    expect(panel).toHaveTextContent(`${copy.attentionCount}: 2`);
    expect(panel).toHaveTextContent(`${copy.infractionCount}: 1`);
    expect(panel).toHaveTextContent(`${copy.lastRabies}: 01/03/2026`);
    expect(screen.getByRole('button', { name: `${copy.transfer} · ${copy.comingSoon}` })).toBeDisabled();
    expect(screen.getByText(`${copy.ownerRelated} · ${copy.comingSoon}`)).toBeInTheDocument();
  });

  it('asks for confirmation before recording an attention call', async () => {
    const user = userEvent.setup();
    render(<EnforcementPanel {...baseProps} />);

    await user.click(screen.getByRole('button', { name: copy.attention }));
    expect(recordAttentionCallAction).not.toHaveBeenCalled();
    expect(screen.getByText(copy.attentionConfirm)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: copy.confirm }));
    expect(recordAttentionCallAction).toHaveBeenCalled();
  });

  it('freezes attention, infraction and rabies when the animal is deceased', () => {
    render(<EnforcementPanel {...baseProps} deceased lastRabiesOn={null} />);

    expect(screen.getByText(copy.frozen)).toBeInTheDocument();
    expect(screen.getByText(esAR.registrations.noRabiesCard)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: copy.attention })).toBeDisabled();
    expect(screen.getByRole('button', { name: copy.infraction })).toBeDisabled();
    expect(screen.getByRole('button', { name: copy.rabies })).toBeDisabled();
    expect(screen.queryByRole('button', { name: copy.death })).toBeNull();
  });

  it('lets an admin void an active attention call', () => {
    render(
      <EnforcementPanel
        {...baseProps}
        isAdmin
        calls={[{ id: CALL_ID, createdAt: '2026-10-13T15:00:00Z', voidedAt: null, voidReason: null }]}
      />,
    );

    expect(screen.getByRole('button', { name: copy.void })).toBeInTheDocument();
    expect(screen.getByLabelText(copy.voidReason)).toBeInTheDocument();
  });
});
