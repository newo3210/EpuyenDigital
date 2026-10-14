import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { esAR } from '@/i18n/es-AR';
import { SendModeSwitch } from './send-mode-switch';

// Server action mock - returns whatever the test queues.
const { setSendModeAction } = vi.hoisted(() => ({
  setSendModeAction: vi.fn<(state: unknown, formData: FormData) => Promise<Record<string, unknown>>>(),
}));
vi.mock('@/features/bot-ops/actions', () => ({ setSendModeAction }));

const copy = esAR.bot.sendMode;
const UPDATED_AT = '2026-10-13T15:04:05.123456+00:00';

beforeEach(() => {
  setSendModeAction.mockReset();
});

const sentFields = () => Object.fromEntries(setSendModeAction.mock.calls[0]?.[1]?.entries() ?? []);

// Send-mode switch - pause with one confirmation, resume only with the typed word, read-only for non-admins.
describe('SendModeSwitch', () => {
  it('pauses sending after one confirmation click', async () => {
    setSendModeAction.mockResolvedValue({ status: 'ok', message: copy.paused });
    const user = userEvent.setup();
    render(<SendModeSwitch sendMode="production" allowlistSize={0} updatedAt={UPDATED_AT} canManage areaSlug="inspectoria" />);

    await user.click(screen.getByRole('button', { name: copy.pause }));
    expect(setSendModeAction).not.toHaveBeenCalled();
    expect(screen.getByText(copy.pauseConfirm)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: copy.confirm }));
    await waitFor(() => expect(setSendModeAction).toHaveBeenCalledTimes(1));
    expect(sentFields()).toEqual({ sendMode: 'dry_run', expectedUpdatedAt: UPDATED_AT, areaSlug: 'inspectoria' });
    expect(await screen.findByRole('status')).toHaveTextContent(copy.paused);
  });

  it('cancels the pause confirmation', async () => {
    const user = userEvent.setup();
    render(<SendModeSwitch sendMode="production" allowlistSize={0} updatedAt={UPDATED_AT} canManage areaSlug="inspectoria" />);

    await user.click(screen.getByRole('button', { name: copy.pause }));
    await user.click(screen.getByRole('button', { name: copy.cancel }));
    expect(screen.queryByText(copy.pauseConfirm)).not.toBeInTheDocument();
    expect(setSendModeAction).not.toHaveBeenCalled();
  });

  it('does not submit production until the confirmation word is typed', async () => {
    setSendModeAction.mockResolvedValue({ status: 'ok', message: copy.resumed });
    const user = userEvent.setup();
    render(<SendModeSwitch sendMode="dry_run" allowlistSize={0} updatedAt={UPDATED_AT} canManage areaSlug="inspectoria" />);

    const resume = screen.getByRole('button', { name: copy.resume });
    expect(resume).toBeDisabled();
    await user.type(screen.getByLabelText(copy.resumeLabel), 'producti');
    expect(resume).toBeDisabled();
    await user.type(screen.getByLabelText(copy.resumeLabel), 'on');
    expect(resume).toBeEnabled();

    await user.click(resume);
    await waitFor(() => expect(setSendModeAction).toHaveBeenCalledTimes(1));
    expect(sentFields()).toEqual({
      sendMode: 'production',
      confirmation: 'production',
      expectedUpdatedAt: UPDATED_AT,
      areaSlug: 'inspectoria',
    });
  });

  it('shows allowlist read-only with its size and still offers both switches', () => {
    render(<SendModeSwitch sendMode="allowlist" allowlistSize={3} updatedAt={UPDATED_AT} canManage areaSlug="inspectoria" />);

    expect(screen.getByText('lista permitida')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: copy.pause })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: copy.resume })).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: /lista/i })).not.toBeInTheDocument();
  });

  it('sends an empty expected timestamp when no settings row exists', async () => {
    setSendModeAction.mockResolvedValue({ status: 'ok', message: copy.paused });
    const user = userEvent.setup();
    render(<SendModeSwitch sendMode={null} allowlistSize={0} updatedAt={null} canManage areaSlug="inspectoria" />);

    await user.type(screen.getByLabelText(copy.resumeLabel), 'production');
    await user.click(screen.getByRole('button', { name: copy.resume }));
    await waitFor(() => expect(setSendModeAction).toHaveBeenCalledTimes(1));
    expect(sentFields()).toMatchObject({ expectedUpdatedAt: '' });
  });

  it('shows the mode read-only for non-admins', () => {
    render(
      <SendModeSwitch sendMode="dry_run" allowlistSize={0} updatedAt={UPDATED_AT} canManage={false} areaSlug="inspectoria" />,
    );

    expect(screen.getByText('simulación')).toBeInTheDocument();
    expect(screen.getByText(copy.readOnly)).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('shows the server error', async () => {
    setSendModeAction.mockResolvedValue({ status: 'error', message: esAR.bot.errors.STALE_SETTINGS });
    const user = userEvent.setup();
    render(<SendModeSwitch sendMode="production" allowlistSize={0} updatedAt={UPDATED_AT} canManage areaSlug="inspectoria" />);

    await user.click(screen.getByRole('button', { name: copy.pause }));
    await user.click(screen.getByRole('button', { name: copy.confirm }));
    expect(await screen.findByRole('alert')).toHaveTextContent(esAR.bot.errors.STALE_SETTINGS);
  });
});
