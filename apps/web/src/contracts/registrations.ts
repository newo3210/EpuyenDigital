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
export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).max(1000).catch(1),
});
