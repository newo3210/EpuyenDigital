import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { requireArea } from '@/features/areas/server';
import { buildGallery } from '@/features/registrations/view-model';
import { esAR } from '@/i18n/es-AR';
import { findAreaAnimal, findAreaLineId } from '@/infrastructure/repositories/registrations';
import { signAnimalMediaPaths } from '@/infrastructure/storage/animal-media';
import { createServerSupabase } from '@/infrastructure/supabase/server';
import { AnimalDetailView } from '@/presentation/registrations/animal-detail';
import { OwnerCard } from '@/presentation/registrations/owner-card';

const copy = esAR.registrations;

export const metadata: Metadata = { title: copy.title };

// Page props - Next 15 async params (area slug + animal id).
type AnimalPageProps = {
  params: Promise<{ areaSlug: string; animalId: string }>;
};

// Animal page - detail, signed gallery (300 s, user client) and owner card; 404 outside the area.
export default async function AnimalPage({ params }: AnimalPageProps) {
  const { areaSlug, animalId } = await params;
  const area = await requireArea(areaSlug);
  if (!z.string().uuid().safeParse(animalId).success) notFound();

  const supabase = await createServerSupabase();
  const [animal, lineId] = await Promise.all([
    findAreaAnimal(supabase, { areaId: area.id, animalId }),
    findAreaLineId(supabase, area.id),
  ]);
  if (!animal) notFound();

  const urls = await signAnimalMediaPaths(
    supabase,
    animal.photos.map((photo) => photo.storagePath),
  );
  const { owner, photos, ...fields } = animal;

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-col gap-1">
        <Link href={`/areas/${area.slug}/registrations`} className="text-sm font-semibold text-brand-700 hover:underline">
          ← {copy.back}
        </Link>
        <h1 className="text-xl font-semibold">{animal.name}</h1>
      </header>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <AnimalDetailView animal={fields} gallery={buildGallery(photos, urls)} />
        {owner && <OwnerCard owner={owner} areaSlug={area.slug} lineId={lineId} />}
      </div>
    </div>
  );
}
