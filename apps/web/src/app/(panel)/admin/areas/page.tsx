import type { Metadata } from 'next';
import { requirePageRole } from '@/features/auth/server';
import { esAR } from '@/i18n/es-AR';
import { listAreasWithMembers } from '@/infrastructure/repositories/areas';
import { listOrgOperators } from '@/infrastructure/repositories/operators';
import { createServerSupabase } from '@/infrastructure/supabase/server';
import { AreaCard } from '@/presentation/admin/area-card';
import { AreaCreateForm } from '@/presentation/admin/area-create-form';

const copy = esAR.admin.areas;

export const metadata: Metadata = { title: copy.title };

// Admin areas page - RLS-scoped areas with memberships, create form and one card per area.
export default async function AdminAreasPage() {
  const admin = await requirePageRole(['admin']);
  const supabase = await createServerSupabase();
  const [areas, operators] = await Promise.all([
    listAreasWithMembers(supabase, admin.orgId),
    listOrgOperators(supabase, admin.orgId),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-muted">{copy.subtitle}</p>
      <div className="rounded-lg border border-line bg-surface p-4">
        <AreaCreateForm />
      </div>
      {areas.length === 0 ? (
        <p className="rounded-lg border border-line bg-surface px-4 py-8 text-center text-sm text-muted">{copy.empty}</p>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {areas.map((area) => (
            <AreaCard key={area.id} area={area} operators={operators} />
          ))}
        </div>
      )}
    </div>
  );
}
