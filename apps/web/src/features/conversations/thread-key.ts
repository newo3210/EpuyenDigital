import { threadKeySchema, type ThreadRef } from '@/contracts/registrations';

export type { ThreadRef };

// encodeThreadKey - opaque URL segment for one (line, phone) conversation (D11).
export function encodeThreadKey(ref: ThreadRef): string {
  return Buffer.from(`${ref.lineId}:${ref.phone}`, 'utf8').toString('base64url');
}

// decodeThreadKey - URL segment back to (line, phone); null for anything malformed.
export function decodeThreadKey(key: string): ThreadRef | null {
  if (!/^[A-Za-z0-9_-]+$/.test(key)) return null;
  const parts = Buffer.from(key, 'base64url').toString('utf8').split(':');
  if (parts.length !== 2) return null;
  const parsed = threadKeySchema.safeParse({ lineId: parts[0], phone: parts[1] });
  return parsed.success ? parsed.data : null;
}
