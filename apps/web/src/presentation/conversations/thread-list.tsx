import Link from 'next/link';
import { encodeThreadKey } from '@/features/conversations/thread-key';
import { formatMessageTime, messagePreview, stepLabel, threadDisplayName } from '@/features/conversations/view-model';
import { esAR } from '@/i18n/es-AR';
import type { AreaThread } from '@/infrastructure/repositories/conversations';
import { DeliveryBadge } from './delivery-badge';

const copy = esAR.conversations;

// List props - area slug for links, current page of threads and whether another page exists.
type ThreadListProps = {
  areaSlug: string;
  threads: AreaThread[];
  page: number;
  hasNextPage: boolean;
};

// Thread list - newest conversation first; each contact links to its thread by opaque key.
export function ThreadList({ areaSlug, threads, page, hasNextPage }: ThreadListProps) {
  const base = `/areas/${areaSlug}/conversations`;

  if (threads.length === 0 && page === 1) {
    return <p className="rounded-lg border border-line bg-surface px-4 py-8 text-center text-sm text-muted">{copy.empty}</p>;
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="overflow-x-auto rounded-lg border border-line bg-surface">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-line text-xs uppercase text-muted">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">{copy.columns.contact}</th>
              <th scope="col" className="px-3 py-2 font-medium">{copy.columns.lastMessage}</th>
              <th scope="col" className="px-3 py-2 font-medium">{copy.columns.time}</th>
              <th scope="col" className="px-3 py-2 font-medium">{copy.columns.step}</th>
            </tr>
          </thead>
          <tbody>
            {threads.map((thread) => (
              <tr key={`${thread.lineId}:${thread.phone}`} className="border-b border-line last:border-0">
                <td className="px-3 py-2">
                  <Link
                    href={`${base}/${encodeThreadKey({ lineId: thread.lineId, phone: thread.phone })}`}
                    className="font-semibold text-brand-700 underline-offset-2 hover:underline"
                  >
                    {threadDisplayName(thread)}
                  </Link>
                </td>
                <td className="max-w-md px-3 py-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs text-muted">
                      {thread.lastMessageDirection === 'outbound' ? copy.outbound : copy.inbound}
                    </span>
                    <span className="truncate">
                      {messagePreview({ kind: thread.lastMessageKind, body: thread.lastMessageBody })}
                    </span>
                    <DeliveryBadge status={thread.lastDeliveryStatus} />
                  </div>
                </td>
                <td className="tabular whitespace-nowrap px-3 py-2">{formatMessageTime(thread.lastMessageAt)}</td>
                <td className="px-3 py-2">{stepLabel(thread.openStep) ?? copy.noStep}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination - previous / next pages of 25. */}
      {(page > 1 || hasNextPage) && (
        <nav aria-label={copy.page} className="flex items-center gap-3 text-sm">
          {page > 1 && (
            <Link href={`${base}?page=${page - 1}`} className="font-semibold text-brand-700 hover:underline">
              {copy.previous}
            </Link>
          )}
          <span className="text-muted">
            {copy.page} {page}
          </span>
          {hasNextPage && (
            <Link href={`${base}?page=${page + 1}`} className="font-semibold text-brand-700 hover:underline">
              {copy.next}
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
