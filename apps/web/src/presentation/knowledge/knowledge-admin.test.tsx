import { render, screen } from '@testing-library/react';
import { esAR } from '@/i18n/es-AR';
import { KnowledgeAdmin } from './knowledge-admin';

vi.mock('@/features/knowledge/actions', () => ({
  reindexKnowledgeDocumentAction: vi.fn(),
  setKnowledgeDocumentActiveAction: vi.fn(),
  setOrgBotPausedAction: vi.fn(),
  upsertKnowledgeDocumentAction: vi.fn(),
}));

const areas = [{ id: '11111111-1111-4111-8111-111111111111', name: 'Obras' }];

describe('KnowledgeAdmin org-wide option', () => {
  it('hides the whole-organization option from an area lead', () => {
    render(
      <KnowledgeAdmin
        documents={[]}
        areas={areas}
        botPaused={false}
        canPause={false}
        canSetOrgWide={false}
        filters={{}}
      />,
    );
    expect(screen.queryByRole('option', { name: esAR.knowledge.orgWide })).not.toBeInTheDocument();
  });
});
