import { mapCaption } from '@/features/registrations/view-model';
import { esAR } from '@/i18n/es-AR';
import type { RegistrationMapPoint } from '@/infrastructure/repositories/registrations';
import { LeafletMap } from './leaflet-map';

const copy = esAR.registrations;

type CensusMapProps = {
  areaSlug: string;
  points: RegistrationMapPoint[];
  withoutLocation: number;
};

// Census map - every area animal with a resolvable point; deceased markers are labeled.
export function CensusMap({ areaSlug, points, withoutLocation }: CensusMapProps) {
  if (points.length === 0) {
    return <p className="rounded-lg border border-line bg-surface px-4 py-8 text-center text-sm text-muted">{copy.map.empty}</p>;
  }

  return (
    <section aria-label={copy.tabs.map} className="flex flex-col gap-2">
      <p className="text-sm text-muted">{mapCaption(points.length, withoutLocation)}</p>
      <LeafletMap
        fit
        zoom={13}
        markers={points.map((point) => ({
          id: point.id,
          latitude: point.latitude,
          longitude: point.longitude,
          label: `${point.municipalId} · ${point.name}`,
          href: `/areas/${areaSlug}/registrations/${point.id}`,
          deceased: point.status === 'deceased',
        }))}
      />
    </section>
  );
}