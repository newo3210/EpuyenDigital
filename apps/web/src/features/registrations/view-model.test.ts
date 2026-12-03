import { esAR } from '@/i18n/es-AR';
import { buildGallery, formatCalendarDate, formatRegistrationDate, mapCaption, ownerLocation, resolvedPoint, valueLabel } from './view-model';

const copy = esAR.registrations;

// Value labels - catalog values to es-AR, including rabies `unknown`; unknown values shown raw.
describe('valueLabel', () => {
  it.each([
    ['species', 'dog', 'Perro'],
    ['sex', 'female', 'Hembra'],
    ['size', 'medium', 'Mediano'],
    ['sterilized', 'unknown', 'No sabe'],
    ['rabies', 'unknown', 'No sabe'],
    ['rabies', 'up_to_date', 'Al día'],
    ['status', 'active', 'Activo'],
    ['status', 'deceased', 'Fallecido'],
  ] as const)('%s %s → %s', (field, value, label) => {
    expect(valueLabel(field, value)).toBe(label);
  });

  it('shows unexpected values raw and missing ones as a dash', () => {
    expect(valueLabel('species', 'ferret')).toBe('ferret');
    expect(valueLabel('species', null)).toBe(copy.notProvided);
  });
});

// Gallery - animal photos numbered, health card labeled separately; URLs from signed map, missing → null.
describe('buildGallery', () => {
  it('splits animal photos and the health card with labels and signed URLs', () => {
    const gallery = buildGallery(
      [
        { id: 'p2', kind: 'animal', storagePath: 'o/a/2.jpg', createdAt: '2026-10-13T15:02:00Z' },
        { id: 'hc', kind: 'health_card', storagePath: 'o/a/hc.jpg', createdAt: '2026-10-13T15:00:00Z' },
        { id: 'p1', kind: 'animal', storagePath: 'o/a/1.jpg', createdAt: '2026-10-13T15:01:00Z' },
      ],
      { 'o/a/1.jpg': 'https://s/1', 'o/a/hc.jpg': 'https://s/hc' },
    );

    expect(gallery).toEqual({
      animal: [
        { id: 'p1', label: `${copy.detail.animalPhoto} 1`, url: 'https://s/1' },
        { id: 'p2', label: `${copy.detail.animalPhoto} 2`, url: null },
      ],
      healthCard: [{ id: 'hc', label: copy.detail.healthCard, url: 'https://s/hc' }],
    });
  });
});

// Owner location - coordinates with map link or "Sin ubicación".
describe('ownerLocation', () => {
  it('returns "Sin ubicación" when the citizen skipped location', () => {
    expect(ownerLocation(null, null)).toEqual({ text: copy.owner.noLocation, href: null });
  });

  it('returns coordinates with a map link', () => {
    expect(ownerLocation(-42.2213, -71.4302)).toEqual({
      text: '-42.2213, -71.4302',
      href: 'https://www.openstreetmap.org/?mlat=-42.2213&mlon=-71.4302#map=17/-42.2213/-71.4302',
    });
  });
});

// Registration date - Buenos Aires calendar date.
describe('formatRegistrationDate', () => {
  it('uses the Buenos Aires date even after UTC midnight', () => {
    expect(formatRegistrationDate('2026-10-14T02:30:00Z')).toBe('13/10/2026');
  });
});

describe('formatCalendarDate', () => {
  it('formats a Postgres date without shifting the day', () => {
    expect(formatCalendarDate('2026-03-01')).toBe('01/03/2026');
  });

  it('shows sin ficha when empty', () => {
    expect(formatCalendarDate(null)).toBe(copy.noRabiesCard);
  });
});

describe('resolvedPoint', () => {
  it('prefers animal coordinates over the owner', () => {
    expect(resolvedPoint({ latitude: -42.1, longitude: -71.1 }, { latitude: -42.2, longitude: -71.2 })).toEqual({
      latitude: -42.1,
      longitude: -71.1,
    });
  });

  it('falls back to the owner when the animal has no point', () => {
    expect(resolvedPoint({ latitude: null, longitude: null }, { latitude: -42.2, longitude: -71.2 })).toEqual({
      latitude: -42.2,
      longitude: -71.2,
    });
  });
});

describe('mapCaption', () => {
  it('fills on-map and without-location counts', () => {
    expect(mapCaption(12, 3)).toBe('12 animales en el mapa · 3 sin ubicación');
  });
});
