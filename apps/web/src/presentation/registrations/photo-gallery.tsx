import type { GalleryPhoto } from '@/features/registrations/view-model';
import { esAR } from '@/i18n/es-AR';

const copy = esAR.registrations.detail;

// Photo tile - signed image with its label, or a placeholder when the URL could not be signed.
export function PhotoTile({ photo }: { photo: GalleryPhoto }) {
  return (
    <figure className="flex flex-col gap-1">
      {photo.url ? (
        // Signed storage URL (5 min); next/image would need remote patterns per Supabase host.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo.url} alt={photo.label} className="h-40 w-full rounded-md border border-line object-cover" />
      ) : (
        <div className="flex h-40 items-center justify-center rounded-md border border-dashed border-line text-xs text-muted">
          {copy.photoUnavailable}
        </div>
      )}
      <figcaption className="text-xs text-muted">{photo.label}</figcaption>
    </figure>
  );
}
