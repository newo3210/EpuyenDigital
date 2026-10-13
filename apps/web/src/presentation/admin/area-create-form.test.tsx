import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { esAR } from '@/i18n/es-AR';
import { AreaCreateForm } from './area-create-form';

// Server action mock - returns whatever the test queues.
const { createAreaAction } = vi.hoisted(() => ({
  createAreaAction: vi.fn<(state: unknown, formData: FormData) => Promise<Record<string, unknown>>>(),
}));
vi.mock('@/features/admin/actions', () => ({ createAreaAction }));

const copy = esAR.admin.areas;

beforeEach(() => {
  createAreaAction.mockReset();
});

// Create-area form - sends name/slug/description/color and shows the server outcome.
describe('AreaCreateForm', () => {
  it('sends the typed fields and confirms creation', async () => {
    createAreaAction.mockResolvedValue({ status: 'ok', message: copy.created });
    const user = userEvent.setup();
    render(<AreaCreateForm />);

    await user.type(screen.getByLabelText(copy.nameLabel), 'Tránsito');
    await user.type(screen.getByLabelText(copy.slugLabel), 'transito');
    await user.click(screen.getByRole('button', { name: copy.create }));

    await waitFor(() => expect(createAreaAction).toHaveBeenCalledTimes(1));
    const sent = createAreaAction.mock.calls[0]?.[1];
    expect(sent?.get('name')).toBe('Tránsito');
    expect(sent?.get('slug')).toBe('transito');
    expect(sent?.get('description')).toBe('');
    expect(await screen.findByRole('status')).toHaveTextContent(copy.created);
  });

  it('shows the server field error next to the slug', async () => {
    createAreaAction.mockResolvedValue({
      status: 'error',
      message: esAR.admin.errors.slugTaken,
      fieldErrors: { slug: esAR.admin.errors.areaSlug },
    });
    const user = userEvent.setup();
    render(<AreaCreateForm />);

    await user.type(screen.getByLabelText(copy.nameLabel), 'Tránsito');
    await user.type(screen.getByLabelText(copy.slugLabel), 'X X');
    await user.click(screen.getByRole('button', { name: copy.create }));

    expect(await screen.findByText(esAR.admin.errors.areaSlug)).toBeInTheDocument();
    expect(screen.getByLabelText(copy.slugLabel)).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent(esAR.admin.errors.slugTaken);
  });
});
