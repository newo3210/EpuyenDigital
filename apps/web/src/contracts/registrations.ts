import { z } from 'zod';

// Area slug - URL segment of /areas/[areaSlug]; same rule as the areas.slug check.
export const areaSlugSchema = z.string().regex(/^[a-z0-9-]{2,40}$/);

// Thread key - decoded (line, phone) of one conversation; phone is the normalized digits.
export const threadKeySchema = z.object({
  lineId: z.string().uuid(),
  phone: z.string().regex(/^\d{6,20}$/),
});

export type ThreadRef = z.infer<typeof threadKeySchema>;

// Pagination - 1-based ?page= search param; anything invalid falls back to the first page.
const pageSchema = z.coerce.number().int().min(1).max(1000).catch(1);

export const paginationSchema = z.object({
  page: pageSchema,
});

// Search param helpers - first value of repeated params; query keeps letters, digits, spaces, . - ' only.
const firstValue = (value: unknown) => (Array.isArray(value) ? value[0] : value);
const SEARCH_MAX = 80;
const sanitizeQuery = (value: unknown) =>
  typeof value === 'string'
    ? value
        .replace(/[^\p{L}\p{N}\s.'-]/gu, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, SEARCH_MAX)
    : '';

// Registration search - query, page, tab (animals / citizens) and the owner card opened from the citizens tab.
export const registrationSearchSchema = z.object({
  q: z.preprocess((value) => sanitizeQuery(firstValue(value)), z.string()),
  page: z.preprocess(firstValue, pageSchema),
  tab: z.preprocess(firstValue, z.enum(['animals', 'citizens', 'map']).catch('animals')),
  citizen: z.preprocess(firstValue, z.string().uuid().optional().catch(undefined)),
});

export type RegistrationSearch = z.infer<typeof registrationSearchSchema>;

// Search kinds - exact municipal id, exact normalized document, or name text (animal or owner).
export type RegistrationSearchKind =
  | { kind: 'municipalId'; value: string }
  | { kind: 'document'; value: string }
  | { kind: 'text'; value: string };
