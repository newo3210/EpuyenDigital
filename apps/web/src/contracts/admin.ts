import { z } from 'zod';
import { hasRawNameLength, hasVisibleLetter, hasVisibleNameLength, ROLES, USERNAME_PATTERN } from '@epuyen/shared';
import { esAR } from '@/i18n/es-AR';

const messages = esAR.admin.errors;

// Area bounds - mirror the areas check constraints (name 2–60 trimmed, slug, description ≤ 500, color).
export const AREA_NAME_MIN = 2;
export const AREA_NAME_MAX = 60;
export const AREA_SLUG_PATTERN = /^[a-z0-9-]{2,40}$/;
export const AREA_DESCRIPTION_MAX = 500;
export const AREA_COLOR_PATTERN = /^#[0-9a-f]{6}$/;
export const OPERATOR_PASSWORD_MIN = 10;

// Form value helpers - empty strings become null/undefined; checkbox and select values become booleans.
const emptyToNull = (value: unknown) => (typeof value === 'string' && value.trim() === '' ? null : value);
const emptyToUndefined = (value: unknown) => (typeof value === 'string' && value.trim() === '' ? undefined : value);
const formBoolean = z.preprocess(
  (value) => (value === 'on' || value === 'true' ? true : value === 'false' || value === 'off' ? false : value),
  z.boolean(),
);

// Area fields - shared by create and rename.
const areaNameSchema = z
  .string({ required_error: messages.areaName, invalid_type_error: messages.areaName })
  .trim()
  .min(AREA_NAME_MIN, messages.areaName)
  .max(AREA_NAME_MAX, messages.areaName);

const areaSlugSchema = z
  .string({ required_error: messages.areaSlug, invalid_type_error: messages.areaSlug })
  .trim()
  .toLowerCase()
  .regex(AREA_SLUG_PATTERN, messages.areaSlug);

// Create area - new area of the admin's organization.
export const createAreaInputSchema = z.object({
  name: areaNameSchema,
  slug: areaSlugSchema,
  description: z.preprocess(
    emptyToNull,
    z.string().trim().max(AREA_DESCRIPTION_MAX, messages.areaDescription).nullable().default(null),
  ),
  color: z.preprocess(
    emptyToNull,
    z.string().trim().toLowerCase().regex(AREA_COLOR_PATTERN, messages.areaColor).nullable().default(null),
  ),
});

export type CreateAreaInput = z.infer<typeof createAreaInputSchema>;

// Update area - rename and/or activate/deactivate.
export const updateAreaInputSchema = z.object({
  areaId: z.string().uuid(),
  name: z.preprocess(emptyToUndefined, areaNameSchema.optional()),
  isActive: z.preprocess(emptyToUndefined, formBoolean.optional()),
});

export type UpdateAreaInput = z.infer<typeof updateAreaInputSchema>;

// Area member - add/remove one operator; lead flag from a checkbox.
export const areaMemberInputSchema = z.object({
  areaId: z.string().uuid(),
  userId: z.string().uuid(),
  isLead: z.preprocess((value) => value ?? false, formBoolean).default(false),
});

export type AreaMemberInput = z.infer<typeof areaMemberInputSchema>;

// Create operator - username (D16), display name, role, initial password and optional first area.
export const createOperatorInputSchema = z.object({
  username: z
    .string({ required_error: messages.username, invalid_type_error: messages.username })
    .trim()
    .toLowerCase()
    .regex(USERNAME_PATTERN, messages.username),
  fullName: z
    .string({ required_error: messages.fullName, invalid_type_error: messages.fullName })
    .trim()
    .min(1, messages.fullName)
    .refine(hasVisibleLetter, messages.fullName)
    .refine(hasVisibleNameLength, messages.fullName)
    .refine(hasRawNameLength, messages.fullName),
  role: z.enum(ROLES, { errorMap: () => ({ message: messages.role }) }),
  password: z
    .string({ required_error: messages.passwordLength, invalid_type_error: messages.passwordLength })
    .min(OPERATOR_PASSWORD_MIN, messages.passwordLength),
  areaId: z.preprocess(emptyToUndefined, z.string().uuid(messages.areaUnknown).optional()),
});

export type CreateOperatorInput = z.infer<typeof createOperatorInputSchema>;
