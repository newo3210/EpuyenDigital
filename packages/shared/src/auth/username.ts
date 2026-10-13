import { z } from 'zod';

// Username rules - must stay identical to the profiles_username_format SQL check.
export const USERNAME_PATTERN = /^[a-z0-9][a-z0-9._-]{2,29}$/;
export const ORG_SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;
export const SYNTHETIC_EMAIL_TLD = 'invalid';

// Username schema - trims, lowercases, then validates the canonical handle.
export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(USERNAME_PATTERN, 'Usuario inválido.');

export type Username = z.infer<typeof usernameSchema>;

// Normalize - canonical username or null when the input cannot be one.
export function normalizeUsername(input: string): Username | null {
  const parsed = usernameSchema.safeParse(input);
  return parsed.success ? parsed.data : null;
}

// Synthetic auth email - non-deliverable `<username>@users.<org-slug>.invalid` (RFC 6761 reserved TLD).
export function usernameToAuthEmail(username: string, orgSlug: string): string {
  const canonical = usernameSchema.parse(username);
  if (!ORG_SLUG_PATTERN.test(orgSlug)) {
    throw new Error('INVALID_ORG_SLUG');
  }
  return `${canonical}@users.${orgSlug}.${SYNTHETIC_EMAIL_TLD}`;
}
