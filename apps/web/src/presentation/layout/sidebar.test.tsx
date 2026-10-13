import { render, screen, within } from '@testing-library/react';
import { esAR } from '@/i18n/es-AR';
import { Sidebar } from './sidebar';

// Router mock - current pathname drives the active link.
const { pathname } = vi.hoisted(() => ({ pathname: { current: '/areas/inspectoria/conversations' } }));
vi.mock('next/navigation', () => ({ usePathname: () => pathname.current }));

const areas = [
  { id: '0b9f6c2e-3d4a-4e5f-8a9b-1c2d3e4f5a6b', name: 'Inspectoría', slug: 'inspectoria', color: '#0f766e' },
  { id: '1c0a7d3f-4e5b-4f6a-9b0c-2d3e4f5a6b7c', name: 'Obras', slug: 'obras', color: null },
];

beforeEach(() => {
  pathname.current = '/areas/inspectoria/conversations';
});

// Sidebar areas - one group per accessible area with Conversaciones, Registros and Bot.
describe('Sidebar areas', () => {
  it('lists each accessible area with its three links', () => {
    render(<Sidebar role="operator" areas={areas} />);

    const group = screen.getByRole('navigation', { name: `${esAR.areas.navLabel} Inspectoría` });
    const links = within(group).getAllByRole('link');
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/areas/inspectoria/conversations',
      '/areas/inspectoria/registrations',
      '/areas/inspectoria/bot',
    ]);
    expect(within(group).getByText('Inspectoría')).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: `${esAR.areas.navLabel} Obras` })).toBeInTheDocument();
  });

  it('marks the current area section as the active page', () => {
    render(<Sidebar role="operator" areas={areas} />);

    const group = screen.getByRole('navigation', { name: `${esAR.areas.navLabel} Inspectoría` });
    expect(within(group).getByRole('link', { name: esAR.areas.nav.conversations })).toHaveAttribute('aria-current', 'page');
    expect(within(group).getByRole('link', { name: esAR.areas.nav.bot })).not.toHaveAttribute('aria-current');
  });

  it('renders no area group when the operator has no areas', () => {
    render(<Sidebar role="operator" areas={[]} />);

    expect(screen.queryByRole('navigation', { name: new RegExp(esAR.areas.navLabel) })).not.toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: esAR.nav.label })).toBeInTheDocument();
  });
});
