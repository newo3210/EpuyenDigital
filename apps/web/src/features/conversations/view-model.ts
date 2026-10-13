import { maskPhone } from '@epuyen/shared';
import { esAR } from '@/i18n/es-AR';

const copy = esAR.conversations;

// Display limits - preview length in characters.
const PREVIEW_MAX = 80;

// threadDisplayName - citizen name, else WhatsApp push name, else the masked phone.
export function threadDisplayName(input: { citizenName: string | null; pushName: string | null; phone: string }): string {
  const citizenName = input.citizenName?.trim();
  if (citizenName) return citizenName;
  const pushName = input.pushName?.trim();
  if (pushName) return pushName;
  return maskPhone(input.phone);
}

// mediaLabel - es-AR label for non-text kinds (null for text).
function mediaLabel(kind: string): string | null {
  if (kind === 'text') return null;
  return kind in copy.media ? copy.media[kind as keyof typeof copy.media] : copy.media.unknown;
}

// messagePreview - one line: truncated text, or media label (with caption for images).
export function messagePreview(input: { kind: string; body: string | null }): string {
  const text = (input.body ?? '').replace(/\s+/g, ' ').trim();
  const label = mediaLabel(input.kind);
  const line = label ? (text ? `${label}: ${text}` : label) : text;
  return line.length > PREVIEW_MAX ? `${line.slice(0, PREVIEW_MAX - 1)}…` : line;
}

// Delivery badge - outbound status to label and tone; null for inbound or unknown values.
export type BadgeTone = 'ok' | 'info' | 'warn' | 'danger';
const BADGE_TONES = { sent: 'ok', simulated: 'info', blocked: 'warn', failed: 'danger' } as const;

export function deliveryBadge(status: string | null): { label: string; tone: BadgeTone } | null {
  if (!status || !(status in BADGE_TONES)) return null;
  const key = status as keyof typeof BADGE_TONES;
  return { label: copy.delivery[key], tone: BADGE_TONES[key] };
}

// locationLink - OpenStreetMap link for coordinates (no API key, no tracking params).
export function locationLink(latitude: number | null, longitude: number | null): string | null {
  if (latitude === null || longitude === null) return null;
  return `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=17/${latitude}/${longitude}`;
}

// formatMessageTime - dd/mm/yyyy hh:mm in the organization timezone.
const TIME_FORMAT = new Intl.DateTimeFormat('es-AR', {
  timeZone: 'America/Argentina/Buenos_Aires',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export function formatMessageTime(iso: string): string {
  const parts = Object.fromEntries(TIME_FORMAT.formatToParts(new Date(iso)).map((part) => [part.type, part.value]));
  return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute}`;
}

// stepLabel - open registration step in es-AR; unknown steps shown raw, none → null.
export function stepLabel(step: string | null): string | null {
  if (!step) return null;
  return step in esAR.areas.steps ? esAR.areas.steps[step as keyof typeof esAR.areas.steps] : step;
}
