# Architecture SDD

> **Language:** English (technical contract).
> **Location:** repository root `ARCHITECTURE_SDD.md`.
> Updated on every OpenSpec change that alters flow, schemas, routes, or models.

**Last updated:** 2026-10-22
**Related OpenSpec change:** `openspec/changes/inspectoria-pet-enforcement/` (stacked on `inspectoria-production-panel`; foundation snapshot below remains valid)

---

## 1. System overview

"Mesa de Entrada Digital" is a web messaging panel for the Municipality of Epuyén. Citizens write through WhatsApp (Evolution API). An LLM chatbot answers from official documents (RAG) and hands off to humans when unsure. Operators work a triage queue, create tasks and notes delegable to municipal areas or external WhatsApp contacts, and every state change is recorded append-only.

**Implemented (foundation-workspace-auth):** npm-workspaces monorepo, local Supabase on Podman, organization-level multi-tenancy enforced by RLS, operator login/session/logout with route and role guards, inactive/orphan account lockout, own-profile editing (name, avatar), redacted error tracking with trace ids and a support screen, and the panel shell (sidebar, top bar, empty Inbox/Citizens/Tasks pages).

**Implemented (inspectoria-pet-enforcement):** on the Inspectoría animal detail, area members record attention calls, file-backed infractions and rabies cards, and irreversible death. Event tables are append-only; counters and `last_rabies_on` persist on `animals` in the same SQL transaction. Deceased animals reject further attention/infraction/rabies (`ANIMAL_DECEASED`). Registrations list shows those counters; tab `map` plots every resolvable GPS point (animal coords else owner).

**Planned:** areas and operator administration (next Phase 1 change `areas-operators-admin`), WhatsApp ingestion and worker (Phase 2), queue/tasks/notes (Phases 3–5), bot/RAG (Phase 6), hardening and deploy (Phase 7). Product design: `docs/architecture.md`, `docs/data-model.md`, `docs/flows.md` (Spanish). Roadmap: `.planning/ROADMAP.md`.

## 2. Layer mapping (this project)

| Conceptual layer | Paths in this repo | Notes |
|---|---|---|
| Presentation / HTTP thin | `apps/web/src/app/**` (pages, layouts, error boundaries, route handlers), `apps/web/src/presentation/**` (components), `apps/web/src/middleware.ts` | Parse input (Zod), call a feature, render. Server actions in `features/*/actions.ts` are thin adapters too. |
| Application / services | `apps/web/src/features/{auth,profile,errors,enforcement,registrations}/**`, `packages/shared/src/{redact,trace,initials,media}.ts` | Use cases with injected ports (functions), so they are unit-tested without Next or Supabase. `features/*/server.ts` and `actions.ts` wire real adapters. |
| Infrastructure / repositories | `apps/web/src/infrastructure/{supabase,repositories,storage,auth,http}/**`, `apps/web/src/infrastructure/env.ts`, `supabase/migrations/**`, `supabase/seed/seed.ts` | Only layer that touches Supabase clients, Storage, `fetch`. Repositories throw `RepositoryError(code)`. |
| Contracts / schemas | `apps/web/src/contracts/{auth,profile,errors,enforcement,registrations}.ts`, `packages/shared/src/contracts/{roles,profile,error-log,database.types}.ts` | Zod at every boundary (forms, route handler body, query string, DB row mapping). |

Deliberate deviations:
- Authorization invariants live in Postgres (RLS helpers + guard triggers); the app checks roles for UX/403 but the database is the final authority.
- `packages/shared` has no runtime dependency on Next.js or Supabase.

## 3. Data & control flow

### 3.1 Request pipeline (every request)

```text
Browser → middleware.ts
  → resolveTraceId(x-trace-id)          reuse a safe incoming id or generate a UUID
  → set request headers x-trace-id, x-pathname
  → updateSession() (@supabase/ssr)     refresh auth cookies, getUser() → userId
  → resolveRouteAccess(path, userId)    anonymous on a panel path → 307 /login?next=<path>
  → response carries x-trace-id
```

Public prefixes: `/login`, `/api`. Static assets are excluded by the matcher.

### 3.2 Login / panel access

