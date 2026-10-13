import { render, screen } from '@testing-library/react';
import { encodeThreadKey } from '@/features/conversations/thread-key';
import { esAR } from '@/i18n/es-AR';
import { OwnerCard } from './owner-card';

const copy = esAR.registrations.owner;
const LINE_ID = '3e1f0a2b-4c5d-4e6f-8a7b-9c0d1e2f3a4b';

const owner = {
  id: '5e6f7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b',
  fullName: 'Ana Pérez',
  documentId: '30123456',
  addressLine: 'Los Cipreses 123',
  latitude: null,
  longitude: null,
  phones: ['5492944216586'],
};

// Owner card - identity, document, address, phones, location or "Sin ubicación", link to the thread.
describe('OwnerCard', () => {
  it('shows "Sin ubicación" when the citizen skipped location', () => {
    render(<OwnerCard owner={owner} areaSlug="inspectoria" lineId={LINE_ID} />);

    expect(screen.getByText('Ana Pérez')).toBeInTheDocument();
    expect(screen.getByText('30123456')).toBeInTheDocument();
    expect(screen.getByText('Los Cipreses 123')).toBeInTheDocument();
    expect(screen.getByText('5492944216586')).toBeInTheDocument();
    expect(screen.getByText(copy.noLocation)).toBeInTheDocument();
  });

  it('shows coordinates with a map link when present', () => {
    render(<OwnerCard owner={{ ...owner, latitude: -42.2213, longitude: -71.4302 }} areaSlug="inspectoria" lineId={LINE_ID} />);
    expect(screen.getByRole('link', { name: '-42.2213, -71.4302' })).toBeInTheDocument();
  });

  it('links to the owner conversation through the opaque thread key', () => {
    render(<OwnerCard owner={owner} areaSlug="inspectoria" lineId={LINE_ID} />);

    expect(screen.getByRole('link', { name: copy.conversation })).toHaveAttribute(
      'href',
      `/areas/inspectoria/conversations/${encodeThreadKey({ lineId: LINE_ID, phone: '5492944216586' })}`,
    );
  });

  it('omits the conversation link when the area has no line', () => {
    render(<OwnerCard owner={owner} areaSlug="inspectoria" lineId={null} />);
    expect(screen.queryByRole('link', { name: copy.conversation })).not.toBeInTheDocument();
  });
});
