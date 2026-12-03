import { locationLink } from '@/features/conversations/view-model';
import { esAR } from '@/i18n/es-AR';

const copy = esAR.registrations;

// valueLabel - catalog value to es-AR; unexpected values raw, missing → dash.
type ValueField = keyof typeof copy.values;

export function valueLabel(field: ValueField, value: string | null): string {
  if (!value) return copy.notProvided;
  const labels: Record<string, string> = copy.values[field];
  return labels[value] ?? value;
}

// Gallery - numbered animal photos and the health card, each with its signed URL (null when unsigned).
export type GalleryPhoto = { id: string; label: string; url: string | null };
export type Gallery = { animal: GalleryPhoto[]; healthCard: GalleryPhoto[] };
type StoredPhoto = { id: string; kind: string; storagePath: string; createdAt: string };

export function buildGallery(photos: readonly StoredPhoto[], urls: Record<string, string>): Gallery {
  const ordered = [...photos].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const animal = ordered
    .filter((photo) => photo.kind === 'animal')
    .map((photo, index) => ({
      id: photo.id,
      label: `${copy.detail.animalPhoto} ${index + 1}`,
      url: urls[photo.storagePath] ?? null,
    }));
  const healthCard = ordered
    .filter((photo) => photo.kind === 'health_card')
    .map((photo) => ({ id: photo.id, label: copy.detail.healthCard, url: urls[photo.storagePath] ?? null }));
  return { animal, healthCard };
}

// ownerLocation - coordinates with map link, or "Sin ubicación" when the citizen skipped it.
export function ownerLocation(latitude: number | null, longitude: number | null): { text: string; href: string | null } {
  const href = locationLink(latitude, longitude);
  if (!href) return { text: copy.owner.noLocation, href: null };
  return { text: `${latitude}, ${longitude}`, href };
}

// formatRegistrationDate - dd/mm/yyyy in the organization timezone.
const DATE_FORMAT = new Intl.DateTimeFormat('es-AR', {
  timeZone: 'America/Argentina/Buenos_Aires',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

export function formatRegistrationDate(iso: string): string {
  const parts = Object.fromEntries(DATE_FORMAT.formatToParts(new Date(iso)).map((part) => [part.type, part.value]));
  return `${parts.day}/${parts.month}/${parts.year}`;
}

// formatCalendarDate - YYYY-MM-DD from Postgres date, no timezone shift.
export function formatCalendarDate(isoDate: string | null): string {
  if (!isoDate) return copy.noRabiesCard;
  const [year, month, day] = isoDate.split('-');
  if (!year || !month || !day) return copy.notProvided;
  return `${day}/${month}/${year}`;
}

// resolvedPoint - animal coordinates, otherwise the owner's; null when both are missing.
export function resolvedPoint(
  animal: { latitude: number | null; longitude: number | null },
  owner: { latitude: number | null; longitude: number | null } | null,
): { latitude: number; longitude: number } | null {
  const latitude = animal.latitude ?? owner?.latitude ?? null;
  const longitude = animal.longitude ?? owner?.longitude ?? null;
  if (latitude == null || longitude == null) return null;
  return { latitude, longitude };
}

// mapCaption - N on the map and M without location (es-AR copy with placeholders).
export function mapCaption(onMap: number, without: number): string {
  return copy.map.caption.replace('{onMap}', String(onMap)).replace('{without}', String(without));
}
