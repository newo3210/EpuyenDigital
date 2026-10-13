import 'server-only';
import { cache } from 'react';
import { notFound } from 'next/navigation';
import { listAccessibleAreas } from '@/infrastructure/repositories/areas';
import { createServerSupabase } from '@/infrastructure/supabase/server';
import { resolveArea, type AccessibleArea } from './resolve-area';

// Accessible areas - request-scoped (sidebar + area layout + page share one read), user session client (RLS).
export const getAccessibleAreas = cache(async (): Promise<AccessibleArea[]> => {
  return listAccessibleAreas(await createServerSupabase());
});

// Area guard - accessible area for the URL slug, otherwise Next's 404.
export async function requireArea(slug: string): Promise<AccessibleArea> {
  return resolveArea(slug, { listAccessibleAreas: getAccessibleAreas, notFound });
}
