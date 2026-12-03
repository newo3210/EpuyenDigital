import { z } from 'zod';
import { areaSlugSchema } from './registrations';

// Error codes - P0001 codes raised by enforcement SQL functions.
export const ENFORCEMENT_ERROR_CODES = [
  'FORBIDDEN',
  'ANIMAL_NOT_FOUND',
  'ANIMAL_DECEASED',
  'CALL_NOT_FOUND',
  'ALREADY_VOIDED',
  'INVALID_REASON',
  'INVALID_FILE',
  'INVALID_DATE',
  'ALREADY_DECEASED',
  'NOT_ACTIVE',
  'STALE_STATUS',
] as const;

export type EnforcementErrorCode = (typeof ENFORCEMENT_ERROR_CODES)[number];

export function isEnforcementErrorCode(value: string): value is EnforcementErrorCode {
  return (ENFORCEMENT_ERROR_CODES as readonly string[]).includes(value);
}

// Attention call - animal in the area being revalidated.
export const attentionCallInputSchema = z.object({
  animalId: z.string().uuid(),
  areaSlug: areaSlugSchema,
});

export const voidAttentionCallInputSchema = z.object({
  callId: z.string().uuid(),
  areaSlug: areaSlugSchema,
  reason: z.string().trim().min(2).max(200),
});

export const infractionUploadMetaSchema = z.object({
  animalId: z.string().uuid(),
  areaSlug: areaSlugSchema,
});

export const rabiesUploadMetaSchema = z.object({
  animalId: z.string().uuid(),
  areaSlug: areaSlugSchema,
  vaccinatedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export const markDeceasedInputSchema = z.object({
  animalId: z.string().uuid(),
  areaSlug: areaSlugSchema,
  deceasedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  expectedStatus: z.literal('active'),
});
