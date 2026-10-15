## Context

- **Working branch:** `feature/inspectoria-production-panel`, created from `spike/evolution-whatsapp-inbound` = `feature/foundation-workspace-auth` (archived change `2026-10-05-foundation-workspace-auth`) + local Evolution compose `infra/evolution/` (`evoapicloud/evolution-api:v2.3.7` + Postgres 16 + Redis 7, port bound to `127.0.0.1`).
- **Merge source:** `origin/cursor/inspectoria-pet-registry-ux-v2-4cd2` (contains `…-bot-4cd2`), built from `origin/main` (787b935) without the foundation: npm workspaces `apps/web` (webhook + health only), `worker/`, `packages/shared` (built to `dist/`), migrations `20261012010000…20261012120000`, `supabase/seed.sql`, pgTAP `supabase/tests/pet_registry_pgtap.sql`, archived change `2026-10-12-inspectoria-pet-registry-bot`, active change `inspectoria-pet-registry-ux-v2`, main specs `animal-registry`, `inspectoria-whatsapp-channel`, `pet-registration-conversation`.
- **Production:** Supabase project `ornqhujsmwjaegjadjar` (no user data; see D13 for the pet-registry schema found there on 2026-10-14; region ca-central-1, reachable from the PC only through the session pooler `aws-0-ca-central-1.pooler.supabase.com:5432`, user `postgres.<ref>`); the **existing** Vercel project created by the user (panel + webhook); Evolution + worker on the user's Windows PC (Podman). Evolution posts webhooks **outbound** to Vercel; the worker polls Supabase and calls Evolution on the local network → no tunnel. The bot is **open to the public in `production` mode from day one** (no allowlist).
- **Defects found** (confirmed by reading the source): core migration `create table if not exists public.organizations` (+ trigger on a column that does not exist when the foundation ran first) and `create or replace function set_updated_at()` overriding the hardened foundation version; zero RLS policies on 12 tables; `download-media.ts` fetches `imageMessage.url` (encrypted CDN); `HttpEvolutionClient.sendText` switches to `/message/sendButtons`; `send-outbound.ts` mixes `org_settings` with env defaults; webhook route and worker `index.ts` silently use memory stores; worker never loads an env file; seed allowlist holds the bot's own number; `MemoryVisionClient` fallback writes placeholder traits as if real; worker `redact.ts` is weaker than the foundation contract (D13–D17 of the foundation change).

## Goals / Non-Goals

**Goals**
- One repository, one workspace layout, one migration history that applies cleanly to an empty database and is proven by pgTAP before the cloud push.
- Username + password login for operators, no real emails.
- Area-level isolation for every Inspectoría table; operators of the Inspectoría area see their data in the panel.
- A real registration from any phone completes end-to-end (photo stored and visible) in production.
- Every operational signal the user needs (worker alive, WhatsApp connected, webhook arriving/rejected, sessions stuck, jobs failed, send mode) is visible in the panel; the emergency kill switch and secret rotation no longer need SQL.
- Fail closed everywhere configuration is missing.

**Non-Goals** — see proposal "Out of scope". Notably: no vision/AI traits, no allowlist editing UI, no password reset in the panel, no Realtime subscriptions (15 s refresh is enough for the pilot), no change to the registration state machine beyond D9 and the privacy notice placement (D19).

## Layer mapping (base-standards §9)

