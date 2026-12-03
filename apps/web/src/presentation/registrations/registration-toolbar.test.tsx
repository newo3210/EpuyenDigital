import { render, screen } from '@testing-library/react';
import { esAR } from '@/i18n/es-AR';
import { RegistrationToolbar } from './registration-toolbar';

const copy = esAR.registrations;

describe('RegistrationToolbar', () => {
  it('includes the map tab next to animals and citizens', () => {
    render(<RegistrationToolbar basePath="/areas/inspectoria/registrations" tab="map" q="" />);

    expect(screen.getByRole('link', { name: copy.tabs.animals })).toHaveAttribute('href', '/areas/inspectoria/registrations');
    expect(screen.getByRole('link', { name: copy.tabs.citizens })).toHaveAttribute(
      'href',
      '/areas/inspectoria/registrations?tab=citizens',
    );
    expect(screen.getByRole('link', { name: copy.tabs.map })).toHaveAttribute('href', '/areas/inspectoria/registrations?tab=map');
    expect(screen.getByRole('link', { name: copy.tabs.map })).toHaveAttribute('aria-current', 'page');
    expect(screen.queryByRole('search')).toBeNull();
  });
});
