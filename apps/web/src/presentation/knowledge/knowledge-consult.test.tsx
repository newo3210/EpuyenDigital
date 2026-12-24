import { render, screen } from '@testing-library/react';
import { esAR } from '@/i18n/es-AR';
import { KnowledgeConsult } from './knowledge-consult';

vi.mock('@/features/knowledge/actions', () => ({
  publishKnowledgeCardAction: vi.fn(),
  saveKnowledgeManualTextAction: vi.fn(),
  submitKnowledgeCardReviewAction: vi.fn(),
  upsertKnowledgeCardAction: vi.fn(),
}));

const document = {
  id: '11111111-1111-4111-8111-111111111111',
  title: 'Ordenanza 1406',
  sourceKind: 'pdf',
  storagePath: 'org/1406.pdf',
  bodyText: null,
  extractedText: 'ARTICULO 1',
  extractedPages: [{ page: 1, text: 'ARTICULO 1' }],
  manualText: null,
  extractionStatus: 'ready',
  extractionError: null,
  indexStatus: 'ready',
  indexError: null,
  areaId: null,
  visibility: 'public_guidance',
  citizenUse: 'cite_title',
  internalUse: 'cite',
  isActive: true,
};

describe('KnowledgeConsult', () => {
  it('shows original and extracted text without requiring a card', () => {
    render(
      <KnowledgeConsult
        document={document}
        cards={[]}
        originalUrl="https://example.test/original.pdf"
        actorRole="operator"
        leadAreaIds={[]}
      />,
    );
    expect(screen.getByText(esAR.knowledge.originalTitle)).toBeInTheDocument();
    expect(screen.getByText('ARTICULO 1')).toBeInTheDocument();
    expect(screen.getByText(esAR.knowledge.cardsEmpty)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: esAR.knowledge.publishCard })).not.toBeInTheDocument();
  });

  it('hides publish when the actor cannot publish', () => {
    render(
      <KnowledgeConsult
        document={document}
        cards={[
          {
            id: '22222222-2222-4222-8222-222222222222',
            title: 'Tasas',
            topic: 'tasas',
            audience: 'citizen',
            status: 'in_review',
            areaId: '11111111-1111-4111-8111-111111111111',
            summary: 'Resumen',
            validUntil: null,
            validatedAt: null,
          },
        ]}
        originalUrl={null}
        actorRole="area_lead"
        leadAreaIds={['33333333-3333-4333-8333-333333333333']}
      />,
    );
    expect(screen.queryByRole('button', { name: esAR.knowledge.publishCard })).not.toBeInTheDocument();
    expect(screen.getByText(new RegExp(esAR.knowledge.cardStatuses.in_review))).toBeInTheDocument();
  });

  it('shows a page that has no reviewable extracted text', () => {
    render(
      <KnowledgeConsult
        document={{
          ...document,
          extractedPages: [
            { page: 1, text: 'ARTICULO 1' },
            { page: 2, text: '' },
          ],
        }}
        cards={[]}
        originalUrl="https://example.test/original.pdf"
        actorRole="operator"
        leadAreaIds={[]}
      />,
    );
    expect(screen.getByText(`${esAR.knowledge.pageLabel} 2`)).toBeInTheDocument();
    expect(screen.getByText(esAR.knowledge.emptyPage)).toBeInTheDocument();
  });
});
