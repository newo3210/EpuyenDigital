# Step 8 — Username login

Date: 2026-10-13.

## 8.1 Spike — synthetic `.invalid` email on local Auth

Stack: local Supabase CLI 2.119.0, GoTrue `v2.197.0` (`public.ecr.aws/supabase/gotrue:v2.197.0`). Keys taken from `npx supabase status -o env` into process-scoped variables (never printed); no cloud variable read.

Probe (inline Node script, `@supabase/supabase-js` from the repo):
1. `auth.admin.createUser({ email, password: <random>, email_confirm: true })` with the service-role key;
2. `auth.signInWithPassword({ email, password })` with the anon key;
3. `auth.admin.deleteUser(id)`.

```json
{
  "probe@users.epuyen.invalid": { "create": "ok", "signIn": "ok", "deleted": "ok" },
  "probe@users.epuyen.test":    { "create": "ok", "signIn": "ok", "deleted": "ok" }
}
```

Cleanup check: `select count(*) from auth.users where email like 'probe@%'` → `0`.

**Outcome:** `.invalid` accepted by create and password sign-in → keep `SYNTHETIC_EMAIL_TLD = 'invalid'` (D16). Production GoTrue may run a different version; group 15 bootstrap creates the first admin with the same call, so a rejection there would surface immediately (fallback `.test` also verified here).

## 8.2 Suffix fallback

N/A — `.invalid` accepted (8.1); `packages/shared/src/auth/username.ts` unchanged.

## 8.3 Username login — TDD

Failing first (`contracts/auth.test.ts` new, `features/auth/username-email.test.ts` new, `features/auth/sign-in.test.ts` + `presentation/auth/login-form.test.tsx` + `infrastructure/env.test.ts` rewritten — no test deleted):

```
 ❯ src/infrastructure/env.test.ts (13 tests | 4 failed)
 ❯ src/features/auth/username-email.test.ts (3 tests | 2 failed)
 ❯ src/contracts/auth.test.ts (7 tests | 4 failed)
 ❯ src/features/auth/sign-in.test.ts (8 tests | 8 failed)
 ❯ src/presentation/auth/login-form.test.tsx (12 tests | 6 failed)
 Tests  24 failed | 57 passed (81)
```

Implementation:
- `contracts/auth.ts`: `loginSchema { identifier, password }`; identifier trimmed + lower-cased; with `@` → email check (`invalidEmail`), otherwise `USERNAME_PATTERN` from `@epuyen/shared` (`invalidUsername`); empty → `usernameRequired`.
- `features/auth/username-email.ts`: `resolveAuthEmail(identifier, orgSlug)` → email as-is or `usernameToAuthEmail`.
- `features/auth/sign-in.ts`: deps `{ signInWithPassword, orgSlug }`; no DB lookup before sign-in; failure → "Usuario o contraseña incorrectos.".
- `features/auth/actions.ts`: reads `identifier` from the POST body, `orgSlug` from `readAuthOrgSlug()`.
- `infrastructure/env.ts`: `AUTH_ORG_SLUG` (default `epuyen`, `ORG_SLUG_PATTERN`) in `serverEnvSchema`; `readAuthOrgSlug()` parses only the slug so the login path never requires the service role key.
- `presentation/auth/login-form.tsx`: single "Usuario" text field (`autocomplete=username`, `autocapitalize=none`, no spellcheck), password field; no reset link.
- i18n: `identifierLabel`, `usernameRequired`, `invalidUsername`, subtitle and `invalidCredentials` reworded; `emailLabel` removed.
- `.env.example`: `AUTH_ORG_SLUG=epuyen`; obsolete "Inspectoría worker (temporary)" block replaced by a pointer to `worker/.env.example` (7.2).

```
 Test Files  71 passed (71)   Tests  729 passed (729)
 typecheck 0; lint 0
```
