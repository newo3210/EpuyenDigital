import { render, screen } from '@testing-library/react';
import { esAR } from '@/i18n/es-AR';
import { MessageComposer } from './message-composer';

vi.mock('@/features/outbound/actions', () => ({
  sendComposerTextAction: vi.fn(),
}));

describe('MessageComposer knowledge attach', () => {
  it('offers an optional public document id', () => {
    render(<MessageComposer conversationId="11111111-1111-4111-8111-111111111111" />);
    expect(screen.getByLabelText(esAR.inbox.composer.knowledgeDocumentLabel)).toBeInTheDocument();
  });
});
