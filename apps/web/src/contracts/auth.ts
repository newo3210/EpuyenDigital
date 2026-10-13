import { z } from 'zod';
import { USERNAME_PATTERN } from '@epuyen/shared';
import { esAR } from '@/i18n/es-AR';

const messages = esAR.auth.errors;

// Email check - used only when the identifier contains `@` (local development and legacy accounts).
const emailSchema = z.string().email();

// Login identifier - trimmed and lower-cased; a username unless it contains `@`, then an email (D16).
const identifierSchema = z
  .string({ required_error: messages.usernameRequired, invalid_type_error: messages.usernameRequired })
  .trim()
  .toLowerCase()
  .min(1, messages.usernameRequired)
  .superRefine((value, ctx) => {
    if (value.length === 0) return;
    if (value.includes('@')) {
      if (!emailSchema.safeParse(value).success) ctx.addIssue({ code: 'custom', message: messages.invalidEmail });
      return;
    }
    if (!USERNAME_PATTERN.test(value)) ctx.addIssue({ code: 'custom', message: messages.invalidUsername });
  });

// Login form fields - identifier plus non-empty password (shared by form and server action).
export const loginSchema = z.object({
  identifier: identifierSchema,
  password: z
    .string({ required_error: messages.passwordRequired, invalid_type_error: messages.passwordRequired })
    .min(1, messages.passwordRequired),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type LoginField = keyof LoginInput;
