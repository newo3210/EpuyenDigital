import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { esAR } from '@/i18n/es-AR';
import type { AreaWithMembers } from '@/infrastructure/repositories/areas';
import type { OperatorSummary } from '@/infrastructure/repositories/operators';
import { AreaCard } from './area-card';

// Server action mocks - each resolves ok so the card stays interactive.
const actions = vi.hoisted(() => {
  const ok = async () => ({ status: 'ok', message: 'Cambios guardados.' });
  return {
    updateAreaAction: vi.fn<(state: unknown, formData: FormData) => Promise<Record<string, unknown>>>(ok),
    addAreaMemberAction: vi.fn<(state: unknown, formData: FormData) => Promise<Record<string, unknown>>>(ok),
    removeAreaMemberAction: vi.fn<(state: unknown, formData: FormData) => Promise<Record<string, unknown>>>(ok),
  };
});
vi.mock('@/features/admin/actions', () => actions);

const copy = esAR.admin.areas;

// Fixtures - one active area with a lead; three operators (one member, one free, one inactive).
const AREA_ID = '0b9f6c2e-3d4a-4e5f-8a9b-1c2d3e4f5a6b';
const ANA = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';
const JUAN = '2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e';
const OLGA = '3c4d5e6f-7a8b-4c9d-8e1f-2a3b4c5d6e7f';

const area: AreaWithMembers = {
  id: AREA_ID,
  name: 'Inspectoría',
  slug: 'inspectoria',
  description: null,
  color: null,
  isActive: true,
  members: [{ userId: ANA, isLead: true }],
};

const operators: OperatorSummary[] = [
  { id: ANA, username: 'ana', fullName: 'Ana Pérez', role: 'area_lead', isActive: true },
  { id: JUAN, username: 'juan', fullName: 'Juan Gómez', role: 'operator', isActive: true },
  { id: OLGA, username: 'olga', fullName: 'Olga Ruiz', role: 'operator', isActive: false },
];

beforeEach(() => {
  Object.values(actions).forEach((action) => action.mockClear());
});

// Area card - status, rename/toggle, members with lead badge, add/remove membership.
describe('AreaCard', () => {
  it('lists members by name with the lead badge', () => {
    render(<AreaCard area={area} operators={operators} />);

    const members = screen.getByRole('list', { name: copy.members });
    expect(within(members).getByText('Ana Pérez')).toBeInTheDocument();
    expect(within(members).getByText(copy.lead)).toBeInTheDocument();
    expect(screen.getByText(copy.active)).toBeInTheDocument();
  });

  it('offers only active non-members in the add-member select', () => {
    render(<AreaCard area={area} operators={operators} />);

    const select = screen.getByLabelText(copy.memberLabel);
    const options = within(select)
      .getAllByRole('option')
      .map((option) => option.textContent);
    expect(options).toEqual(['Juan Gómez (juan)']);
  });

  it('deactivates an active area', async () => {
    const user = userEvent.setup();
    render(<AreaCard area={area} operators={operators} />);

    await user.click(screen.getByRole('button', { name: copy.deactivate }));

    await waitFor(() => expect(actions.updateAreaAction).toHaveBeenCalledTimes(1));
    const sent = actions.updateAreaAction.mock.calls[0]?.[1];
    expect(sent?.get('areaId')).toBe(AREA_ID);
    expect(sent?.get('isActive')).toBe('false');
  });

  it('adds a member with the lead flag', async () => {
    const user = userEvent.setup();
    render(<AreaCard area={area} operators={operators} />);

    await user.click(screen.getByLabelText(copy.leadLabel));
    await user.click(screen.getByRole('button', { name: copy.addMember }));

    await waitFor(() => expect(actions.addAreaMemberAction).toHaveBeenCalledTimes(1));
    const sent = actions.addAreaMemberAction.mock.calls[0]?.[1];
    expect(sent?.get('areaId')).toBe(AREA_ID);
    expect(sent?.get('userId')).toBe(JUAN);
    expect(sent?.get('isLead')).toBe('on');
  });

  it('removes a member', async () => {
    const user = userEvent.setup();
    render(<AreaCard area={area} operators={operators} />);

    await user.click(screen.getByRole('button', { name: `${copy.removeMember} Ana Pérez` }));

    await waitFor(() => expect(actions.removeAreaMemberAction).toHaveBeenCalledTimes(1));
    const sent = actions.removeAreaMemberAction.mock.calls[0]?.[1];
    expect(sent?.get('areaId')).toBe(AREA_ID);
    expect(sent?.get('userId')).toBe(ANA);
  });

  it('renames the area', async () => {
    const user = userEvent.setup();
    render(<AreaCard area={area} operators={operators} />);

    const input = screen.getByLabelText(`${copy.nameLabel} Inspectoría`);
    await user.clear(input);
    await user.type(input, 'Inspectoría General');
    await user.click(screen.getByRole('button', { name: copy.rename }));

    await waitFor(() => expect(actions.updateAreaAction).toHaveBeenCalledTimes(1));
    expect(actions.updateAreaAction.mock.calls[0]?.[1].get('name')).toBe('Inspectoría General');
  });
});
