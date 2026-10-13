import type { ReactNode } from 'react';
import { formatRegistrationDate, ownerLocation, valueLabel, type Gallery } from '@/features/registrations/view-model';
import { esAR } from '@/i18n/es-AR';
import type { AnimalDetail } from '@/infrastructure/repositories/registrations';
import { PhotoTile } from './photo-gallery';

const copy = esAR.registrations;

// Detail props - animal fields (owner rendered separately) and the signed gallery.
type AnimalDetailViewProps = {
  animal: Omit<AnimalDetail, 'owner' | 'photos'>;
  gallery: Gallery;
};

// Field row - label / value pair of the description list.
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <li className="flex flex-col gap-0.5 border-b border-line py-2 last:border-0 sm:flex-row sm:gap-4">
      <span className="w-44 shrink-0 text-xs font-semibold uppercase text-muted">{label}</span>
      <span className="text-sm">{children}</span>
    </li>
  );
}

// Animal detail - every registered field, location link and the labeled photo gallery (no traits).
export function AnimalDetailView({ animal, gallery }: AnimalDetailViewProps) {
  const location = ownerLocation(animal.latitude, animal.longitude);
  const detail = copy.detail;

  return (
    <div className="flex flex-col gap-6">
      {/* Fields - catalog values in es-AR, free text as typed by the citizen. */}
      <ul aria-label={animal.name} className="rounded-lg border border-line bg-surface px-4">
        <Field label={detail.municipalId}>
          <span className="tabular font-mono font-semibold">{animal.municipalId}</span>
        </Field>
        <Field label={detail.status}>{valueLabel('status', animal.status)}</Field>
        <Field label={detail.species}>{valueLabel('species', animal.species)}</Field>
        <Field label={detail.sex}>{valueLabel('sex', animal.sex)}</Field>
        <Field label={detail.breedColor}>{animal.breedColor}</Field>
        <Field label={detail.size}>{valueLabel('size', animal.size)}</Field>
        <Field label={detail.ageStage}>{animal.ageStage}</Field>
        <Field label={detail.sterilized}>{valueLabel('sterilized', animal.sterilized)}</Field>
        <Field label={detail.rabies}>{valueLabel('rabies', animal.rabiesStatus)}</Field>
        <Field label={detail.microchip}>{animal.microchip ?? copy.notProvided}</Field>
        <Field label={detail.location}>
          {location.href ? (
            <a href={location.href} target="_blank" rel="noreferrer" className="font-semibold text-brand-700 hover:underline">
              {location.text}
            </a>
          ) : (
            location.text
          )}
        </Field>
        <Field label={detail.registeredAt}>{formatRegistrationDate(animal.createdAt)}</Field>
      </ul>

      {/* Gallery - animal photos, then the health card in its own labelled region. */}
      <section aria-label={detail.gallery} className="flex flex-col gap-3">
        <h2 className="text-base font-semibold">{detail.gallery}</h2>
        {gallery.animal.length === 0 && gallery.healthCard.length === 0 ? (
          <p className="text-sm text-muted">{detail.noPhotos}</p>
        ) : (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {gallery.animal.map((photo) => (
              <PhotoTile key={photo.id} photo={photo} />
            ))}
          </div>
        )}
        {gallery.healthCard.length > 0 && (
          <section aria-label={detail.healthCard} className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold">{detail.healthCard}</h3>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {gallery.healthCard.map((photo) => (
                <PhotoTile key={photo.id} photo={photo} />
              ))}
            </div>
          </section>
        )}
      </section>
    </div>
  );
}
