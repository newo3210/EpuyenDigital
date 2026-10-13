import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireArea } from '@/features/areas/server';
import { decodeThreadKey } from '@/features/conversations/thread-key';
import { threadDisplayName } from '@/features/conversations/view-model';
import { esAR } from '@/i18n/es-AR';
import { listThreadMessages } from '@/infrastructure/repositories/conversations';
import { signAnimalMediaPaths } from '@/infrastructure/storage/animal-media';
import { createServerSupabase } from '@/infrastructure/supabase/server';
import { AutoRefresh } from '@/presentation/conversations/auto-refresh';
import { MessageThread } from '@/presentation/conversations/message-thread';

const copy = esAR.conversations;

export const metadata: Metadata = { title: copy.title };

// Page props - Next 15 async params (area slug + opaque thread key).
type ThreadPageProps = {
  params: Promise<{ areaSlug: string; threadKey: string }>;
};

// Thread page - every message of one (line, phone) in the area; malformed or foreign keys show no rows.
export default async function ThreadPage({ params }: ThreadPageProps) {
  const { areaSlug, threadKey } = await params;
  const area = await requireArea(areaSlug);
  const ref = decodeThreadKey(threadKey);
  if (!ref) notFound();

  const supabase = await createServerSupabase();
  const { messages, truncated } = await listThreadMessages(supabase, { areaId: area.id, ...ref });
  if (messages.length === 0) notFound();

  const photoUrls = await signAnimalMediaPaths(
    supabase,
    messages.flatMap((message) => (message.kind === 'image' && message.storagePath ? [message.storagePath] : [])),
  );

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-col gap-1">
        <Link href={`/areas/${area.slug}/conversations`} className="text-sm font-semibold text-brand-700 hover:underline">
          ← {copy.back}
        </Link>
        <h1 className="text-xl font-semibold">{threadDisplayName({ citizenName: null, pushName: null, phone: ref.phone })}</h1>
      </header>
      {truncated && <p className="text-sm text-muted">{copy.truncatedNotice}</p>}
      <MessageThread messages={messages} photoUrls={photoUrls} />
      <AutoRefresh />
    </div>
  );
}
