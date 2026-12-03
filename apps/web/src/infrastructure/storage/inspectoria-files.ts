import type { DbClient } from '@/infrastructure/repositories/errors';

// Bucket and lifetime - private inspectoria-files bucket, URLs valid for 5 minutes.
const BUCKET = 'inspectoria-files';
export const INSPECTORIA_FILE_URL_TTL_SECONDS = 300;

// signInspectoriaFilePaths - signed URLs with the caller's client (storage RLS: org + area folder).
export async function signInspectoriaFilePaths(client: DbClient, paths: readonly string[]): Promise<Record<string, string>> {
  const unique = [...new Set(paths)];
  if (unique.length === 0) return {};

  const { data, error } = await client.storage.from(BUCKET).createSignedUrls(unique, INSPECTORIA_FILE_URL_TTL_SECONDS);
  if (error || !data) return {};

  const urls: Record<string, string> = {};
  for (const entry of data) {
    if (entry.path && entry.signedUrl && !entry.error) urls[entry.path] = entry.signedUrl;
  }
  return urls;
}

// uploadInspectoriaFile - area-member insert under {org}/{area}/{animal}/{kind}/.
export async function uploadInspectoriaFile(
  client: DbClient,
  path: string,
  bytes: Uint8Array,
  contentType: string,
): Promise<void> {
  const { error } = await client.storage.from(BUCKET).upload(path, bytes, { contentType, upsert: false });
  if (error) throw error;
}

// removeInspectoriaFile - best-effort compensation when the SQL insert fails after upload.
export async function removeInspectoriaFile(client: DbClient, path: string): Promise<void> {
  await client.storage.from(BUCKET).remove([path]);
}
