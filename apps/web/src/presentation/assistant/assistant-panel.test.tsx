import { render, screen } from '@testing-library/react';
import { AssistantPanel } from './assistant-panel';
import { esAR } from '@/i18n/es-AR';

vi.mock('@/features/assistant/actions', () => ({
  askAssistantAction: vi.fn(),
  attachAssistantDocumentAction: vi.fn(),
}));

describe('AssistantPanel', () => {
  it('shows the institutional question form and hides attach for support', () => {
    render(<AssistantPanel canAttach={false} />);
    expect(screen.getByRole('heading', { name: esAR.assistant.title })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: esAR.assistant.ask })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: esAR.assistant.attach })).not.toBeInTheDocument();
  });
});
