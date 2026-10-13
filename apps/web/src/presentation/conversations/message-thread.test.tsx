import { render, screen, within } from '@testing-library/react';
import { esAR } from '@/i18n/es-AR';
import type { ThreadMessage } from '@/infrastructure/repositories/conversations';
import { MessageThread } from './message-thread';

const copy = esAR.conversations;

// Fixture factory - one thread message with overrides.
function message(overrides: Partial<ThreadMessage>): ThreadMessage {
  return {
    id: crypto.randomUUID(),
    direction: 'inbound',
    kind: 'text',
    body: null,
    storagePath: null,
    latitude: null,
    longitude: null,
    deliveryStatus: null,
    origin: 'citizen',
    errorCode: null,
    createdAt: '2026-10-13T15:04:00Z',
    ...overrides,
  };
}

// Message thread - chronological messages with media, location, delivery badges and handset marker.
describe('MessageThread', () => {
  it('shows text with time and direction', () => {
    render(<MessageThread messages={[message({ body: 'Hola' })]} photoUrls={{}} />);

    const item = screen.getByRole('listitem');
    expect(within(item).getByText('Hola')).toBeInTheDocument();
    expect(within(item).getByText('13/10/2026 12:04')).toBeInTheDocument();
    expect(within(item).getByText(copy.inbound)).toBeInTheDocument();
  });

  it.each([
    ['sent', copy.delivery.sent],
    ['simulated', copy.delivery.simulated],
    ['blocked', copy.delivery.blocked],
    ['failed', copy.delivery.failed],
  ] as const)('shows the %s badge on outbound messages', (status, label) => {
    render(
      <MessageThread
        messages={[message({ direction: 'outbound', origin: 'bot', body: 'Respuesta', deliveryStatus: status })]}
        photoUrls={{}}
      />,
    );
    expect(screen.getByText(label)).toBeInTheDocument();
  });

  it('exposes the redacted error code of a failed message', () => {
    render(
      <MessageThread
        messages={[
          message({ direction: 'outbound', origin: 'bot', body: 'x', deliveryStatus: 'failed', errorCode: 'EVOLUTION_HTTP_500' }),
        ]}
        photoUrls={{}}
      />,
    );
    expect(screen.getByText(copy.delivery.failed)).toHaveAttribute('title', `${copy.errorCode}: EVOLUTION_HTTP_500`);
    expect(screen.getByText('EVOLUTION_HTTP_500')).toBeInTheDocument();
  });

  it('marks messages typed on the line handset', () => {
    render(
      <MessageThread
        messages={[message({ direction: 'outbound', origin: 'handset', body: 'Le escribo desde el municipio', deliveryStatus: 'sent' })]}
        photoUrls={{}}
      />,
    );
    expect(screen.getByText(copy.handset)).toBeInTheDocument();
  });

  it('renders a stored image thumbnail from its signed URL, or the media label without one', () => {
    const path = 'org/area/msg-1.jpg';
    render(
      <MessageThread
        messages={[message({ kind: 'image', storagePath: path }), message({ kind: 'image', storagePath: null })]}
        photoUrls={{ [path]: 'https://local/signed/msg-1.jpg?token=t' }}
      />,
    );

    expect(screen.getByRole('img', { name: copy.photoAlt })).toHaveAttribute('src', 'https://local/signed/msg-1.jpg?token=t');
    expect(screen.getByText(copy.media.image)).toBeInTheDocument();
  });

  it('renders coordinates with a map link for locations', () => {
    render(<MessageThread messages={[message({ kind: 'location', latitude: -42.2213, longitude: -71.4302 })]} photoUrls={{}} />);

    expect(screen.getByText('-42.2213, -71.4302')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: copy.openMap })).toHaveAttribute(
      'href',
      'https://www.openstreetmap.org/?mlat=-42.2213&mlon=-71.4302#map=17/-42.2213/-71.4302',
    );
  });

  it('shows the empty state', () => {
    render(<MessageThread messages={[]} photoUrls={{}} />);
    expect(screen.getByText(copy.threadEmpty)).toBeInTheDocument();
  });
});