```text
/login form (react-hook-form + loginSchema) → signInAction (server action)
  → features/auth/sign-in: loginSchema.safeParse → passwordSignIn (Supabase Auth)
     invalid input → field errors; auth error → generic "Email o contraseña incorrectos."
  → redirect(safeNext(next))            only same-origin relative paths, never /login

(panel)/layout.tsx → getCurrentOperator() (React cache, per request)
  → requireOperator: session user? → findProfileById (admin client, sees inactive rows)
     no session  → redirect /login?next=<x-pathname>
     no profile  → signOut + /login?reason=no_profile
     inactive    → signOut + /login?reason=inactive
  → AppShell (sidebar filtered by role, top bar with name/avatar/user menu)

Role-restricted page → requirePageRole(['admin','support']) → requireRole → forbidden() → app/forbidden.tsx (HTTP 403)
Logout (user menu) → signOutAction → signOut({ scope: 'local' }) → redirect /login
```

### 3.3 Profile editing

```text
ProfileNameForm → updateNameAction → features/profile/update-name (profileNameSchema)
  → updateProfileName (user-scoped client; RLS: own active row) → revalidatePath('/', 'layout')

AvatarUploader (client pre-check type/size) → uploadAvatarAction (body limit 3 MB)
  → size ≤ 2 MB → features/profile/upload-avatar: sniffImage(magic bytes JPEG/PNG/WebP)
  → uploadAvatarObject  avatars/{org_id}/{user_id}/{uuid}.{ext}   (storage policy: own folder)
  → updateProfileAvatarPath  (failure → remove the new object)
  → removeAvatarObject(previous)  best effort → revalidatePath('/', 'layout')
```

### 3.4 Error tracking

```text
Server error (render / action / route) → instrumentation.ts onRequestError (Node runtime)
  → toRequestErrorLog: skip Next control flow (redirect / notFound / forbidden)
     source 'api' for route handlers, 'web' otherwise; traceId from x-trace-id; details.digestRef
  → attachRequestOperator(cookie header): session → active profile → org_id / user_id (never throws; null if anonymous)
  → logServerError → logError (cap raw message, redact message + details) → insertErrorLog (service role)

UI crash → (panel)/error.tsx or global-error.tsx → ErrorFallback
  → generateTraceId(); shows "Ocurrió un error. Código: XXXXXXXX"
  → POST /api/errors/report  header x-trace-id = body.traceId (+ optional note, digest)
  → reportError: active profile? (401) → advisory pre-check: ≥ 10 origin='client' rows in the last 60 s? (429, body unread)
     → readBoundedJson (> 16 KB: 413, stream cancelled) → errorReportSchema (400) → trace match (400)
  → buildErrorLogRow (cap raw message, redact message + details {url, stack, note, digestRef})
  → storeClientReport → rpc insert_client_error_report (service role):
     advisory xact lock per user → count + insert origin 'client' in one transaction
     → id: 201 { code } | null: 429 { rate_limited } | throws: 500 { not_stored }

Support (admin | support) → /support/errors?status&source&level&from&to&id
  → errorFiltersSchema (invalid values and impossible calendar dates dropped) → toLogFilters (Argentina day bounds, UTC-3)
  → listErrorLogs / findErrorLogById (user-scoped client, RLS)
  → ErrorStatusActions → changeErrorStatusAction → errorStatusChangeSchema → changeErrorLogStatus
     DB trigger allows only status; stamps resolved_by/resolved_at on 'resolved', clears otherwise

Retention: purge_error_logs() deletes rows older than 30 days; pg_cron daily 06:00 UTC where available.
```

