import { render, screen } from '@testing-library/react';
import { esAR } from '@/i18n/es-AR';
import { DocumentGrid } from './document-grid';

const copy = esAR.registrations;

describe('DocumentGrid', () => {
  it('renders image thumbnails through signed URLs', () => {
    render(
      <DocumentGrid
        title={copy.enforcement.infractionsGrid}
        items={[{ id: 'a', url: 'https://s/acta.jpg', mimeType: 'image/jpeg', label: 'acta.jpg' }]}
      />,
    );

    expect(screen.getByRole('img', { name: 'acta.jpg' })).toHaveAttribute('src', 'https://s/acta.jpg');
    expect(screen.getByRole('link', { name: /acta.jpg/ })).toHaveAttribute('href', 'https://s/acta.jpg');
  });

  it('renders a PDF tile instead of an image', () => {
    render(
      <DocumentGrid
        title={copy.enforcement.rabiesGrid}
        items={[{ id: 'p', url: 'https://s/ficha.pdf', mimeType: 'application/pdf', label: 'ficha.pdf' }]}
      />,
    );

    expect(screen.getByText(copy.enforcement.pdfTile)).toBeInTheDocument();
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.getByRole('link', { name: /ficha.pdf/ })).toHaveAttribute('href', 'https://s/ficha.pdf');
  });

  it('renders nothing when the list is empty', () => {
    const { container } = render(<DocumentGrid title={copy.enforcement.infractionsGrid} items={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
