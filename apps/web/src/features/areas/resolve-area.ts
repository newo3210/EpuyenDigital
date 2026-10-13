import { areaSlugSchema } from '@/contracts/registrations';
import type { AccessibleArea } from '@/infrastructure/repositories/areas';

export type { AccessibleArea };

// Resolve ports - RLS-scoped accessible areas and Next's notFound().
export type ResolveAreaDeps = {
  listAccessibleAreas: () => Promise<AccessibleArea[]>;
  notFound: () => never;
};

// resolveArea - URL slug to an accessible area; anything else is a 404 so area existence never leaks.
export async function resolveArea(slug: string, deps: ResolveAreaDeps): Promise<AccessibleArea> {
  if (!areaSlugSchema.safeParse(slug).success) return deps.notFound();
  const area = (await deps.listAccessibleAreas()).find((candidate) => candidate.slug === slug);
  return area ?? deps.notFound();
}
