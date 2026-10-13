import type { DbClient } from '@/infrastructure/repositories/errors';

// Bucket and lifetime - private animal-media bucket, URLs valid for 5 minutes (D11).
const BUCKET = 'animal-media';
export const ANIMAL_MEDIA_URL_TTL_SECONDS = 300;

// signAnimalMediaPaths - signed URLs with the caller's client (storage RLS: org + area folder); refused paths are omitted.
export async function signAnimalMediaPaths(client: DbClient, paths: readonly string[]): Promise<Record<string, string>> {
  const unique = [...new Set(paths)];
  if (unique.length === 0) return {};

  const { data, error } = await client.storage.from(BUCKET).createSignedUrls(unique, ANIMAL_MEDIA_URL_TTL_SECONDS);
  if (error || !data) return {};

  const urls: Record<string, string> = {};
  for (const entry of data) {
    if (entry.path && entry.signedUrl && !entry.error) urls[entry.path] = entry.signedUrl;
  }
  return urls;
}
