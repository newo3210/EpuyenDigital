import { render, screen, within } from '@testing-library/react';
import { esAR } from '@/i18n/es-AR';
import { CitizenTable } from './citizen-table';

const copy = esAR.registrations;
const CITIZEN_ID = '5e6f7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b';

// Citizens tab - masked phone, animal count, last contact; the name opens the owner card.
describe('CitizenTable', () => {
  it('renders the citizen once with its animal count', () => {
    render(
      <CitizenTable
        areaSlug="inspectoria"
        rows={[
          {
            id: CITIZEN_ID,
            fullName: 'Ana Pérez',
            documentId: '30123456',
            phone: '5492944216586',
            animalCount: 2,
            lastContactAt: '2026-10-13T16:00:00Z',
          },
        ]}
      />,
    );

    const rows = screen.getAllByRole('row').slice(1);
    expect(rows).toHaveLength(1);
    const cells = within(rows[0]!);
    expect(cells.getByRole('link', { name: 'Ana Pérez' })).toHaveAttribute(
      'href',
      `/areas/inspectoria/registrations?tab=citizens&citizen=${CITIZEN_ID}`,
    );
    expect(cells.getByText('30123456')).toBeInTheDocument();
    expect(cells.getByText('+54 9 294 ***-**86')).toBeInTheDocument();
    expect(cells.getByText('2')).toBeInTheDocument();
    expect(cells.getByText('13/10/2026 13:00')).toBeInTheDocument();
  });

  it('shows the empty state', () => {
    render(<CitizenTable areaSlug="inspectoria" rows={[]} />);
    expect(screen.getByText(copy.citizensEmpty)).toBeInTheDocument();
  });
});
