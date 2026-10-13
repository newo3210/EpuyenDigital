import { RepositoryError, type DbClient } from './errors';

// Accessible area - active area the caller may open (member, or admin of the org).
export type AccessibleArea = { id: string; name: string; slug: string; color: string | null };

// Area read model - area columns plus its memberships, camelCase.
export type AreaMember = { userId: string; isLead: boolean };
export type AreaWithMembers = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  color: string | null;
  isActive: boolean;
  members: AreaMember[];
};

// Write shapes - new area columns and the membership composite key.
export type NewArea = { name: string; slug: string; description: string | null; color: string | null };
export type AreaPatch = { name?: string; isActive?: boolean };
export type AreaMemberKey = { areaId: string; userId: string };

// Postgres error codes - unique, foreign key and plpgsql raise (membership guard trigger).
const UNIQUE_VIOLATION = '23505';
const MEMBER_REJECT_CODES = new Set(['P0001', '23503']);

// listAreasWithMembers - every area of the org (active and inactive) with embedded memberships.
export async function listAreasWithMembers(client: DbClient, orgId: string): Promise<AreaWithMembers[]> {
  const { data, error } = await client
    .from('areas')
    .select('id, name, slug, description, color, is_active, area_members(user_id, is_lead)')
    .eq('org_id', orgId)
    .order('name');
  if (error) throw new RepositoryError('areas.read_failed', error.message);
  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    color: row.color,
    isActive: row.is_active,
    members: (row.area_members ?? []).map((member) => ({ userId: member.user_id, isLead: member.is_lead })),
  }));
}

// insertArea - new area of the org (RLS: active admin of that org).
export async function insertArea(client: DbClient, orgId: string, area: NewArea): Promise<{ id: string }> {
  const { data, error } = await client
    .from('areas')
    .insert({ org_id: orgId, name: area.name, slug: area.slug, description: area.description, color: area.color })
    .select('id')
    .single();
  if (error) {
    const code = error.code === UNIQUE_VIOLATION ? 'areas.slug_taken' : 'areas.write_failed';
    throw new RepositoryError(code, error.message);
  }
  return { id: data.id };
}

// updateArea - rename and/or toggle activation; zero affected rows means RLS rejected it.
export async function updateArea(client: DbClient, areaId: string, patch: AreaPatch): Promise<void> {
  const { data, error } = await client
    .from('areas')
    .update({
      ...(patch.name !== undefined && { name: patch.name }),
      ...(patch.isActive !== undefined && { is_active: patch.isActive }),
    })
    .eq('id', areaId)
    .select('id');
  if (error) throw new RepositoryError('areas.write_failed', error.message);
  if (!data || data.length === 0) throw new RepositoryError('areas.not_updated', 'no area row was updated');
}

// upsertAreaMember - add a member or change its lead flag; guard trigger / FK rejections map to area_members.rejected.
export async function upsertAreaMember(client: DbClient, member: AreaMemberKey & { isLead: boolean }): Promise<void> {
  const { error } = await client
    .from('area_members')
    .upsert({ area_id: member.areaId, user_id: member.userId, is_lead: member.isLead }, { onConflict: 'area_id,user_id' });
  if (error) {
    const code = MEMBER_REJECT_CODES.has(error.code ?? '') ? 'area_members.rejected' : 'area_members.write_failed';
    throw new RepositoryError(code, error.message);
  }
}

// deleteAreaMember - remove one membership; zero rows means it did not exist or RLS rejected it.
export async function deleteAreaMember(client: DbClient, member: AreaMemberKey): Promise<void> {
  const { data, error } = await client
    .from('area_members')
    .delete()
    .eq('area_id', member.areaId)
    .eq('user_id', member.userId)
    .select('user_id');
  if (error) throw new RepositoryError('area_members.write_failed', error.message);
  if (!data || data.length === 0) throw new RepositoryError('area_members.not_deleted', 'no membership was deleted');
}

// listAccessibleAreas - current_area_ids() (members: their areas; admins: every org area) narrowed to active areas.
export async function listAccessibleAreas(client: DbClient): Promise<AccessibleArea[]> {
  const { data: ids, error: idsError } = await client.rpc('current_area_ids');
  if (idsError) throw new RepositoryError('areas.read_failed', idsError.message);
  if (!ids || ids.length === 0) return [];

  const { data, error } = await client
    .from('areas')
    .select('id, name, slug, color')
    .in('id', ids)
    .eq('is_active', true)
    .order('name');
  if (error) throw new RepositoryError('areas.read_failed', error.message);
  return (data ?? []).map((row) => ({ id: row.id, name: row.name, slug: row.slug, color: row.color }));
}

// areaBelongsToOrg - ownership check before service-role writes reference an area.
export async function areaBelongsToOrg(client: DbClient, areaId: string, orgId: string): Promise<boolean> {
  const { data, error } = await client.from('areas').select('id').eq('id', areaId).eq('org_id', orgId).maybeSingle();
  if (error) throw new RepositoryError('areas.read_failed', error.message);
  return data !== null;
}
