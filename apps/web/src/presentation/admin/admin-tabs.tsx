'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { esAR } from '@/i18n/es-AR';

// Admin sections - tab order.
const TABS = [
  { href: '/admin/areas', label: esAR.admin.tabs.areas },
  { href: '/admin/operators', label: esAR.admin.tabs.operators },
] as const;

// Admin tabs - section links with the current one marked.
export function AdminTabs() {
  const pathname = usePathname();

  return (
    <nav aria-label={esAR.admin.title} className="flex gap-2 border-b border-line">
      {TABS.map(({ href, label }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-brand-600 ${
              active ? 'border-brand-600 text-brand-800' : 'border-transparent text-muted hover:text-ink'
            }`}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
