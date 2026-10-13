import Link from 'next/link';
import { encodeThreadKey } from '@/features/conversations/thread-key';
import { ownerLocation } from '@/features/registrations/view-model';
import { esAR } from '@/i18n/es-AR';
import type { OwnerCardData } from '@/infrastructure/repositories/registrations';

const copy = esAR.registrations;

// Card props - owner data, area slug and the area line used to build the conversation link.
type OwnerCardProps = {
  owner: OwnerCardData;
  areaSlug: string;
  lineId: string | null;
};

// Owner card - identity, document, address, phones, location (or "Sin ubicación") and conversation link.
export function OwnerCard({ owner, areaSlug, lineId }: OwnerCardProps) {
  const location = ownerLocation(owner.latitude, owner.longitude);
  const firstPhone = owner.phones[0];
  const owners = copy.owner;

  return (
    <section aria-label={owners.title} className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4">
      <h2 className="text-base font-semibold">{owners.title}</h2>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
        <dt className="text-xs font-semibold uppercase text-muted">{owners.fullName}</dt>
        <dd>{owner.fullName ?? copy.notProvided}</dd>
        <dt className="text-xs font-semibold uppercase text-muted">{owners.document}</dt>
        <dd className="tabular">{owner.documentId ?? copy.notProvided}</dd>
        <dt className="text-xs font-semibold uppercase text-muted">{owners.address}</dt>
        <dd>{owner.addressLine ?? copy.notProvided}</dd>
        <dt className="text-xs font-semibold uppercase text-muted">{owners.phones}</dt>
        <dd className="tabular flex flex-col">
          {owner.phones.length === 0 ? copy.notProvided : owner.phones.map((phone) => <span key={phone}>{phone}</span>)}
        </dd>
        <dt className="text-xs font-semibold uppercase text-muted">{owners.location}</dt>
        <dd>
          {location.href ? (
            <a href={location.href} target="_blank" rel="noreferrer" className="font-semibold text-brand-700 hover:underline">
              {location.text}
            </a>
          ) : (
            location.text
          )}
        </dd>
      </dl>
      {lineId && firstPhone && (
        <Link
          href={`/areas/${areaSlug}/conversations/${encodeThreadKey({ lineId, phone: firstPhone })}`}
          className="text-sm font-semibold text-brand-700 hover:underline"
        >
          {owners.conversation}
        </Link>
      )}
    </section>
  );
}