Redaction (`packages/shared/src/redact.ts`, design D11): input capped at 16 384 chars (`[truncated]`) and every regex quantifier bounded, so worst-case time is linear (200 KB adversarial input < 200 ms). Order: secrets first (JWT, `sb_secret_…`, bearer (value stops at quotes, D17), JSON pairs and escaped JSON, single-quoted keys, then authorization/cookie lines, `key=value` / `key: value` including single- or double-quoted values with escapes, for keys that contain a key word or end in `key`, see below), then email, CUIT, DNI (2-3-3 grouping with one consistent separator or none, with digit-only boundaries: also masked when glued to letters, `_`, `.` or digit-dot sequences; dotted IPs and decimals that contain a DNI-shaped run are partially masked by design, D13), AR phones (structured match: optional `+54`/`9`, area code with optional parentheses or leading `0`, optional `15`, last group 3–4 digits, masked when ≥ 10 digits; a manual `exec` loop resumes one character after a short candidate, so the listed "number before a phone" contexts are covered, D14). A blank-separated DNI-shaped run followed by a 4-digit group after `-`/`.` (or as the last group after a blank) is left to the phone pass, so 3-digit-area phones such as `+54 9 294 445-1234` are masked whole (D15); the same holds for `9`/`54` runs joined by `-` or `.` (`+54-9-294-445-7788`), and the 4-digit group must end like a phone, otherwise the run stays a DNI (`30 123 456 1830hs`, D16). A string key is secret when it **contains** `token`, `secret`, `passw`, `authorization`, `cookie`, `session` or `credential`, or **ends in** `key` (D16; `password_confirmation`, `passwordHash`, `x-api-key`), optionally with a cookie chunk suffix `.0`–`.99` (`sb-<ref>-auth-token.0`, D17); object keys in `redactDetails` use the substring test `SENSITIVE_KEY_RE`. Authorization/cookie lines accept `:` or `=` and are masked to the end of the line (also in query strings); single-quoted keys printed by `util.inspect` (including Map `=>` entries) are masked; JSON and single-quoted keys also mask an array value up to its first `]`, also across newlines (D17); a bare secret value runs to the next blank or `&,;` (quotes included); up to 4 chained links after the separator are masked with the value: a secret key with blanks around its separator (`missing key: service_key: …` → `missing key=[redacted]`) or any word glued to its separator and the next character (`password: Turkey=2024!`), so `token:\nphone: 2945 451234` still masks the phone (D17). Secrets and emails run on the whole text; CUIT, DNI and phone run only between canonical UUID tokens (`8-4-4-4-12` hex anchored by its hyphens, so UUIDs glued to `_`, letters or digits stay intact). **Redaction contract (D14, user decision Option A):** the spec lists formats and contexts; the executable contract is the corpus test `redactText - redaction contract corpus` (personal-data and secret tokens × separated contexts, numeric neighbours and token pairs; DNIs also × glued contexts), which asserts every token is masked. It is a contract, not a proof over all inputs. Out-of-contract cases named in the spec: R-3 (secret tails over 4 096 chars, `password=""x`), N-5 (a value split by the input cut), N-7 (very long or deep emails), more than 10 blanks around a secret separator, key prefixes over 40 chars, malformed JWTs outside Authorization/Bearer lines, numbers glued by `-` to other digits or ids (including a hyphen- or dot-joined phone after a 1–2 digit number other than `9`/`54`), secret values cut at `&,;` or an unbalanced quote, array elements containing `]`, unquoted values containing blanks (plain PEM bodies, passphrases), cookie objects `{ name, value }` and header-entry arrays, more than 4 chained key links, values starting with a literal `[redacted]`, a spaced DNI before a lone 4-digit number (`30 [phone]`), a blanks-only 3-digit-area phone followed by blanks or a newline and another number. Accepted over-masking: `sessionId=…`, `tokens_used=…`, lost chained key names. Rationale: `error_logs` is internal (`admin`/`support`, 30 days), so secrets are strict and personal data covers the common formats. `logError` slices the raw message to 2× the stored limit before redacting. `redactDetails` walks objects (max depth 5, sensitive keys replaced, circular refs marked) and truncates beyond 8 KB serialized. Next digests are numeric, so they are stored as `digestRef` (letters-only SHA-256 prefix) to survive redaction and still correlate the client report with the server row.

### 3.5 Inspectoría enforcement (animal detail)

