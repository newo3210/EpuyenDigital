import { loginSchema, type LoginField } from '@/contracts/auth';
import { esAR } from '@/i18n/es-AR';
import { resolveAuthEmail } from './username-email';

// Sign-in deps - password sign-in port (true only when a session was created) and the org slug for usernames.
export type SignInDeps = {
  signInWithPassword: (credentials: { email: string; password: string }) => Promise<boolean>;
  orgSlug: string;
};

// Sign-in outcome - ok, field-level validation errors, or a generic non-enumerating failure.
export type SignInResult =
  | { status: 'ok' }
  | { status: 'invalid'; fieldErrors: Partial<Record<LoginField, string>> }
  | { status: 'failed'; message: string };

// Sign-in use case - validates raw form input, maps the username without any DB lookup, then calls the port.
export async function signIn(input: unknown, deps: SignInDeps): Promise<SignInResult> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) {
    const { fieldErrors } = parsed.error.flatten();
    return {
      status: 'invalid',
      fieldErrors: {
        ...(fieldErrors.identifier?.[0] && { identifier: fieldErrors.identifier[0] }),
        ...(fieldErrors.password?.[0] && { password: fieldErrors.password[0] }),
      },
    };
  }

  const ok = await deps.signInWithPassword({
    email: resolveAuthEmail(parsed.data.identifier, deps.orgSlug),
    password: parsed.data.password,
  });
  return ok ? { status: 'ok' } : { status: 'failed', message: esAR.auth.errors.invalidCredentials };
}
