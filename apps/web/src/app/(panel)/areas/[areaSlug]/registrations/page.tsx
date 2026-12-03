import type { Metadata } from 'next';
import { registrationSearchSchema } from '@/contracts/registrations';
import { requireArea } from '@/features/areas/server';
import { classifySearch } from '@/features/registrations/search';
import { esAR } from '@/i18n/es-AR';
import {
  findAreaCitizen,
  findAreaLineId,
  listAreaCitizens,
  listAreaMapPoints,
  listAreaRegistrations,
} from '@/infrastructure/repositories/registrations';
import { createServerSupabase } from '@/infrastructure/supabase/server';
import { CensusMap } from '@/presentation/registrations/census-map';
import { CitizenTable } from '@/presentation/registrations/citizen-table';
import { OwnerCard } from '@/presentation/registrations/owner-card';
import { RegistrationTable } from '@/presentation/registrations/registration-table';
import { RegistrationToolbar } from '@/presentation/registrations/registration-toolbar';
import { PageLinks } from '@/presentation/ui/page-links';

const copy = esAR.registrations;

export const metadata: Metadata = { title: copy.title };

type ServerSupabase = Awaited<ReturnType<typeof createServerSupabase>>;

// Page props - Next 15 async params (area slug) and search params (q, page, tab, citizen).
type RegistrationsPageProps = {
  params: Promise<{ areaSlug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

// Registrations page - animals tab (search + list) or citizens tab (list + owner card), RLS-scoped.
export default async function RegistrationsPage({ params, searchParams }: RegistrationsPageProps) {
  const area = await requireArea((await params).areaSlug);
  const search = registrationSearchSchema.parse(await searchParams);
  const supabase = await createServerSupabase();
  const tab = { supabase, areaId: area.id, areaSlug: area.slug, basePath: `/areas/${area.slug}/registrations`, page: search.page };

  return (
    <div className="flex flex-col gap-4">
      <header>
        <h1 className="text-xl font-semibold">{copy.title}</h1>
        <p className="text-sm text-muted">{copy.subtitle}</p>
      </header>
      <RegistrationToolbar basePath={tab.basePath} tab={search.tab} q={search.q} />
      {search.tab === 'map' ? (
        <MapTab supabase={tab.supabase} areaId={tab.areaId} areaSlug={tab.areaSlug} />
      ) : search.tab === 'animals' ? (
        <AnimalsTab {...tab} q={search.q} />
      ) : (
        <CitizensTab {...tab} citizenId={search.citizen} />
      )}
    </div>
  );
}

// Tab props - request user client, area, base path and page.
type TabProps = {
  supabase: ServerSupabase;
  areaId: string;
  areaSlug: string;
  basePath: string;
  page: number;
};

// Animals tab - classified search applied in the repository; paging keeps the query.
async function AnimalsTab({ supabase, areaId, areaSlug, basePath, page, q }: TabProps & { q: string }) {
  const filter = classifySearch(q);
  const { rows, hasNextPage } = await listAreaRegistrations(supabase, { areaId, page, search: filter });
  const query = q ? `q=${encodeURIComponent(q)}&` : '';

  return (
    <>
      <RegistrationTable areaSlug={areaSlug} rows={rows} searching={filter !== null} />
      <PageLinks page={page} hasNextPage={hasNextPage} hrefFor={(next) => `${basePath}?${query}page=${next}`} />
    </>
  );
}

// Citizens tab - citizens linked to the area with the selected owner card beside the list.
async function CitizensTab({ supabase, areaId, areaSlug, basePath, page, citizenId }: TabProps & { citizenId?: string }) {
  const [{ rows, hasNextPage }, owner, lineId] = await Promise.all([
    listAreaCitizens(supabase, { areaId, page }),
    citizenId ? findAreaCitizen(supabase, { areaId, citizenId }) : Promise.resolve(null),
    findAreaLineId(supabase, areaId),
  ]);

  return (
    <div className={owner ? 'grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]' : undefined}>
      <div className="flex flex-col gap-3">
        <CitizenTable areaSlug={areaSlug} rows={rows} />
        <PageLinks page={page} hasNextPage={hasNextPage} hrefFor={(next) => `${basePath}?tab=citizens&page=${next}`} />
      </div>
      {owner && <OwnerCard owner={owner} areaSlug={areaSlug} lineId={lineId} />}
    </div>
  );
}

// Map tab - every area animal with a resolvable GPS point.
async function MapTab({
  supabase,
  areaId,
  areaSlug,
}: {
  supabase: ServerSupabase;
  areaId: string;
  areaSlug: string;
}) {
  const { points, withoutLocation } = await listAreaMapPoints(supabase, areaId);
  return <CensusMap areaSlug={areaSlug} points={points} withoutLocation={withoutLocation} />;
}