```text
Area member on /areas/{slug}/registrations/{animalId}
  → EnforcementPanel (client) → features/enforcement/actions.ts
     Zod (attention / void / infraction / rabies / deceased)
     → use case (injected ports; no Supabase)
        attention / death / void → repository RPC
        infraction / rabies → sniffDocumentMime (JPEG/PNG/WebP/%PDF, ≤ 10 MB)
           → upload inspectoria-files/{org}/{area}/{animal}/{infraction|rabies}/{uuid}.{ext}
           → RPC; on RPC failure remove the object
  → SQL security definer: lock_area_animal (FOR UPDATE + is_area_member)
     deceased → ANIMAL_DECEASED (attention, infraction, rabies)
     event row + animals.attention_call_count / infraction_count / last_rabies_on in one transaction
  → revalidatePath animal detail and registrations list/map

Death: mark_animal_deceased (active only, deceased_on ≤ org today, not > 40 years past). Irreversible here.

Maps: Leaflet + OSM, no geocoding. Detail uses animal lat/lng else owner; none → no map.
Census tab ?tab=map: listAreaMapPoints, caption N on map / M without location; deceased marker labelled.
```

## 4. Routes

### 4.1 Pages

| Path | Access | Notes |
|---|---|---|
| `/login` | public | `?next=` (sanitized), `?reason=inactive|no_profile` notice; form is bound to `signInAction` so pre-hydration submits POST (credentials never in a URL) |
| `/inbox`, `/citizens`, `/tasks` | active operator | Empty states (filled in Phases 2–5) |
| `/settings/profile` | active operator | Name and avatar |
| `/support/errors` | `admin`, `support` | Filters + detail panel (`?id=`); others get 403 |
| `/areas/[areaSlug]/registrations` | area member | Animals list (counters + last rabies), citizens, `?tab=map` census |
| `/areas/[areaSlug]/registrations/[animalId]` | area member | Fields, enforcement panel, infraction/rabies grids, map preview, owner card |

### 4.2 Route handlers

| Method | Path | Auth | Request schema | Response | Feature |
|---|---|---|---|---|---|
| POST | `/api/errors/report` | Supabase session + active profile; at most 10 stored reports / 60 s / user, enforced atomically in the database | header `x-trace-id`; body `errorReportSchema`, ≤ 16 KB (read only after auth and the advisory pre-check) | 201 `{code}` / 400 `{error:'invalid_body'|'trace_mismatch'}` / 401 `{error:'unauthenticated'}` / 413 `{error:'too_large'}` / 429 `{error:'rate_limited'}` / 500 `{error:'not_stored'}` | `features/errors/report-error`, `infrastructure/http/read-bounded-json` |

### 4.3 Server actions

| Action | File | Input schema | Result |
|---|---|---|---|
| `signInAction` | `features/auth/actions.ts` | `loginSchema` (+ `next`) | redirect or `{fieldErrors, message}` |
| `signOutAction` | `features/auth/actions.ts` | — | redirect `/login` |
| `updateNameAction` | `features/profile/actions.ts` | `profileNameSchema` | `{status, message, fieldErrors}` |
| `uploadAvatarAction` | `features/profile/actions.ts` | `FormData.avatar` (≤ 2 MB, magic bytes) | `{status, message}` |
| `changeErrorStatusAction` | `features/errors/actions.ts` | `errorStatusChangeSchema` | `{status, message}`; role guard `admin|support` |
| `recordAttentionCallAction` | `features/enforcement/actions.ts` | `attentionCallInputSchema` | `{status, message}`; SQL `ANIMAL_DECEASED` |
| `voidAttentionCallAction` | `features/enforcement/actions.ts` | `voidAttentionCallInputSchema` | admin-only in SQL |
| `recordInfractionAction` | `features/enforcement/actions.ts` | file + `infractionUploadMetaSchema` | sniff + storage + RPC; compensate object |
| `recordRabiesAction` | `features/enforcement/actions.ts` | file + `rabiesUploadMetaSchema` | sets `last_rabies_on` / `rabies_status` |
| `markDeceasedAction` | `features/enforcement/actions.ts` | `markDeceasedInputSchema` | irreversible `deceased` |

## 5. Data schemas & models

### 5.1 Contracts (Zod)

