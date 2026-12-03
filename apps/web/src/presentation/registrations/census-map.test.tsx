import { render, screen } from '@testing-library/react';
import { esAR } from '@/i18n/es-AR';
import { CensusMap } from './census-map';

type StubMarker = { id: string; label: string; href?: string; deceased?: boolean };

vi.mock('./leaflet-map', () => ({
  LeafletMap: ({ markers }: { markers: StubMarker[] }) => (
    <ul>
      {markers.map((marker) => (
        <li key={marker.id}>
          {marker.href ? <a href={marker.href}>{marker.label}</a> : marker.label}
          {marker.deceased ? ` · ${esAR.registrations.map.deceased}` : ''}
        </li>
      ))}
    </ul>
  ),
}));

const copy = esAR.registrations;
const ANIMAL_ID = '7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d';

describe('CensusMap', () => {
  it('shows the empty copy when no animal has a point', () => {
    render(<CensusMap areaSlug="inspectoria" points={[]} withoutLocation={4} />);
    expect(screen.getByText(copy.map.empty)).toBeInTheDocument();
  });

  it('captions the map and links deceased animals to their detail', () => {
    render(
      <CensusMap
        areaSlug="inspectoria"
        withoutLocation={1}
        points={[
          {
            id: ANIMAL_ID,
            municipalId: 'EPU-2026-00001',
            name: 'Firulais',
            status: 'deceased',
            latitude: -42.22,
            longitude: -71.43,
          },
        ]}
      />,
    );

    expect(screen.getByText('1 animales en el mapa · 1 sin ubicación')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'EPU-2026-00001 · Firulais' })).toHaveAttribute(
      'href',
      `/areas/inspectoria/registrations/${ANIMAL_ID}`,
    );
    expect(screen.getByText(new RegExp(copy.map.deceased))).toBeInTheDocument();
  });
});