| Conceptual layer | Paths in this change |
|---|---|
| Presentation / HTTP thin | `apps/web/src/app/api/webhooks/evolution/route.ts` (moved, thinned), `apps/web/src/app/api/health/route.ts`, `apps/web/src/app/(auth)/login/page.tsx` + `apps/web/src/presentation/auth/login-form.tsx` (username field), `apps/web/src/app/(panel)/areas/[areaSlug]/{conversations,conversations/[threadKey],registrations,registrations/[animalId],bot}/page.tsx`, `apps/web/src/app/(panel)/admin/{areas,operators}/page.tsx`, `apps/web/src/presentation/{areas,conversations,registrations,bot,admin}/**`, `apps/web/src/presentation/layout/{nav-items.ts,sidebar.tsx}` |
| Application / services | `apps/web/src/features/auth/{sign-in.ts,username-email.ts}`, `apps/web/src/features/whatsapp-inbound/{ingest-event.ts,verify-secret.ts,normalize-evolution.ts}`, `apps/web/src/features/areas/**`, `apps/web/src/features/conversations/**`, `apps/web/src/features/registrations/**` (incl. signed photo URLs), `apps/web/src/features/bot-ops/**` (health summary, retry, reset, send-mode switch, rotate), `apps/web/src/features/admin/{areas,create-operator}.ts`, `worker/src/jobs/**`, `worker/src/features/{registration,health}/**`, `packages/shared/src/registration/**` (state machine, menus, municipal id, phone), `packages/shared/src/auth/username.ts` (pure username rules + synthetic email mapping, shared by web, seed, bootstrap), `packages/shared/src/i18n/es-AR/registration.ts`, `packages/shared/src/redact.ts` (foundation, reused by worker), `scripts/bootstrap/plan.ts`, `scripts/smoke/checks.ts` |
| Infrastructure / repositories | `apps/web/src/infrastructure/repositories/{inbound,lines,areas,conversations,registrations,bot-ops,operators}.ts`, `apps/web/src/infrastructure/storage/animal-media.ts`, `apps/web/src/infrastructure/supabase/admin.ts` (existing), `worker/src/infrastructure/{env.ts,supabase-store.ts,evolution/client.ts,evolution/schemas.ts,storage.ts,heartbeat.ts,error-log.ts}`, `scripts/bootstrap/supabase-io.ts`, `scripts/bootstrap-production.ts`, `scripts/smoke-production.ts`, `scripts/evolution-set-webhook.ts`, `scripts/supabase.mjs`, `supabase/migrations/**`, `supabase/seed.sql`, `supabase/seed/seed.ts`, `infra/evolution/{docker-compose.yml,.env.example,README.md}`, `worker/Containerfile` |
| Contracts / schemas | `packages/shared/src/contracts/{evolution-webhook,jobs,outbound,registration-session,animal,citizen,bot-settings,areas,database.types}.ts`, `apps/web/src/contracts/{auth,bot-ops,admin,registrations}.ts`, `worker/src/infrastructure/env.ts` (worker env schema), `apps/web/src/infrastructure/env.ts` (web env, extended with `AUTH_ORG_SLUG`) |

Rules: route handlers and pages call only `features/*`; `features/*` call repositories; only repositories touch Supabase clients; `packages/shared` has no runtime dependency on Next.js, Supabase, or Node APIs; in-memory fakes live under `**/test/**` and are never imported by non-test code (lint rule `no-restricted-imports`).

## Decisions

