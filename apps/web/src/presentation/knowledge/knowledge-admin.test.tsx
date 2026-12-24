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

  it('offers consultation and keeps the index label separate from publication', () => {
    render(
      <KnowledgeAdmin
        documents={[
          {
            id: '22222222-2222-4222-8222-222222222222',
            title: 'Ordenanza 1406',
            sourceKind: 'pdf',
            isActive: true,
            indexStatus: 'ready',
            validUntil: null,
            areaId: areas[0]!.id,
            updatedAt: '2026-12-24T00:00:00.000Z',
            visibility: 'public_guidance',
            citizenUse: 'cite_title',
            internalUse: 'cite',
            shareWithAreaIds: [],
          },
        ]}
        areas={areas}
        botPaused={false}
        canPause={false}
        canSetOrgWide={false}
        filters={{}}
      />,
    );
    expect(screen.getByRole('link', { name: esAR.knowledge.consult })).toHaveAttribute(
      'href',
      '/settings/knowledge/22222222-2222-4222-8222-222222222222',
    );
    expect(screen.getAllByText(new RegExp(esAR.knowledge.status)).length).toBeGreaterThan(0);
    expect(screen.queryByText(esAR.knowledge.cardStatuses.published)).not.toBeInTheDocument();
  });
});
