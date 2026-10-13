import type { ReactNode } from 'react';
import { requirePageRole } from '@/features/auth/server';
import { esAR } from '@/i18n/es-AR';
import { AdminTabs } from '@/presentation/admin/admin-tabs';

// Admin layout - active admins only (403 otherwise); title and section tabs.
export default async function AdminLayout({ children }: { children: ReactNode }) {
  await requirePageRole(['admin']);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-3">
        <h1 className="text-xl font-semibold">{esAR.admin.title}</h1>
        <AdminTabs />
      </header>
      {children}
    </div>
  );
}
