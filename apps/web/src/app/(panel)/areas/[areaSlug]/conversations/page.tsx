import type { Metadata } from 'next';
import { paginationSchema } from '@/contracts/registrations';
import { requireArea } from '@/features/areas/server';
import { esAR } from '@/i18n/es-AR';
import { listAreaThreads } from '@/infrastructure/repositories/conversations';
import { createServerSupabase } from '@/infrastructure/supabase/server';
import { AutoRefresh } from '@/presentation/conversations/auto-refresh';
import { ThreadList } from '@/presentation/conversations/thread-list';

const copy = esAR.conversations;

export const metadata: Metadata = { title: copy.title };

// Page props - Next 15 async params (area slug) and search params (?page=).
type ConversationsPageProps = {
  params: Promise<{ areaSlug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

// Conversations page - RLS-scoped thread list of the area, 25 per page, refreshed every 15 s.
export default async function ConversationsPage({ params, searchParams }: ConversationsPageProps) {
  const area = await requireArea((await params).areaSlug);
  const { page } = paginationSchema.parse(await searchParams);
  const supabase = await createServerSupabase();
  const { threads, hasNextPage } = await listAreaThreads(supabase, area.id, page);

  return (
    <div className="flex flex-col gap-4">
      <header>
        <h1 className="text-xl font-semibold">{copy.title}</h1>
        <p className="text-sm text-muted">{copy.subtitle}</p>
      </header>
      <ThreadList areaSlug={area.slug} threads={threads} page={page} hasNextPage={hasNextPage} />
      <AutoRefresh />
    </div>
  );
}
