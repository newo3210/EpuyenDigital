import { render, screen } from '@testing-library/react';
import { esAR } from '@/i18n/es-AR';
import { MapPreview } from './map-preview';

vi.mock('./leaflet-map', () => ({
  LeafletMap: ({ markers }: { markers: { label: string }[] }) => <div data-testid="leaflet-stub">{markers[0]?.label}</div>,
}));

describe('MapPreview', () => {
  it('embeds a stubbed map at the resolved point without hitting the network', () => {
    render(<MapPreview latitude={-42.2213} longitude={-71.4302} label="-42.2213, -71.4302" />);

    expect(screen.getByRole('region', { name: esAR.registrations.detail.location })).toBeInTheDocument();
    expect(screen.getByTestId('leaflet-stub')).toHaveTextContent('-42.2213, -71.4302');
  });
});
