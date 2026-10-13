import { render, screen, within } from '@testing-library/react';
import { esAR } from '@/i18n/es-AR';
import { OperatorTable } from './operator-table';

const copy = esAR.admin.operators;
const ANA = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';

// Operator table - username, name, role label, status and area names.
describe('OperatorTable', () => {
  it('renders one row per operator with role label and areas', () => {
    render(
      <OperatorTable
        operators={[{ id: ANA, username: 'ana', fullName: 'Ana Pérez', role: 'area_lead', isActive: false }]}
        areaNamesByUser={{ [ANA]: ['Inspectoría', 'Tránsito'] }}
      />,
    );

    const row = screen.getAllByRole('row')[1]!;
    expect(within(row).getByText('ana')).toBeInTheDocument();
    expect(within(row).getByText('Ana Pérez')).toBeInTheDocument();
    expect(within(row).getByText(esAR.roles.area_lead)).toBeInTheDocument();
    expect(within(row).getByText(copy.inactive)).toBeInTheDocument();
    expect(within(row).getByText('Inspectoría, Tránsito')).toBeInTheDocument();
  });

  it('shows the empty state', () => {
    render(<OperatorTable operators={[]} areaNamesByUser={{}} />);
    expect(screen.getByText(copy.empty)).toBeInTheDocument();
  });
});
