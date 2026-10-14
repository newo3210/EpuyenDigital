import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { esAR } from '@/i18n/es-AR';
import { RotationPanel } from './rotation-panel';

// Server action mock - returns whatever the test queues.
const { rotateSecretAction } = vi.hoisted(() => ({
  rotateSecretAction: vi.fn<(state: unknown, formData: FormData) => Promise<Record<string, unknown>>>(),
}));
vi.mock('@/features/bot-ops/actions', () => ({ rotateSecretAction }));

const copy = esAR.bot.rotation;
const LINE_ID = '3e1f0a2b-4c5d-4e6f-8a7b-9c0d1e2f3a4b';
const SECRET = 'Zm9vYmFyYmF6cXV4LXNlY3JldC12YWx1ZS0zMi1ieXRlcw';

beforeEach(() => {
  rotateSecretAction.mockReset();
});

// Rotation panel - confirm, rotate, show the plaintext once from the action result.
describe('RotationPanel', () => {
  it('shows no secret before rotating', () => {
    render(<RotationPanel lineId={LINE_ID} lineName="Inspectoría" areaSlug="inspectoria" />);

    expect(screen.queryByLabelText(copy.secretLabel)).not.toBeInTheDocument();
    expect(screen.getByText(copy.hint)).toBeInTheDocument();
  });

  it('rotates after confirmation and shows the plaintext once with instructions', async () => {
    rotateSecretAction.mockResolvedValue({ status: 'ok', secret: SECRET });
    const user = userEvent.setup();
    render(<RotationPanel lineId={LINE_ID} lineName="Inspectoría" areaSlug="inspectoria" />);

    await user.click(screen.getByRole('button', { name: copy.rotate }));
    expect(rotateSecretAction).not.toHaveBeenCalled();
    expect(screen.getByText(copy.rotateConfirm)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: esAR.bot.sendMode.confirm }));

    await waitFor(() => expect(rotateSecretAction).toHaveBeenCalledTimes(1));
    expect(Object.fromEntries(rotateSecretAction.mock.calls[0]?.[1]?.entries() ?? [])).toEqual({
      lineId: LINE_ID,
      areaSlug: 'inspectoria',
    });
    const field = await screen.findByLabelText(copy.secretLabel);
    expect(field).toHaveValue(SECRET);
    expect(field).toHaveAttribute('readonly');
    expect(screen.getByText(copy.instructions)).toBeInTheDocument();
  });

  it('shows the error without a secret field', async () => {
    rotateSecretAction.mockResolvedValue({ status: 'error', message: esAR.bot.errors.FORBIDDEN });
    const user = userEvent.setup();
    render(<RotationPanel lineId={LINE_ID} lineName="Inspectoría" areaSlug="inspectoria" />);

    await user.click(screen.getByRole('button', { name: copy.rotate }));
    await user.click(screen.getByRole('button', { name: esAR.bot.sendMode.confirm }));

    expect(await screen.findByRole('alert')).toHaveTextContent(esAR.bot.errors.FORBIDDEN);
    expect(screen.queryByLabelText(copy.secretLabel)).not.toBeInTheDocument();
  });
});