| Schema | File | Fields |
|---|---|---|
| `loginSchema` | `apps/web/src/contracts/auth.ts` | `email` (trim, lowercase, email), `password` (min 1) |
| `profileNameSchema` | `apps/web/src/contracts/profile.ts` | `fullName` (trim, 2–80) |
| `avatarFileSchema` | `apps/web/src/contracts/profile.ts` | `type` (jpeg/png/webp), `size` (≤ 2 097 152) |
| `errorReportSchema` | `apps/web/src/contracts/errors.ts` | `traceId` (8–64), `message` (≤ 2000), `stack?` (≤ 8000), `url` (≤ 500), `note?` (≤ 500), `digest?` (≤ 200) |
| `errorStatusChangeSchema` | `apps/web/src/contracts/errors.ts` | `id` (uuid), `status` (`open|acknowledged|resolved`) |
| `errorFiltersSchema` | `apps/web/src/contracts/errors.ts` | `status?`, `source?`, `level?`, `from?`/`to?` (`YYYY-MM-DD`, must be a real calendar date in years 2000–2100), `id?` (uuid); invalid values become `undefined` |
| `roleSchema`, `profileSchema`, `errorLogSchema` | `packages/shared/src/contracts/*` | Domain entities used to validate repository rows; `profileSchema.fullName` only requires non-empty so a name the database accepted never fails on read (D14) |
| `Database` types | `packages/shared/src/contracts/database.types.ts` | Generated by `npm run db:types` |
| `attentionCallInputSchema`, `voidAttentionCallInputSchema`, `infractionUploadMetaSchema`, `rabiesUploadMetaSchema`, `markDeceasedInputSchema` | `apps/web/src/contracts/enforcement.ts` | UUID animal/call, area slug, void reason 2–200, `YYYY-MM-DD` dates, `expectedStatus: 'active'` |
| `registrationSearchSchema.tab` | `apps/web/src/contracts/registrations.ts` | `animals` \| `citizens` \| `map` |

### 5.2 Persistence (migrations `20260930000100_foundation.sql`, `20261005000100_foundation_hardening.sql`, `20261005000200_report_rate_limit.sql`, `20261005000300_maintain_and_blank_names.sql`, `20261005000400_visible_profile_names.sql`, `20261005000500_report_function_arguments.sql`, `20261005000600_complete_invisible_name_set.sql`)

| Table | Key columns | Notes |
|---|---|---|
| `organizations` | `id`, `name`, `slug unique` | Seeded `epuyen` |
| `profiles` | `id = auth.users.id`, `org_id`, `full_name (2–80)`, `avatar_path`, `role user_role`, `is_active`, `created_at`, `updated_at` | Index `org_id`; `updated_at` trigger; checks `profiles_full_name_trimmed_length` (2–80 after trimming invisible characters: whitespace, NBSP, zero-width and bidi marks, soft hyphen, Hangul fillers, braille blank, variation selectors and their supplement, Mongolian free variation selectors, Khmer inherent vowels, U+FFF0–U+FFF8, shorthand and musical format controls, tag characters; plus at least one ICU `[[:alnum:]]` character (letter or decimal digit) once those are removed; lengths in code points; mirrored by `fullNameSchema` / `profileNameSchema` with `[\p{L}\p{Nd}]` and the ICU-only blanks U+001C–U+001F, U+0085) and `profiles_avatar_path_own_folder` (`{org_id}/{id}/…`, no `..`) |
| `error_logs` | `org_id?`, `source (web|api|worker|db)`, `level error_level`, `origin (server|client) default 'server'`, `message`, `details jsonb`, `trace_id`, `user_id?`, `status error_status`, `resolved_by?`, `resolved_at?` | Indexes `(org_id, status, created_at desc)`, `trace_id`, partial `error_logs_client_reports_idx (user_id, created_at desc) where origin = 'client'` (report rate limit) |
| `storage.buckets.avatars` | public, 2 MB, JPEG/PNG/WebP | Objects `{org_id}/{user_id}/{uuid}.{ext}` |
| `animals` (enforcement columns) | `status` `active\|inactive\|deceased`, `attention_call_count`, `infraction_count`, `last_rabies_on`, `deceased_on` | Counters updated only inside RPCs; `status = deceased` iff `deceased_on` is set |
| `animal_attention_calls` | event + optional void columns | Append-only; admin void via `void_animal_attention_call` |
| `animal_infractions` / `animal_rabies_records` | `storage_path`, `mime_type`, `vaccinated_on` (rabies) | Insert via RPC only; citizen_id is the owner at insert |
| `storage.buckets.inspectoria-files` | private, 10 MB, JPEG/PNG/WebP/PDF | `{org}/{area}/{animal}/{infraction\|rabies}/…`; select+insert for area members; no client update/delete |

