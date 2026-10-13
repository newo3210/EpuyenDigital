import type { ReactNode } from 'react';
import { requireArea } from '@/features/areas/server';

// Area layout props - Next 15 async params carry the area slug.
type AreaLayoutProps = {
  children: ReactNode;
  params: Promise<{ areaSlug: string }>;
};

// Area layout - 404 unless the caller can access the area; area name above every area page.
export default async function AreaLayout({ children, params }: AreaLayoutProps) {
  const area = await requireArea((await params).areaSlug);

  return (
    <div className="flex flex-col gap-4">
      <p className="flex items-center gap-2 text-sm font-semibold text-muted">
        {area.color && <span aria-hidden="true" className="size-2.5 rounded-full" style={{ backgroundColor: area.color }} />}
        {area.name}
      </p>
      {children}
    </div>
  );
}
