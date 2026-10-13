import Link from 'next/link';
import { esAR } from '@/i18n/es-AR';

const copy = esAR.conversations;

// Page links props - current 1-based page, next-page flag and an href builder that keeps other params.
type PageLinksProps = {
  page: number;
  hasNextPage: boolean;
  hrefFor: (page: number) => string;
};

// Page links - previous / next for server-paginated lists; hidden on a single page.
export function PageLinks({ page, hasNextPage, hrefFor }: PageLinksProps) {
  if (page <= 1 && !hasNextPage) return null;
  return (
    <nav aria-label={copy.page} className="flex items-center gap-3 text-sm">
      {page > 1 && (
        <Link href={hrefFor(page - 1)} className="font-semibold text-brand-700 hover:underline">
          {copy.previous}
        </Link>
      )}
      <span className="text-muted">
        {copy.page} {page}
      </span>
      {hasNextPage && (
        <Link href={hrefFor(page + 1)} className="font-semibold text-brand-700 hover:underline">
          {copy.next}
        </Link>
      )}
    </nav>
  );
}
