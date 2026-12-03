import Link from 'next/link';
import { esAR } from '@/i18n/es-AR';

const copy = esAR.registrations;

// Toolbar props - area base path, active tab and current query.
type RegistrationToolbarProps = {
  basePath: string;
  tab: 'animals' | 'citizens' | 'map';
  q: string;
};

// Registrations toolbar - Animales / Vecinos / Mapa tabs and a GET search form (works without JavaScript).
export function RegistrationToolbar({ basePath, tab, q }: RegistrationToolbarProps) {
  const tabs = [
    { key: 'animals', href: basePath, label: copy.tabs.animals },
    { key: 'citizens', href: `${basePath}?tab=citizens`, label: copy.tabs.citizens },
    { key: 'map', href: `${basePath}?tab=map`, label: copy.tabs.map },
  ] as const;

  return (
    <div className="flex flex-col gap-3">
      <nav aria-label={copy.title} className="flex gap-2 border-b border-line">
        {tabs.map((item) => (
          <Link
            key={item.key}
            href={item.href}
            aria-current={tab === item.key ? 'page' : undefined}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${
              tab === item.key ? 'border-brand-600 text-brand-800' : 'border-transparent text-muted hover:text-ink'
            }`}
          >
            {item.label}
          </Link>
        ))}
      </nav>
      {tab === 'animals' && (
        <form method="get" action={basePath} role="search" className="flex flex-wrap items-end gap-2">
          <label htmlFor="registration-search" className="sr-only">
            {copy.searchLabel}
          </label>
          <input
            id="registration-search"
            name="q"
            type="search"
            defaultValue={q}
            maxLength={80}
            placeholder={copy.searchPlaceholder}
            className="w-full max-w-md rounded-lg border border-line bg-surface px-3 py-2 text-sm outline-none focus-visible:border-brand-600 focus-visible:ring-2 focus-visible:ring-brand-600/30"
          />
          <button
            type="submit"
            className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
          >
            {copy.search}
          </button>
          {q && (
            <Link href={basePath} className="text-sm font-semibold text-brand-700 hover:underline">
              {copy.clear}
            </Link>
          )}
        </form>
      )}
    </div>
  );
}
