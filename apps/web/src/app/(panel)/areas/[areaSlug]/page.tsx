import { redirect } from 'next/navigation';
import { requireArea } from '@/features/areas/server';

// Area index props - Next 15 async params.
type AreaIndexPageProps = {
  params: Promise<{ areaSlug: string }>;
};

// Area index - Conversaciones is the first area section.
export default async function AreaIndexPage({ params }: AreaIndexPageProps) {
  const area = await requireArea((await params).areaSlug);
  redirect(`/areas/${area.slug}/conversations`);
}