RLS helpers (`security definer`, `stable`, `search_path = ''`, return null without an **active** profile, so every policy matches nothing for inactive/orphan users): `current_org_id()`, `current_user_role()`.

Client report limit: `insert_client_error_report(p_org_id, p_user_id, p_trace_id, p_message, p_details, p_limit, p_window_seconds) returns uuid` (`security invoker`, `search_path = ''`, execute granted to `service_role` only). It raises `22023 invalid_argument` on a null user or a null/non-positive limit or window, then takes `pg_advisory_xact_lock` on the user, counts `origin = 'client'` rows inside the window, and returns null when the limit is reached; otherwise it inserts and returns the id. Concurrent requests for the same user are serialized, so at most `p_limit` rows land per window (probe: 50 parallel requests → 10 stored).

Rule for future functions: the `profiles` and `error_logs` guard triggers trust `current_user`, so a `security definer` function that writes those tables runs as the owner and skips them. Any such function must re-check roles and columns itself (re-review N-13).

| Object | Select | Update | Insert / delete |
|---|---|---|---|
| `organizations` | own org | — | service role |
| `profiles` | own org | self (own row) or admin (own org); trigger `profiles_guard_privileged_columns` rejects any API change to `id`/`created_at` and non-admin changes to `role`, `org_id`, `is_active` (`P0001 forbidden_column`) | service role |
| `error_logs` | `admin`/`support` of the org; null-org rows `support` only | same set; trigger `error_logs_guard_update` allows only `status` (never `origin`) and stamps resolution | service role; `purge_error_logs()` service role only |
| `storage.objects` (`avatars`) | authenticated, own org folder only | own folder | own folder |

Grants: `authenticated` holds only `SELECT`/`UPDATE` on the three business tables (no `INSERT`, `DELETE`, `TRUNCATE`, `TRIGGER`, `REFERENCES`, nor the PG 17 `MAINTAIN` privilege, which covers VACUUM, ANALYZE, REINDEX, CLUSTER and REFRESH MATERIALIZED VIEW; `LOCK TABLE` stays possible through `UPDATE` but is not reachable through PostgREST); trigger functions are not executable by `public`/`anon`/`authenticated`.

Auth server (`supabase/config.toml`): `[auth] enable_signup = false` (operators are provisioned by the seed or the service role), `minimum_password_length = 10`. `[auth.email] enable_signup` stays `true` because it enables the email provider itself; turning it off breaks password sign-in. The cloud project must mirror this (see README).

## 6. AI / LLM boundaries

None in this change. Planned (Phase 6): provider behind `contracts/llm.ts` (`chat`, `embed`, `transcribe`, `vision`), prompts in `worker/src/features/bot/**`, strict Zod output (`botDecisionSchema`, …), invalid output → retry once → handoff with reason `error`.

## 7. Error handling

| Layer | Behavior |
|---|---|
| Repositories | Throw `RepositoryError(code)`: `profiles.read_failed|invalid_row|write_failed|not_updated`, `error_logs.read_failed|write_failed|not_found|invalid_row`, `storage.write_failed|remove_failed` |
| Features | Return discriminated results (`ok` / `invalid` / `failed`); never leak Supabase messages. `logError` never throws (console fallback) |
| Presentation | es-AR messages from `apps/web/src/i18n/es-AR.ts`; `role="alert"` for errors, `role="status"` for confirmations |
| Unhandled | `onRequestError` stores the server row; `error.tsx` / `global-error.tsx` report and show the incident code |
| Env | `readPublicEnv` / `readServerEnv` throw `MissingEnvError` naming missing variables (values never printed) |

## 8. Local environment

