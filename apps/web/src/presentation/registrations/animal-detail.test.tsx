import { render, screen, within } from '@testing-library/react';
import { esAR } from '@/i18n/es-AR';
import { AnimalDetailView } from './animal-detail';

const copy = esAR.registrations;

// Fixture - animal with unknown rabies, two animal photos (one unsigned) and a health card.
const animal = {
  id: '7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d',
  municipalId: 'EPU-2026-00001',
  name: 'Firulais',
  species: 'dog',
  sex: 'male',
  breedColor: 'Mestizo negro',
  size: 'medium',
  ageStage: 'Adulto',
  sterilized: 'yes',
  rabiesStatus: 'unknown',
  microchip: null,
  status: 'active',
  latitude: -42.2213,
  longitude: -71.4302,
  createdAt: '2026-10-13T15:00:00Z',
  attentionCallCount: 0,
  infractionCount: 0,
  lastRabiesOn: null,
  deceasedOn: null,
};

const gallery = {
  animal: [
    { id: 'p1', label: `${copy.detail.animalPhoto} 1`, url: 'https://s/1' },
    { id: 'p2', label: `${copy.detail.animalPhoto} 2`, url: null },
  ],
  healthCard: [{ id: 'hc', label: copy.detail.healthCard, url: 'https://s/hc' }],
};

// Animal detail - every field (rabies unknown), location link, labeled gallery, no traits.
describe('AnimalDetailView', () => {
  it('shows every animal field with es-AR values', () => {
    render(<AnimalDetailView animal={animal} gallery={gallery} />);

    const fields = screen.getByRole('list', { name: animal.name });
    expect(within(fields).getByText('EPU-2026-00001')).toBeInTheDocument();
    expect(within(fields).getByText('Perro')).toBeInTheDocument();
    expect(within(fields).getByText('Macho')).toBeInTheDocument();
    expect(within(fields).getByText('Mestizo negro')).toBeInTheDocument();
    expect(within(fields).getByText('Mediano')).toBeInTheDocument();
    expect(within(fields).getByText('Adulto')).toBeInTheDocument();
    expect(within(fields).getByText('Sí')).toBeInTheDocument();
    expect(within(fields).getByText('No sabe')).toBeInTheDocument();
    expect(within(fields).getByText('Activo')).toBeInTheDocument();
    expect(within(fields).getByText('13/10/2026')).toBeInTheDocument();
    expect(within(fields).getByRole('link', { name: '-42.2213, -71.4302' })).toHaveAttribute(
      'href',
      'https://www.openstreetmap.org/?mlat=-42.2213&mlon=-71.4302#map=17/-42.2213/-71.4302',
    );
  });

  it('renders the gallery with labeled animal photos and a separate health card', () => {
    render(<AnimalDetailView animal={animal} gallery={gallery} />);

    expect(screen.getByRole('img', { name: `${copy.detail.animalPhoto} 1` })).toHaveAttribute('src', 'https://s/1');
    expect(screen.getByText(copy.detail.photoUnavailable)).toBeInTheDocument();
    const healthCard = screen.getByRole('region', { name: copy.detail.healthCard });
    expect(within(healthCard).getByRole('img', { name: copy.detail.healthCard })).toHaveAttribute('src', 'https://s/hc');
  });

  it('shows no AI traits', () => {
    const { container } = render(<AnimalDetailView animal={animal} gallery={gallery} />);
    expect(container.textContent).not.toMatch(/rasgo|trait/i);
  });

  it('shows the empty gallery message', () => {
    render(<AnimalDetailView animal={animal} gallery={{ animal: [], healthCard: [] }} />);
    expect(screen.getByText(copy.detail.noPhotos)).toBeInTheDocument();
  });
});
