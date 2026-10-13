import { formatMessageTime, locationLink, messagePreview } from '@/features/conversations/view-model';
import { esAR } from '@/i18n/es-AR';
import type { ThreadMessage } from '@/infrastructure/repositories/conversations';
import { DeliveryBadge } from './delivery-badge';

const copy = esAR.conversations;

// Thread props - chronological messages and signed URLs keyed by storage path.
type MessageThreadProps = {
  messages: ThreadMessage[];
  photoUrls: Record<string, string>;
};

// Message content - image thumbnail, coordinates with map link, or text / media label.
function MessageContent({ message, photoUrl }: { message: ThreadMessage; photoUrl?: string }) {
  if (message.kind === 'image' && photoUrl) {
    return (
      <div className="flex flex-col gap-1">
        {/* Signed storage URL (5 min); next/image would need remote patterns per Supabase host. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={photoUrl} alt={copy.photoAlt} className="max-h-48 w-auto rounded-md border border-line" />
        {message.body && <p className="whitespace-pre-wrap">{message.body}</p>}
      </div>
    );
  }

  const mapHref = message.kind === 'location' ? locationLink(message.latitude, message.longitude) : null;
  if (mapHref) {
    return (
      <p className="flex flex-wrap items-center gap-2">
        <span className="tabular">{`${message.latitude}, ${message.longitude}`}</span>
        <a href={mapHref} target="_blank" rel="noreferrer" className="font-semibold text-brand-700 hover:underline">
          {copy.openMap}
        </a>
      </p>
    );
  }

  if (message.kind === 'text') return <p className="whitespace-pre-wrap">{message.body}</p>;
  return <p className="italic text-muted">{messagePreview({ kind: message.kind, body: message.body })}</p>;
}

// Message thread - inbound left, outbound right; delivery badge, error code and handset marker on outbound.
export function MessageThread({ messages, photoUrls }: MessageThreadProps) {
  if (messages.length === 0) {
    return <p className="rounded-lg border border-line bg-surface px-4 py-8 text-center text-sm text-muted">{copy.threadEmpty}</p>;
  }

  return (
    <ol className="flex flex-col gap-3">
      {messages.map((message) => {
        const outbound = message.direction === 'outbound';
        return (
          <li key={message.id} className={`flex ${outbound ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`flex max-w-xl flex-col gap-1 rounded-lg border px-3 py-2 text-sm ${
                outbound ? 'border-brand-100 bg-brand-50' : 'border-line bg-surface'
              }`}
            >
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                <span>{outbound ? copy.outbound : copy.inbound}</span>
                <span className="tabular">{formatMessageTime(message.createdAt)}</span>
                {message.origin === 'handset' && <span className="font-semibold text-notice">{copy.handset}</span>}
                <DeliveryBadge status={message.deliveryStatus} errorCode={message.errorCode} />
              </div>
              <MessageContent
                message={message}
                photoUrl={message.storagePath ? photoUrls[message.storagePath] : undefined}
              />
              {message.deliveryStatus === 'failed' && message.errorCode && (
                <details className="text-xs text-danger">
                  <summary className="cursor-pointer">{copy.errorCode}</summary>
                  <code>{message.errorCode}</code>
                </details>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
