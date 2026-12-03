import { esAR } from '@/i18n/es-AR';

const copy = esAR.registrations.enforcement;

export type DocumentTile = {
  id: string;
  url: string | null;
  mimeType: string;
  label: string;
};

type DocumentGridProps = {
  title: string;
  items: DocumentTile[];
};

// Document grid - image thumbnails via signed URLs; PDFs as a document tile.
export function DocumentGrid({ title, items }: DocumentGridProps) {
  if (items.length === 0) return null;

  return (
    <section aria-label={title} className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold">{title}</h3>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {items.map((item) => (
          <DocumentTileView key={item.id} item={item} />
        ))}
      </div>
    </section>
  );
}

function DocumentTileView({ item }: { item: DocumentTile }) {
  const isPdf = item.mimeType === 'application/pdf';
  const inner = isPdf ? (
    <span className="flex h-28 items-center justify-center rounded-lg border border-line bg-surface text-sm font-semibold">
      {copy.pdfTile}
    </span>
  ) : item.url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={item.url} alt={item.label} className="h-28 w-full rounded-lg border border-line object-cover" />
  ) : (
    <span className="flex h-28 items-center justify-center rounded-lg border border-line text-sm text-muted">
      {esAR.registrations.detail.photoUnavailable}
    </span>
  );

  if (!item.url) return inner;
  return (
    <a href={item.url} target="_blank" rel="noreferrer" className="block">
      {inner}
      <span className="mt-1 block truncate text-xs text-muted">{item.label}</span>
    </a>
  );
}