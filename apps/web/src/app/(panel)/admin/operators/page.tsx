import type { Metadata } from 'next';
import { requirePageRole } from '@/features/auth/server';
import { esAR } from '@/i18n/es-AR';
import { listAreasWithMembers } from '@/infrastructure/repositories/areas';
import { listOrgOperators } from '@/infrastructure/repositories/operators';
import { createServerSupabase } from '@/infrastructure/supabase/server';
import { OperatorCreateForm } from '@/presentation/admin/operator-create-form';
import { OperatorTable } from '@/presentation/admin/operator-table';

const copy = esAR.admin.operators;

export const metadata: Metadata = { title: copy.title };

// Admin operators page - org operators with their areas and the create-operator form.
export default async function AdminOperatorsPage() {
  const admin = await requirePageRole(['admin']);
  const supabase = await createServerSupabase();
  const [operators, areas] = await Promise.all([
    listOrgOperators(supabase, admin.orgId),
    listAreasWithMembers(supabase, admin.orgId),
  ]);

  // Area names per operator - inverted from the area memberships.
  const areaNamesByUser: Record<string, string[]> = {};
  for (const area of areas) {
    for (const member of area.members) (areaNamesByUser[member.userId] ??= []).push(area.name);
  }

  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-muted">{copy.subtitle}</p>
      <div className="rounded-lg border border-line bg-surface p-4">
        <OperatorCreateForm areas={areas.filter((area) => area.isActive).map(({ id, name }) => ({ id, name }))} />
      </div>
      <OperatorTable operators={operators} areaNamesByUser={areaNamesByUser} />
    </div>
  );
}