### D1 — Integration by a real git merge, foundation wins on conflicts
`git merge --no-ff origin/cursor/inspectoria-pet-registry-ux-v2-4cd2` into `feature/inspectoria-production-panel` (preserves the cloud agent's history for the reviewer). Before merging, tag `pre-inspectoria-merge` for rollback. Conflict rules:

| Path | Resolution |
|---|---|
| root `package.json`, `package-lock.json` | Foundation file + workspace `worker`; scripts added: `worker:dev`, `worker:start`, `evolution:up/down/logs`, `evolution:set-webhook`, `db:push:prod`, `bootstrap:prod`, `smoke:prod`; regenerate the lockfile with `npm install` (no hand edits) |
| `vitest.workspace.ts` (theirs) | Delete; add project `worker` to foundation `vitest.config.ts` |
| `tsconfig.base.json` | Foundation (strict + `noUncheckedIndexedAccess`); fix worker/shared type errors that surface |
| `packages/shared/package.json`, `tsconfig.json`, `vitest.config.ts` | Foundation (TS-source export `./src/index.ts`, no `dist/`); delete theirs' build step |
| `packages/shared/src/index.ts` | Union of both export lists (minus vision contracts, D17) |
| `packages/shared/src/contracts/database.types.ts` | Regenerate with `npm run db:types` after migrations (never hand-merge) |
| `packages/shared/src/contracts/contracts.test.ts` | Keep both suites (rename theirs to `inspectoria-contracts.test.ts`) |
| `packages/shared/src/infrastructure/env.ts` (theirs) | Move to `worker/src/infrastructure/env.ts` (worker-only schema, D7); web uses `apps/web/src/infrastructure/env.ts` |
| `worker/src/infrastructure/redact.ts` (theirs) | Delete; worker imports `redact` from `@epuyen/shared` |
| `worker/src/infrastructure/memory-store.ts`, `MemoryEvolutionClient`, `apps/web` `MemoryInboundStore` | Move to `worker/src/test/` and `apps/web/src/test/` |
| `worker/src/infrastructure/llm/**`, `worker/src/jobs/analyze-traits.ts`, `packages/shared/src/contracts/vision-traits.ts` | Delete with their tests (D17) |
| `apps/web/{package.json,next.config.ts,tsconfig.json,vitest.config.ts,src/app/layout.tsx,src/app/page.tsx}` | Foundation |
| `apps/web/src/infrastructure/{inbound-repository,normalize-evolution,supabase-inbound-store,webhook-secret}.ts` | Re-layer per mapping above |
| `supabase/config.toml` | Foundation (signup off, confirmations off, min password 10) |
| `supabase/seed.sql` (theirs) + `supabase/seed/seed.ts` | Both kept: SQL seed = fixtures on `db reset`; TS seed = admin user by username (D12) |
| `infra/evolution/docker-compose.yml`, `README.md` | Ours (spike, v2.3.7) + worker service (D14); theirs dropped |
| `.env.example`, `.gitignore`, `README.md` | Foundation + inspectoria sections; `.gitignore` adds `worker/.env.local`, `.env.production.local`, `.vercel/` |
| `ARCHITECTURE_SDD.md`, `STUDENT_DECISION_LOG.md` | Foundation text + new Inspectoría sections (task group 15) |
| `openspec/changes/foundation-workspace-auth/` (theirs, active copy) | Delete (archived on ours) |
| `openspec/changes/inspectoria-pet-registry-ux-v2/` | Move to `openspec/changes/archive/2026-10-13-inspectoria-pet-registry-ux-v2-absorbed/`, `.openspec.yaml status: absorbed`, `absorbed_by: inspectoria-production-panel` |
| `openspec/specs/*` | Union (8 capabilities); README lists all |
| `.planning/*` | Foundation `STATE.md` + inspectoria Phase 2.1 / INSP-PET rows in `ROADMAP.md`/`REQUIREMENTS.md` |

### D2 — Migration reconciliation (edit in place, never applied to production)
The 2026-10-12 migrations were applied only to throwaway local/cloud-agent databases, and production is empty, so they are edited in place instead of compensated:
- `20261012010000_pet_registry_core.sql`: replace `create table if not exists public.organizations …` + its trigger with `alter table public.organizations add column timezone text not null default 'America/Argentina/Buenos_Aires', add column updated_at timestamptz not null default now();` + `create trigger organizations_set_updated_at`; delete the `set_updated_at()` redefinition (the hardened foundation one with `search_path = ''` stays); remove the duplicate `enable row level security` on organizations; every other `create table if not exists` becomes `create table` (fail loudly on drift); **drop `animals.distinctive_traits` and `animals.traits_status`** and their insert in `complete_animal_registration` (D17).
- `20261012020000…20261012120000`: edited only where they reference the removed traits columns (any `create or replace` of `complete_animal_registration` / `finalize_registration_completion`).
- New migrations (timestamps after `20261012120000`):
  - `20261013000050_profiles_username.sql` — `profiles.username text not null` + check `^[a-z0-9][a-z0-9._-]{2,29}$` + unique index on `lower(username)`; profiles guard extended so no client (admins included) changes `username`.
  - `20261013000100_areas.sql` — `areas`, `area_members`, `citizen_areas`, helpers `current_area_ids()`, `is_area_member(uuid)`, membership org-consistency trigger.
  - `20261013000200_inspectoria_area_columns.sql` — `area_id` on `whatsapp_lines` (not null), `messages`, `registration_sessions`, `animals`, `animal_photos` (not null — tables are empty), `jobs` (nullable); consistency triggers `*_area_matches_line`; `messages.origin text check in ('citizen','bot','handset')`; `messages.delivery_status` check (`sent`,`simulated`,`blocked`,`failed`, null for inbound); `messages.error_code text`; `whatsapp_lines.{connection_state, connection_checked_at, last_webhook_at, last_webhook_rejected_at, last_webhook_rejected_code}`; `whatsapp_line_secrets.{webhook_secret_hash, previous_secret_hash, previous_secret_expires_at}` replacing plaintext `webhook_secret` (dropped); `org_settings.updated_by`; `jobs.job_type` check without `analyze_traits`; `worker_heartbeats`; `bot_config_events`; list-page indexes (`messages (area_id, line_id, phone_normalized, created_at desc)`, `animals (area_id, created_at desc)`, `jobs (area_id, status, updated_at desc)`, `registration_sessions (area_id, step, updated_at)`).
  - `20261013000300_inspectoria_rls.sql` — policies + grants + column grants (D4).
  - `20261013000400_animal_media_storage.sql` — bucket limits (10 MB, `image/jpeg|png|webp`) + storage select policy by `{org}/{area}` path.
  - `20261013000500_bot_ops_functions.sql` — D5 functions.
  - `20261013000600_registration_area_wiring.sql` — `create or replace` of `upsert_registration_session`, `finalize_registration_completion`, `complete_animal_registration` so they set `area_id`, insert `citizen_areas`, and store `privacy_notice_version` in the same transaction (when a parameter is added, the old signature is dropped in the same migration).
- **Rollback:** before production push → `git reset` / `db reset`. After push → forward-fix migrations only (no `db reset --linked`); a `pg_dump` via the pooler is taken before every push after the first.

### D3 — Area model (aligned with `docs/data-model.md` §2)
- `areas (id uuid pk, org_id fk, name text 2–60, slug text ~ '^[a-z0-9-]{2,40}$', description text null, color text null ~ '^#[0-9a-f]{6}$', is_active bool default true, created_at, updated_at)`, unique `(org_id, slug)`.
- `area_members (area_id fk, user_id fk profiles, is_lead bool default false, created_at)`, pk `(area_id, user_id)`; trigger rejects a profile of another org.
- `citizen_areas (citizen_id fk, area_id fk, org_id, first_seen_at)`, pk `(citizen_id, area_id)`.
- `whatsapp_lines.area_id not null` (data-model calls it `default_area_id`; named `area_id` because the line *belongs* to the area in this change; `docs/data-model.md` updated).
- Role semantics: `admin` = all areas of the org + settings; lead (`current_user_role() = 'area_lead'` and member, or `area_members.is_lead`) = retry/reset in their areas; `operator` = read their areas; `support` = foundation error screen only.

### D4 — RLS policies and the SQL test that proves each

| Table | Select | Insert/Update/Delete (authenticated) | Test file |
|---|---|---|---|
| `organizations` | existing | none | `001_org_isolation` (existing) + `010_inspectoria_core.test.sql` (timezone/updated_at trigger) |
| `profiles.username` | existing select policy | none (guard rejects change) | `015_profiles_username.test.sql` |
| `areas` | `org_id = current_org_id()` | admin of org (with check same org) | `011_areas.test.sql` |
| `area_members` | same org | admin of org | `011_areas.test.sql` |
| `citizen_areas` | `is_area_member(area_id)` | none | `012_inspectoria_rls.test.sql` |
| `org_settings` | `org_id = current_org_id()` | none (function only) | `012` + `014_bot_ops_functions.test.sql` |
| `whatsapp_lines` | `is_area_member(area_id)` | none | `012` |
| `whatsapp_line_secrets` | none, no grants | none | `012` (permission error even for admin) |
| `citizens`, `citizen_phones` | admin of org, or exists `citizen_areas` with `is_area_member` | none | `012` |
| `animals`, `animal_photos`, `registration_sessions` | `is_area_member(area_id)` | none | `012` |
| `messages` | `is_area_member(area_id)`; column grant excludes `raw` | none | `012` |
| `jobs` | `is_area_member(area_id)` or admin when `area_id is null`; column grant excludes `payload` | none | `012` |
| `neighborhood_codes`, `animal_id_counters` | none (service only) | none | `012` |
| `worker_heartbeats` | `org_id = current_org_id()` | none | `012` |
| `bot_config_events` | admin, or lead of `area_id` | none; trigger rejects update/delete for every role except table owner | `014` |
| `storage.objects` (`animal-media`) | `foldername[1] = current_org_id()::text and is_area_member(foldername[2]::uuid)` | none | `013_animal_media_storage.test.sql` |

Each test file uses two organizations, two areas in org A (Inspectoría + Obras), members of each, an admin, an inactive member, and asserts zero rows across boundaries. Existing `pet_registry_pgtap.sql` is renamed `010_inspectoria_core.test.sql` and adapted (traits assertions removed, absence of traits columns asserted).

### D5 — Panel SQL functions (DB owns state changes)
All `security definer`, `set search_path = ''`, `revoke all from public, anon`, `grant execute to authenticated`; each checks `current_org_id()`/role/area, locks with `FOR UPDATE`, verifies the expected state, and inserts `bot_config_events` in the same transaction.

| Function | Effect | Error codes (`raise exception … using errcode = 'P0001'`) |
|---|---|---|
| `set_bot_send_mode(p_send_mode text, p_expected_updated_at timestamptz)` | admin only; accepts `production` or `dry_run`; allowlist untouched | `FORBIDDEN`, `INVALID_SEND_MODE`, `STALE_SETTINGS` |
| `rotate_line_webhook_secret(p_line_id uuid) returns text` | admin only; 32 random bytes base64url; moves current hash to previous with `now() + 24 h`; returns plaintext | `FORBIDDEN`, `LINE_NOT_FOUND` |
| `retry_failed_job(p_job_id uuid)` | admin or lead of job area; `failed → pending`, attempts 0, `available_at = now()` | `FORBIDDEN`, `JOB_NOT_FOUND`, `JOB_NOT_FAILED` |
| `reset_registration_session(p_session_id uuid, p_expected_step text)` | admin or lead; sets `expires_at = now()`, clears lease | `FORBIDDEN`, `SESSION_NOT_FOUND`, `STALE_STEP` |
| `area_bot_health(p_area_id uuid)` (stable, invoker) | job counts by status, sessions by step, stuck list (>30 min or expired lease) | — (RLS filters) |
| `list_area_threads(p_area_id uuid, p_limit int, p_offset int)` (stable, invoker) | one row per `(line, phone)` with last message + citizen name + open step | — |

Service-role-only: `record_worker_heartbeat(p_worker_id, p_org_id, p_version)`, `record_line_connection_state(p_line_id, p_state)`, `stamp_webhook(p_line_id, p_accepted bool, p_code text)` (1-minute throttle inside), `consume_previous_secret(p_line_id)`, `fail_job_final(p_job_id, p_error)`.

Error-code → es-AR mapping lives in `apps/web/src/i18n/es-AR.ts`.

### D6 — Webhook secret hashing and grace window
`verify-secret.ts`: `sha256(provided)` compared with `timingSafeEqual` against current hash, then previous hash if `previous_secret_expires_at > now()`. Accepting the current secret while a previous hash exists calls `consume_previous_secret`. Rationale: plaintext secrets at rest violate `docs/data-model.md` and the server only needs to verify, so a hash avoids key management. Rotation needs the human to paste the new secret into Evolution (`npm run evolution:set-webhook` prompts for it). *Rejected:* worker auto-syncing the secret — would require storing plaintext where the worker can read it.

### D7 — Fail-closed configuration
- **Web:** `readServerEnv()` (foundation) is the only source; the webhook route catches `MissingEnvError` → 503 `SERVICE_MISCONFIGURED` + `logError` (`source = 'api'`). No env `WEBHOOK_SECRET`. New optional `AUTH_ORG_SLUG` (default `epuyen`, D16).
- **Worker:** `worker/src/infrastructure/env.ts` Zod schema: required `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `EVOLUTION_BASE_URL`, `EVOLUTION_API_KEY`; optional `WORKER_ID` (default hostname), `LOCATION_HELP_IMAGE_PATH`, `WORKER_POLL_MS`, `WORKER_HEARTBEAT_MS`, `EVOLUTION_STATE_POLL_MS`, `PET_REGISTRY_BOT_ENABLED`. Removed: `SEND_MODE`, `ALLOWLIST_PHONES`, `WEBHOOK_SECRET`, `INSPECTORIA_DISPLAY_PHONE`, `EVOLUTION_INSTANCE`, all `LLM_VISION_*`. Missing required → print variable names, exit 1.
- **Env loading:** `worker:dev` = `tsx watch --env-file=worker/.env.local worker/src/index.ts`, `worker:start` = `tsx --env-file=worker/.env.local worker/src/index.ts` (Node ≥ 20.12; `tsx` already a root devDependency). In the container, Podman `env_file:` provides the same file. `tsx` at runtime is accepted because `@epuyen/shared` exports TS source.

### D8 — Evolution integration (verify against v2.3.7 in task 6.1 before coding)
- **Media:** `POST {EVOLUTION_BASE_URL}/chat/getBase64FromMediaMessage/{instance}` with header `apikey`, body `{ "message": { "key": { "id", "remoteJid", "fromMe": false }, "message": <raw.data.message> }, "convertToMp4": false }` built from `messages.raw` (key + message content kept; only base64 stripped). Response `{ base64, mimetype }`. If key-only works with `DATABASE_SAVE_DATA_NEW_MESSAGE=true`, keep it as fallback. Instance webhook uses `base64: false` (keeps Vercel bodies under 4.5 MB).
- **Job contract:** `download_media` payload `{ type, messageId, orgId, areaId, kind, sessionId? }` (no `mediaUrl`).
- **Outbound:** `sendText` only (`{ number, text }`); `sendMedia` for the help image. `send_outbound` schema loses `buttons`; menus rendered by `packages/shared/src/registration/menus.ts` as `1. Perro\n2. Gato\n3. Otro`.
- **State:** `GET /instance/connectionState/{instance}` → `open|connecting|close` mapped to `connected|connecting|disconnected`; network error → `unknown`.
- **Webhook set:** `POST /webhook/set/{instance}` `{ webhook: { enabled: true, url, headers: { "x-webhook-secret": <secret> }, byEvents: false, base64: false, events: ["MESSAGES_UPSERT","CONNECTION_UPDATE"] } }` (header support confirmed in 6.1; if unsupported, fallback = query param `?s=` accepted only by this route, documented as weaker).
- Compose adds `DATABASE_SAVE_DATA_NEW_MESSAGE=true`, `WEBHOOK_GLOBAL_ENABLED=false`.

### D9 — Photo completion and media failure
- Session payload tracks `pendingPhotoMessageIds[]` and `storedPhotoCount`. `Listo` with `storedPhotoCount ≥ 1` and no pending → complete. `Listo` with pending → reply "Estamos guardando la foto…" and set `finishRequested = true`. `download_media` success → link photo; if `finishRequested` and no other pending → enqueue new job type `complete_registration`, which calls `finalize_registration_completion`. Final failure → remove from pending, enqueue re-prompt; if `finishRequested` and `storedPhotoCount = 0`, ask to resend.
- All session mutations go through the existing lease (`claim_session_processing` / `release_session_processing`).

### D10 — Send pipeline and delivery status
`send-outbound.ts`: read `org_settings` (no env), `decideSend`, persist `simulated|blocked` without Evolution call; on Evolution error throw (retry, backoff `available_at = now() + 2^attempts s`, max 5); last attempt → `fail_job_final` + one outbound row `failed` with `error_code`. Idempotency: non-sent rows use `external_id = 'job:' || job_id`, so retries never duplicate rows.

### D11 — Panel pages
- Routes under `(panel)/areas/[areaSlug]/…`; `features/areas/resolve-area.ts` loads the area with the user's client and calls `notFound()` when RLS hides it. Admin routes `(panel)/admin/{areas,operators}` guarded by `requireRole(['admin'])`.
- Data via server components + repositories with the **user session client** (RLS), never service role — except `create-operator` (Auth Admin API, after `requireRole(['admin'])`).
- Thread key = `{lineId}:{phone}` base64url-encoded (no raw phone in URLs/logs). Phone masking `maskPhone()` in `packages/shared/src/registration/phone.ts`.
- Auto-refresh: client component calling `router.refresh()` every 15 s while the tab is visible.
- Signed URLs: `features/registrations/photo-urls.ts` → `createSignedUrls(paths, 300)` with the user client.
- Registrations show photo count and gallery only (no traits).
- UI copy in `apps/web/src/i18n/es-AR.ts`; section comments per base-standards §9.3.

### D12 — Seeds and production bootstrap
- `supabase/seed.sql` (local only): org `epuyen` (fixed UUID), area `inspectoria`, line `inspectoria` (`+5492944216586`), hash of `dev-webhook-secret-change-me`, `org_settings` `dry_run` + empty allowlist, neighborhood codes.
- `supabase/seed/seed.ts` (foundation, amended): env `SEED_ADMIN_USERNAME`, `SEED_ADMIN_PASSWORD` (replaces `SEED_ADMIN_EMAIL`); creates the auth user with `usernameToAuthEmail`, profile with username, Inspectoría membership.
- `scripts/bootstrap-production.ts` (`npm run bootstrap:prod`): env `BOOTSTRAP_SUPABASE_URL`, `BOOTSTRAP_SERVICE_ROLE_KEY` (default: values from `.env.local` `SUPABASE_CLOUD_URL` / `SUPABASE_CLOUD_SERVICE_ROLE_KEY`, which the user pastes), `BOOTSTRAP_CONFIRM_PROJECT_REF`; admin `BOOTSTRAP_ADMIN_USERNAME`, `BOOTSTRAP_ADMIN_FULL_NAME`, `BOOTSTRAP_ADMIN_PASSWORD` read from the process env if set **in the shell session**, otherwise prompted (password hidden); never written to disk or logs. Upserts by natural keys; `org_settings` inserted with `send_mode = 'production'`, `allowlist_phones = '{}'` only when the row does not exist (re-runs never flip a kill switch back); secret generated only when hash is null and printed once. Pure planning in `scripts/bootstrap/plan.ts` (unit-tested), I/O in `scripts/bootstrap/supabase-io.ts`. Rehearsed twice against the **local** stack before production.

### D13 — Production push via pooler
`npx supabase db push --db-url "postgresql://postgres.ornqhujsmwjaegjadjar:<pwd>@aws-0-ca-central-1.pooler.supabase.com:5432/postgres" --dry-run`, then without `--dry-run`, then `supabase migration list --db-url …`.

**Amendment 2026-10-14 (found by task 15.3):** production is not empty. Its migration history holds five versions `20261013124411…20261013124546` (none local) — the pre-reconciliation pet-registry migrations applied on 2026-10-13 by a cloud agent — plus their seed rows (1 organization, `org_settings`, line `inspectoria`, a **plaintext** webhook secret row, 2 neighborhood codes). There are no foundation tables (`profiles`, `areas`, `error_logs`), no auth users, and zero citizens / animals / sessions / messages / jobs. Compensating migrations would encode a schema that never served anyone, and `migration repair` + push fails on the existing tables, so production is **reset** once with the reviewed history: `supabase db reset --db-url <pooler> --no-seed` (wrapped as `npm run db:reset:prod`, same URL builder and no-shell rule), after an explicit human OK, followed by `migration list` (local = remote) and the bootstrap. Row counts are captured before the reset as evidence that no user data existed. Wrapped in `scripts/supabase.mjs` subcommand `db:push:prod` reading `SUPABASE_CLOUD_DB_PASSWORD`, never echoing it. Auth hardening in the dashboard: signup off, email provider on, **email confirmations off**, min password 10, no custom SMTP needed.

### D14 — PC stack: Evolution + worker on Podman
`infra/evolution/docker-compose.yml` gains service `epuyen-worker` built from `worker/Containerfile` (`node:24-alpine`, `npm ci --workspaces`, runs `npx tsx worker/src/index.ts`), `env_file: ../../worker/.env.local`, `EVOLUTION_BASE_URL=http://evolution-api:8080`, `restart: unless-stopped`, no published ports. Evolution keeps `127.0.0.1:8080`. Uptime (accepted, Human decision #3): Windows power plan "never sleep" + Task Scheduler task at logon running `podman machine start` then `podman compose … up -d`. Host-run fallback: `npm run worker:start`.

### D15 — Vercel (existing project)
The user already created the Vercel project. Tasks **link** it: HUMAN runs `npx vercel login`, then `npx vercel link` from the repo root selecting the existing project (name confirmed by the user at that moment); `.vercel/` is gitignored. Project settings verified/adjusted: root directory `apps/web`, framework Next.js, install `npm ci` from repo root, build `npm run build -w @epuyen/web`. Env vars (Production scope only): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `AUTH_ORG_SLUG=epuyen`. Preview deployments get no Supabase env → login shows misconfiguration and the webhook returns 503 (Human decision #9).
Amendment 2026-10-14: the project is not Git-connected and pushing is deferred (0.5), so deploys run with `vercel deploy --prod` from the repo root, which uploads the working tree. The CLI's default ignore list skips `.env.local` but not `infra/evolution/.env` or other local files, so a root `.vercelignore` excludes every `.env*` except `*.example`, plus the repo-root folders `/.planning`, `/openspec`, `/docs`, `/infra`, `/worker` (except its `package.json`, needed by `npm ci`), `/scripts`, `/supabase` and local artifacts — anchored with a leading slash, because an unanchored `supabase` also drops `apps/web/src/infrastructure/supabase` (first deploy failed with "Module not found") (only `apps/web`, `packages/shared` and the root manifests are needed). `vercel link` also appended `.env*` to `.gitignore` (would hide new `.env.example` files) — reverted.

### D16 — Username login on top of Supabase Auth email/password
- Pure module `packages/shared/src/auth/username.ts`: `usernameSchema` (trim, lowercase, `^[a-z0-9][a-z0-9._-]{2,29}$`), `usernameToAuthEmail(username, orgSlug)` → `${username}@users.${orgSlug}.invalid`. `.invalid` is an IANA-reserved TLD (RFC 2606/6761): it can never resolve, so no mail can be delivered.
- Login contract (`apps/web/src/contracts/auth.ts`): `loginSchema = { identifier, password }`; identifier with `@` → treated as email (local dev / legacy); otherwise validated as username and mapped server-side with `AUTH_ORG_SLUG`. No DB lookup before `signInWithPassword` (no enumeration oracle, no service role at login). Error message "Usuario o contraseña incorrectos.".
- Uniqueness: `profiles.username` unique on `lower(username)` across the DB (auth emails are globally unique anyway). Username set only by service-role writers (create-operator, seed, bootstrap) in the same flow that creates the auth user; compensating delete of the auth user if the profile insert fails.
- No email flows: confirmations off (local `config.toml` already; cloud dashboard step), users created with `email_confirm: true`, no reset link in the UI; password resets via Supabase dashboard until `areas-operators-admin` (runbook).
- **Verification:** task 8.1 proves on the local stack that GoTrue accepts `@users.epuyen.invalid` with `admin.createUser`. Fallback if rejected: `@users.<org-slug>.test` (also reserved, RFC 6761) — same code path, only the suffix constant changes.
- *Rejected:* custom auth / username column lookup with service role at login (adds an enumeration surface and a privileged call to an anonymous endpoint); phone-based login (needs SMS provider).

### D17 — Vision/traits removed; columns dropped
Human decision #6 removes the feature. Dropping is preferred over leaving unused columns because: (a) production is empty, so dropping costs nothing now while removing later would need a migration against live data; (b) unused `traits_status` with default `pending` would show a misleading state in every row and invite code to read it; (c) the shape of a future traits feature (per-photo vs per-animal, provider metadata) is unknown, so an additive migration later is cleaner than guessing now. Removed: `animals.distinctive_traits`, `animals.traits_status`, job type `analyze_traits` (contract, registry, handler, enqueue after completion), `vision-client.ts` + tests, `vision-traits.ts` contract, `LLM_VISION_*` env, traits copy in i18n and UI. pgTAP asserts the columns are absent.

### D18 — Send mode: production by default, `dry_run` kill switch, allowlist kept dormant
Bootstrap writes `production` (Human decisions #4/#7). The panel offers only `production` ↔ `dry_run` (`set_bot_send_mode`). The `allowlist` mode and `allowlist_phones` column **stay** in the schema and in `decideSend` because they already exist, are tested, and cost nothing to keep; removing them would churn the guard and its tests for no gain, and they may serve a future staged rollout. The allowlist **editor** is dropped from scope because it is not trivial (phone normalization, own-number rule, list UX, validation errors) and nobody will use it in an open pilot. If the DB ever holds `allowlist` (set by SQL), the page shows it read-only.

### D19 — Privacy notice at the end
Human decision #1: the informative notice (purpose, responsible office, access/correction/deletion rights under Ley 25.326) is appended to the final confirmation message, or sent as the immediately following message if the combined text exceeds a comfortable length (> 1 000 characters) — decided in i18n, not in the state machine. No reply is expected; the session is already completed. `finalize_registration_completion` stores `citizens.privacy_notice_version = org_settings.privacy_notice_version`. No legal sign-off gate in tasks. Welcome copy no longer contains any privacy text.

## Contracts (Zod)

| Boundary | Schema | Location |
|---|---|---|
| Login form / action | `loginSchema { identifier, password }`, `usernameSchema` | `apps/web/src/contracts/auth.ts`, `packages/shared/src/auth/username.ts` |
| Evolution webhook (raw → normalized) | `rawEvolutionEnvelopeSchema`, `evolutionWebhookSchema` (+ `key`, `messageContent` kept for media; `mediaUrl` dropped) | `packages/shared/src/contracts/evolution-webhook.ts` |
| Jobs | `jobPayloadSchema` (`process_inbound`, `download_media` without URL, `send_outbound` without buttons, `complete_registration`) | `packages/shared/src/contracts/jobs.ts` |
| Evolution responses | `evolutionSendResponseSchema`, `evolutionBase64MediaSchema`, `evolutionConnectionStateSchema` | `worker/src/infrastructure/evolution/schemas.ts` |
| Send-mode switch | `botSendModeInputSchema` (`production`/`dry_run`, confirmation literal required for `production`, expected `updated_at`) | `packages/shared/src/contracts/bot-settings.ts` + `apps/web/src/contracts/bot-ops.ts` |
| Retry / reset / rotate actions | `retryJobInputSchema`, `resetSessionInputSchema`, `rotateSecretInputSchema` | `apps/web/src/contracts/bot-ops.ts` |
| Admin actions | `createAreaInputSchema`, `areaMemberInputSchema`, `createOperatorInputSchema` (username, full name 2–80, role, password ≥ 10, areaId?) | `apps/web/src/contracts/admin.ts` |
| Panel query params | `areaSlugSchema`, `threadKeySchema`, `paginationSchema`, `registrationSearchSchema` | `apps/web/src/contracts/registrations.ts` |
| Env | web `serverEnvSchema` (+ `AUTH_ORG_SLUG`), worker `workerEnvSchema`, bootstrap `bootstrapEnvSchema` | as above |

There is **no LLM boundary** in this change (vision removed). Output control applies to Evolution responses (Zod-parsed, unknown shapes → typed error codes, job retry) and to every action/webhook input.

## Risks / Trade-offs

- **Merge size:** ≈25 conflicting paths. Mitigation: D1 table, tag before merge, green baseline task before any behavior change.
- **Editing applied migrations:** safe only because production is empty; any dev DB must be reset (README + STUDENT_DECISION_LOG).
- **Evolution API uncertainty:** endpoint shapes differ across v2 minors → mandatory spike 6.1 before TDD on the client.
- **Synthetic emails:** GoTrue could reject `.invalid` → verified in 8.1 with `.test` fallback.
- **Open from day one:** any citizen reaches the bot immediately; a bug answers everyone. Mitigation: local end-to-end first (group 12), `dry_run` kill switch one click away, Bot page warnings.
- **Accepted by the human:** Baileys ban, PC uptime, service role key on the PC, Vercel plan terms, PII/photos with an informative notice only.
- **Single org-wide send mode:** affects every line of the org (one line today).
- **`tsx` at runtime on the PC:** slower startup; accepted for simplicity.
- **Hash-only secret:** a lost plaintext requires rotation (by design).
