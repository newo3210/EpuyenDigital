import { esAR } from '@/i18n/es-AR';
import { LeafletMap } from './leaflet-map';

type MapPreviewProps = {
  latitude: number;
  longitude: number;
  label: string;
};

// Map preview - interactive marker at the resolved point (the OSM text link stays in the field list).
export function MapPreview({ latitude, longitude, label }: MapPreviewProps) {
  return (
    <section aria-label={esAR.registrations.detail.location} className="flex flex-col gap-2">
      <LeafletMap markers={[{ id: 'point', latitude, longitude, label }]} />
    </section>
  );
}