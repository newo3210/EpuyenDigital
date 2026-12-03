import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { requireArea } from '@/features/areas/server';
import { getCurrentOperator } from '@/features/auth/server';
import { buildGallery, ownerLocation, resolvedPoint } from '@/features/registrations/view-model';
import { esAR } from '@/i18n/es-AR';
import {
  listAnimalAttentionCalls,
  listAnimalInfractions,
  listAnimalRabiesRecords,
} from '@/infrastructure/repositories/enforcement';
import { findAreaAnimal, findAreaLineId } from '@/infrastructure/repositories/registrations';
import { signAnimalMediaPaths } from '@/infrastructure/storage/animal-media';
import { signInspectoriaFilePaths } from '@/infrastructure/storage/inspectoria-files';
import { createServerSupabase } from '@/infrastructure/supabase/server';
import { AnimalDetailView } from '@/presentation/registrations/animal-detail';
import { DocumentGrid } from '@/presentation/registrations/document-grid';
import { EnforcementPanel } from '@/presentation/registrations/enforcement-panel';
import { MapPreview } from '@/presentation/registrations/map-preview';
import { OwnerCard } from '@/presentation/registrations/owner-card';

const copy = esAR.registrations;

export const metadata: Metadata = { title: copy.title };

type AnimalPageProps = {
  params: Promise<{ areaSlug: string; animalId: string }>;
};

// Animal page - fields, enforcement actions, document grids, map preview and owner card.
export default async function AnimalPage({ params }: AnimalPageProps) {
  const { areaSlug, animalId } = await params;
  const area = await requireArea(areaSlug);
  if (!z.string().uuid().safeParse(animalId).success) notFound();

  const supabase = await createServerSupabase();
  const operator = await getCurrentOperator();
  const [animal, lineId, calls, infractions, rabies] = await Promise.all([
    findAreaAnimal(supabase, { areaId: area.id, animalId }),
    findAreaLineId(supabase, area.id),
    listAnimalAttentionCalls(supabase, animalId),
    listAnimalInfractions(supabase, animalId),
    listAnimalRabiesRecords(supabase, animalId),
  ]);
  if (!animal) notFound();

  const urls = await signAnimalMediaPaths(
    supabase,
    animal.photos.map((photo) => photo.storagePath),
  );
  const docUrls = await signInspectoriaFilePaths(supabase, [
    ...infractions.map((row) => row.storagePath),
    ...rabies.map((row) => row.storagePath),
  ]);
  const { owner, photos, ...fields } = animal;
  const point = resolvedPoint(fields, owner);
  const location = ownerLocation(point?.latitude ?? null, point?.longitude ?? null);

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-col gap-1">
        <Link href={`/areas/${area.slug}/registrations`} className="text-sm font-semibold text-brand-700 hover:underline">
          ← {copy.back}
        </Link>
        <h1 className="text-xl font-semibold">{animal.name}</h1>
      </header>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_16rem_22rem]">
        <div className="flex flex-col gap-6">
          <AnimalDetailView animal={fields} gallery={buildGallery(photos, urls)} />
          {point && <MapPreview latitude={point.latitude} longitude={point.longitude} label={location.text} />}
          <DocumentGrid
            title={copy.enforcement.infractionsGrid}
            items={infractions.map((row) => ({
              id: row.id,
              url: docUrls[row.storagePath] ?? null,
              mimeType: row.mimeType,
              label: row.originalFilename,
            }))}
          />
          <DocumentGrid
            title={copy.enforcement.rabiesGrid}
            items={rabies.map((row) => ({
              id: row.id,
              url: docUrls[row.storagePath] ?? null,
              mimeType: row.mimeType,
              label: row.originalFilename,
            }))}
          />
        </div>
        <EnforcementPanel
          animalId={animal.id}
          areaId={area.id}
          areaSlug={area.slug}
          municipalId={animal.municipalId}
          deceased={animal.status === 'deceased'}
          lastRabiesOn={animal.lastRabiesOn}
          attentionCallCount={animal.attentionCallCount}
          infractionCount={animal.infractionCount}
          isAdmin={operator.role === 'admin'}
          calls={calls}
        />
        {owner && <OwnerCard owner={owner} areaSlug={area.slug} lineId={lineId} />}
      </div>
    </div>
  );
}