- Supabase CLI on **Podman** (Windows, WSL2 machine); `scripts/supabase.mjs` sets `DOCKER_HOST=npipe:////./pipe/podman-machine-default`. Spike evidence: `openspec/changes/archive/2026-10-05-foundation-workspace-auth/reports/2026-09-30-spike-supabase-podman.md`.
- Fallback: dedicated Supabase cloud project for development (`npm run db:push`).
- Env vars: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, optional `SUPABASE_PROJECT_REF`, `SUPABASE_CLOUD_*`.
- Next config: `experimental.authInterrupts` (for `forbidden()`), `experimental.serverActions.bodySizeLimit = '11mb'` (10 MB inspectoria documents plus multipart overhead; avatars remain sniffed at 2 MB).

## 9. Non-goals / out of scope

This snapshot: areas, area membership and area-level RLS, operator CRUD/role editing/deactivation UI, worker/jobs, WhatsApp, password reset, SSO/MFA, deploy/CI. Product-wide: fine-tuning, digital case files/e-signature, native mobile app, WhatsApp groups, Meta Cloud API (v2).

## 10. Change log (architecture)

| Date | Change | OpenSpec change |
|---|---|---|
| 2026-09-30 | Design baseline at SDD bootstrap | — |
| 2026-10-01 | Monorepo, local Supabase on Podman, org RLS, auth/session/guards, profile editing, error tracking + support screen, panel shell | `foundation-workspace-auth` |
| 2026-10-05 | Adversarial-review hardening (D11): POST-bound login form, linear-time redaction with AR formats, report endpoint auth → rate limit → 16 KB cap, server errors attach operator org/user, calendar-date filters, least-privilege grants, immutable profile identity, profile checks, org-scoped avatar listing, signup disabled + 10-char passwords | `foundation-workspace-auth` |
| 2026-10-05 | Re-review fixes (D12): atomic per-user report limit (`origin` column + `insert_client_error_report` with advisory lock), redaction superset (quoted secrets, glued DNIs), filter years 2000–2100, `MAINTAIN` revoked, Unicode-blank name check, SSR login-form test | `foundation-workspace-auth` |
| 2026-10-05 | Second re-review fixes (D13): strict DNI superset checked by a property test against the `65eb994` oracle (superseded by the D14 contract), UUID tokens exempt from numeric redaction, profile names need a visible letter or number (DB + form), report function rejects limit-disabling arguments | `foundation-workspace-auth` |
| 2026-10-05 | Third re-review fixes (D14): profile rows never rejected on read (operator lockout), form counts code points, letter check mirrors ICU, assigned default-ignorables added (DB + JS), report-argument tests for zero window / negative limit; explicit redaction contract replaces the `65eb994` superset (`reports/2026-10-05-redaction-superset-decision-brief.md`, Option A): phones next to other numbers, quoted and chained secrets, UUIDs glued to `_` | `foundation-workspace-auth` |
| 2026-10-05 | Fourth re-review fixes (D15): 3-digit-area and 4-3-3 phones masked whole, serialized authorization/cookie/session headers and `util.inspect` single-quoted keys masked, secret values kept whole (`password=monkey:Zx91`), UUIDs glued to hex letters or digits intact, raw code-point name length in forms | `foundation-workspace-auth` |
| 2026-10-05 | Fifth re-review fixes (D16): secret keys that contain a key word (`password_confirmation`, `passwordHash`), chained key links masked with the value (`missing key: service_key: …`), array values and Map entries under secret keys, hyphen/dot-joined `+54-9-…` phones, spaced DNIs before glued numbers | `foundation-workspace-auth` |
| 2026-10-05 | Sixth (targeted) re-review fixes (D17): Bearer values stop at quotes so serialized header objects keep the next pair, multi-line `set-cookie` arrays masked, chunked `sb-<ref>-auth-token.N` cookies masked, chained links no longer hide a following phone or DNI | `foundation-workspace-auth` |
| 2026-10-22 | Inspectoría animal enforcement: attention/infraction/rabies/death RPCs, persisted counters, freeze after death, `inspectoria-files` bucket, Leaflet maps, registrations `?tab=map` | `inspectoria-pet-enforcement` |
