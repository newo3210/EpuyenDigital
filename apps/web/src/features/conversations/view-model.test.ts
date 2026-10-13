import { esAR } from '@/i18n/es-AR';
import {
  deliveryBadge,
  formatMessageTime,
  locationLink,
  messagePreview,
  stepLabel,
  threadDisplayName,
} from './view-model';

const copy = esAR.conversations;

// Display name - citizen name, else WhatsApp push name, else masked phone.
describe('threadDisplayName', () => {
  it('prefers the citizen full name', () => {
    expect(threadDisplayName({ citizenName: 'Ana Pérez', pushName: 'Anita', phone: '5492944216586' })).toBe('Ana Pérez');
  });

  it('falls back to the push name for unknown citizens', () => {
    expect(threadDisplayName({ citizenName: null, pushName: 'Anita', phone: '5492944216586' })).toBe('Anita');
  });

  it('falls back to the masked phone when there is no push name', () => {
    expect(threadDisplayName({ citizenName: null, pushName: '  ', phone: '5492944216586' })).toBe('+54 9 294 ***-**86');
  });
});

// Preview - text truncated, media shown as a label.
describe('messagePreview', () => {
  it('keeps short text', () => {
    expect(messagePreview({ kind: 'text', body: 'Hola' })).toBe('Hola');
  });

  it('truncates long text to 80 characters with an ellipsis', () => {
    const preview = messagePreview({ kind: 'text', body: 'a'.repeat(120) });
    expect(preview).toBe(`${'a'.repeat(79)}…`);
  });

  it('collapses whitespace and newlines', () => {
    expect(messagePreview({ kind: 'text', body: '1. Perro\n2. Gato' })).toBe('1. Perro 2. Gato');
  });

  it.each([
    ['image', copy.media.image],
    ['location', copy.media.location],
    ['unknown', copy.media.unknown],
  ] as const)('labels %s messages', (kind, label) => {
    expect(messagePreview({ kind, body: null })).toBe(label);
  });

  it('labels an image with a caption as the media label plus caption', () => {
    expect(messagePreview({ kind: 'image', body: 'Mi perro' })).toBe(`${copy.media.image}: Mi perro`);
  });
});

// Delivery badges - outbound status to es-AR label and tone; inbound has none.
describe('deliveryBadge', () => {
  it.each([
    ['sent', copy.delivery.sent, 'ok'],
    ['simulated', copy.delivery.simulated, 'info'],
    ['blocked', copy.delivery.blocked, 'warn'],
    ['failed', copy.delivery.failed, 'danger'],
  ] as const)('maps %s', (status, label, tone) => {
    expect(deliveryBadge(status)).toEqual({ label, tone });
  });

  it('returns null for inbound / unknown statuses', () => {
    expect(deliveryBadge(null)).toBeNull();
    expect(deliveryBadge('weird')).toBeNull();
  });
});

// Location link - coordinates to an OpenStreetMap link; missing coordinates → none.
describe('locationLink', () => {
  it('builds a map link from coordinates', () => {
    expect(locationLink(-42.2213, -71.4302)).toBe('https://www.openstreetmap.org/?mlat=-42.2213&mlon=-71.4302#map=17/-42.2213/-71.4302');
  });

  it('returns null without both coordinates', () => {
    expect(locationLink(null, -71.43)).toBeNull();
    expect(locationLink(-42.22, null)).toBeNull();
  });
});

// Time - America/Argentina/Buenos_Aires regardless of the server timezone.
describe('formatMessageTime', () => {
  it('renders day and time in Buenos Aires', () => {
    expect(formatMessageTime('2026-10-13T15:04:00Z')).toBe('13/10/2026 12:04');
  });
});

// Step label - open registration step in es-AR.
describe('stepLabel', () => {
  it('maps a known step', () => {
    expect(stepLabel('animal_photos')).toBe(esAR.areas.steps.animal_photos);
  });

  it('returns null without a step and the raw value for an unknown one', () => {
    expect(stepLabel(null)).toBeNull();
    expect(stepLabel('future_step')).toBe('future_step');
  });
});
