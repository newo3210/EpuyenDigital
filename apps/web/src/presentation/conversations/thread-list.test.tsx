import { render, screen, within } from '@testing-library/react';
import { esAR } from '@/i18n/es-AR';
import type { AreaThread } from '@/infrastructure/repositories/conversations';
import { encodeThreadKey } from '@/features/conversations/thread-key';
import { ThreadList } from './thread-list';

const copy = esAR.conversations;
const LINE_ID = '3e1f0a2b-4c5d-4e6f-8a7b-9c0d1e2f3a4b';

// Fixtures - an unknown citizen with an open step, and a known one whose last message was a simulated bot reply.
const unknown: AreaThread = {
  lineId: LINE_ID,
  phone: '5492944216586',
  lastMessageAt: '2026-10-13T15:04:00Z',
  lastMessageBody: null,
  lastMessageKind: 'image',
  lastMessageDirection: 'inbound',
  lastMessageOrigin: 'citizen',
  lastDeliveryStatus: null,
  pushName: null,
  citizenName: null,
  openStep: 'animal_photos',
};
const known: AreaThread = {
  ...unknown,
  phone: '5492944000011',
  lastMessageBody: 'Gracias, registramos a Firulais.',
  lastMessageKind: 'text',
  lastMessageDirection: 'outbound',
  lastMessageOrigin: 'bot',
  lastDeliveryStatus: 'simulated',
  citizenName: 'Ana Pérez',
  openStep: null,
};

// Thread list - one row per (line, phone), link by opaque thread key, masked phone for unknown citizens.
describe('ThreadList', () => {
  it('renders rows with name, preview, direction, time and step', () => {
    render(<ThreadList areaSlug="inspectoria" threads={[unknown, known]} page={1} hasNextPage={false} />);

    const rows = screen.getAllByRole('row').slice(1);
    expect(within(rows[0]!).getByText('+54 9 294 ***-**86')).toBeInTheDocument();
    expect(within(rows[0]!).getByText(copy.media.image)).toBeInTheDocument();
    expect(within(rows[0]!).getByText(copy.inbound)).toBeInTheDocument();
    expect(within(rows[0]!).getByText('13/10/2026 12:04')).toBeInTheDocument();
    expect(within(rows[0]!).getByText(esAR.areas.steps.animal_photos)).toBeInTheDocument();

    expect(within(rows[1]!).getByText('Ana Pérez')).toBeInTheDocument();
    expect(within(rows[1]!).getByText('Gracias, registramos a Firulais.')).toBeInTheDocument();
    expect(within(rows[1]!).getByText(copy.delivery.simulated)).toBeInTheDocument();
  });

  it('links each row through the opaque thread key, never the raw phone', () => {
    render(<ThreadList areaSlug="inspectoria" threads={[unknown]} page={1} hasNextPage={false} />);

    const link = screen.getByRole('link', { name: '+54 9 294 ***-**86' });
    expect(link).toHaveAttribute(
      'href',
      `/areas/inspectoria/conversations/${encodeThreadKey({ lineId: LINE_ID, phone: unknown.phone })}`,
    );
    expect(link.getAttribute('href')).not.toContain(unknown.phone);
  });

  it('shows pagination links when there are more pages', () => {
    render(<ThreadList areaSlug="inspectoria" threads={[unknown]} page={2} hasNextPage />);

    expect(screen.getByRole('link', { name: copy.previous })).toHaveAttribute('href', '/areas/inspectoria/conversations?page=1');
    expect(screen.getByRole('link', { name: copy.next })).toHaveAttribute('href', '/areas/inspectoria/conversations?page=3');
  });

  it('shows the empty state', () => {
    render(<ThreadList areaSlug="inspectoria" threads={[]} page={1} hasNextPage={false} />);
    expect(screen.getByText(copy.empty)).toBeInTheDocument();
  });
});
