import { render, screen, within } from '@testing-library/react';
import { esAR } from '@/i18n/es-AR';
import { RegistrationTable } from './registration-table';

const copy = esAR.registrations;
const ANIMAL_ID = '7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d';

const row = {
  id: ANIMAL_ID,
  municipalId: 'EPU-2026-00001',
  name: 'Firulais',
  species: 'dog',
  ownerName: 'Ana Pérez',
  createdAt: '2026-10-13T15:00:00Z',
  photoCount: 3,
  attentionCallCount: 2,
  infractionCount: 1,
  lastRabiesOn: '2026-03-01',
  status: 'active',
};

// Registrations table - municipal id links to detail; species label, owner, Buenos Aires date, photo count.
describe('RegistrationTable', () => {
  it('renders one row per animal', () => {
    render(<RegistrationTable areaSlug="inspectoria" rows={[row]} searching={false} />);

    const cells = within(screen.getAllByRole('row')[1]!);
    expect(cells.getByRole('link', { name: 'EPU-2026-00001' })).toHaveAttribute(
      'href',
      `/areas/inspectoria/registrations/${ANIMAL_ID}`,
    );
    expect(cells.getByText('Firulais')).toBeInTheDocument();
    expect(cells.getByText('Perro')).toBeInTheDocument();
    expect(cells.getByText('Ana Pérez')).toBeInTheDocument();
    expect(cells.getByText('13/10/2026')).toBeInTheDocument();
    expect(cells.getByText('01/03/2026')).toBeInTheDocument();
    expect(cells.getByText('2')).toBeInTheDocument();
    expect(cells.getByText('1')).toBeInTheDocument();
    expect(cells.getByText('3')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: copy.columns.attentionCalls })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: copy.columns.infractions })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: copy.columns.lastRabies })).toBeInTheDocument();
  });

  it('distinguishes an empty area from an empty search', () => {
    const { rerender } = render(<RegistrationTable areaSlug="inspectoria" rows={[]} searching={false} />);
    expect(screen.getByText(copy.empty)).toBeInTheDocument();

    rerender(<RegistrationTable areaSlug="inspectoria" rows={[]} searching />);
    expect(screen.getByText(copy.noResults)).toBeInTheDocument();
  });
});
