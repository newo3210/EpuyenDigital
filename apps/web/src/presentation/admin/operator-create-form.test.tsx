import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { esAR } from '@/i18n/es-AR';
import { OperatorCreateForm } from './operator-create-form';

// Server action mock - returns whatever the test queues.
const { createOperatorAction } = vi.hoisted(() => ({
  createOperatorAction: vi.fn<(state: unknown, formData: FormData) => Promise<Record<string, unknown>>>(),
}));
vi.mock('@/features/admin/actions', () => ({ createOperatorAction }));

const copy = esAR.admin.operators;
const AREA_ID = '0b9f6c2e-3d4a-4e5f-8a9b-1c2d3e4f5a6b';
const areas = [{ id: AREA_ID, name: 'Inspectoría' }];

beforeEach(() => {
  createOperatorAction.mockReset();
});

// Create-operator form - username, name, role, initial password and optional first area.
describe('OperatorCreateForm', () => {
  it('uses a password input for the initial password', () => {
    render(<OperatorCreateForm areas={areas} />);

    expect(screen.getByLabelText(copy.passwordLabel)).toHaveAttribute('type', 'password');
    expect(screen.getByLabelText(copy.passwordLabel)).toHaveAttribute('autocomplete', 'new-password');
  });

  it('sends every field and confirms creation', async () => {
    createOperatorAction.mockResolvedValue({ status: 'ok', message: copy.created });
    const user = userEvent.setup();
    render(<OperatorCreateForm areas={areas} />);

    await user.type(screen.getByLabelText(copy.usernameLabel), 'inspector.juan');
    await user.type(screen.getByLabelText(copy.fullNameLabel), 'Juan Pérez');
    await user.selectOptions(screen.getByLabelText(copy.roleLabel), 'area_lead');
    await user.type(screen.getByLabelText(copy.passwordLabel), 'clave-segura-1');
    await user.selectOptions(screen.getByLabelText(copy.areaLabel), AREA_ID);
    await user.click(screen.getByRole('button', { name: copy.create }));

    await waitFor(() => expect(createOperatorAction).toHaveBeenCalledTimes(1));
    const sent = createOperatorAction.mock.calls[0]?.[1];
    expect(Object.fromEntries(sent?.entries() ?? [])).toEqual({
      username: 'inspector.juan',
      fullName: 'Juan Pérez',
      role: 'area_lead',
      password: 'clave-segura-1',
      areaId: AREA_ID,
    });
    expect(await screen.findByRole('status')).toHaveTextContent(copy.created);
  });

  it('defaults to operator role and no area', async () => {
    createOperatorAction.mockResolvedValue({ status: 'ok', message: copy.created });
    const user = userEvent.setup();
    render(<OperatorCreateForm areas={areas} />);

    await user.click(screen.getByRole('button', { name: copy.create }));

    await waitFor(() => expect(createOperatorAction).toHaveBeenCalledTimes(1));
    const sent = createOperatorAction.mock.calls[0]?.[1];
    expect(sent?.get('role')).toBe('operator');
    expect(sent?.get('areaId')).toBe('');
  });

  it('shows the server error for a taken username', async () => {
    createOperatorAction.mockResolvedValue({ status: 'error', message: esAR.admin.errors.usernameTaken });
    const user = userEvent.setup();
    render(<OperatorCreateForm areas={areas} />);

    await user.type(screen.getByLabelText(copy.usernameLabel), 'ana');
    await user.click(screen.getByRole('button', { name: copy.create }));

    expect(await screen.findByRole('alert')).toHaveTextContent(esAR.admin.errors.usernameTaken);
  });

  it('shows per-field server errors', async () => {
    createOperatorAction.mockResolvedValue({
      status: 'error',
      message: esAR.admin.errors.invalid,
      fieldErrors: { password: esAR.admin.errors.passwordLength },
    });
    const user = userEvent.setup();
    render(<OperatorCreateForm areas={areas} />);

    await user.click(screen.getByRole('button', { name: copy.create }));

    expect(await screen.findByText(esAR.admin.errors.passwordLength)).toBeInTheDocument();
    expect(screen.getByLabelText(copy.passwordLabel)).toHaveAttribute('aria-invalid', 'true');
  });
});
