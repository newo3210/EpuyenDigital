<!--
Status: APPROVED 2026-10-13 (proposal "Human decisions" #1–#9).
Execution order is safety order: integrate → green baseline → migrations proven locally (pgTAP) → fixes (TDD) → auth + panel → ops scripts → local end-to-end → mandatory test steps → cloud push/link/bootstrap/smoke → docs → review gates.
Nothing touches the production Supabase project, the Vercel project, or the real WhatsApp number before group 15.
Reports go to openspec/changes/inspectoria-production-panel/reports/ (YYYY-MM-DD-step-N-*.md).

HUMAN STOPS: tasks tagged **[HUMAN — STOP]** need the user (login, secrets, QR, phone, PC power settings).
The programmer subagent MUST stop at each one, tell the parent exactly what the user has to do, and resume only after confirmation.
The agent never asks the user for a secret value in chat; the user types it into the prompt/file/dashboard themselves.
Every task ends with an Evidence line; mark [x] only when that evidence exists.
-->

## 0. Setup: Feature Branch (MANDATORY - FIRST STEP)

- [x] 0.1 Confirm current branch is `feature/inspectoria-production-panel` and the working tree is clean except this change folder and untracked `.cursor/commands/*` (leave those untracked; do not mix them into this change)
  - Evidence: `git branch --show-current`; `git status --short` in `reports/2026-10-13-step-0-setup.md` — branch ok, tree clean (`.cursor/commands/*` already tracked)
- [x] 0.2 `git fetch origin`; record SHAs of `HEAD`, `origin/feature/foundation-workspace-auth`, `origin/cursor/inspectoria-pet-registry-ux-v2-4cd2`, merge base (expected `787b935`)
  - Evidence: SHAs in the step-0 report — HEAD e2cfaf2, foundation 3a23062, ux-v2 c6ff820, base 787b935
- [x] 0.3 Commit the approved OpenSpec artifacts alone: `docs(openspec): plan inspectoria-production-panel`
  - Evidence: commit SHA — e2cfaf2 (`docs(openspec): propose and approve inspectoria-production-panel`, artifacts only)
- [x] 0.4 Tag rollback point `pre-inspectoria-merge` on `HEAD` (local tag)
  - Evidence: `git tag --list pre-inspectoria-merge` — tag on e2cfaf2
- [ ] 0.5 Push branch with upstream tracking (`git push -u origin feature/inspectoria-production-panel`)
  - Evidence: `git status -sb` shows upstream — DEFERRED: parent instruction "Do NOT push to remote" for this apply session; human pushes later

## 1. Integration: merge the Inspectoría branch (no behavior change)

- [x] 1.1 `git merge --no-ff --no-commit origin/cursor/inspectoria-pet-registry-ux-v2-4cd2`; list conflicted and added paths
  - Evidence: `git diff --name-only --diff-filter=U` and `--diff-filter=A` in `reports/2026-10-13-step-1-merge.md` — 23 conflicted paths listed
- [x] 1.2 Resolve every conflict following design D1 (root/package files, Vitest projects, `tsconfig.base.json`, shared package exports, `index.ts` union, contracts test rename, env move, redact removal, web app files, `supabase/config.toml`, `infra/evolution/*` keep ours, `.env.example`, `.gitignore` incl. `worker/.env.local`, `.env.production.local`, `.vercel/`, root docs keep ours for now)
  - Evidence: `rg -n '^(<<<<<<<|>>>>>>>)'` empty; one line per path in the step-1 report (vision contract export kept until 7.3; ops scripts added by their own tasks)
- [x] 1.3 OpenSpec housekeeping: delete theirs' active `openspec/changes/foundation-workspace-auth/`; move `openspec/changes/inspectoria-pet-registry-ux-v2/` to `openspec/changes/archive/2026-10-13-inspectoria-pet-registry-ux-v2-absorbed/` (`status: absorbed`, `absorbed_by: inspectoria-production-panel`); `openspec/specs/` holds 8 capabilities, README lists them
  - Evidence: `Get-ChildItem openspec/changes, openspec/changes/archive, openspec/specs -Name` — in step-1 report
- [x] 1.4 `.planning` reconciliation: foundation `STATE.md` kept; Phase 2.1 + INSP-PET-01..08 rows added to `ROADMAP.md` / `REQUIREMENTS.md`; STATE gets "inspectoria-production-panel in progress"
  - Evidence: `git diff --cached -- .planning` reviewed in the report
- [x] 1.5 Re-layer (moves only, no logic change): webhook normalize + ingest → `apps/web/src/features/whatsapp-inbound/`, Supabase store → `apps/web/src/infrastructure/repositories/inbound.ts`, memory fakes → `apps/web/src/test/` and `worker/src/test/`; worker uses `redact` from `@epuyen/shared`; worker env → `worker/src/infrastructure/env.ts`
  - Evidence: `rg -n "memory-store|MemoryInboundStore|MemoryEvolutionClient" apps worker -g '!**/test/**' -g '!*.test.ts'` returns nothing (memory runtime fallbacks removed as a consequence, see report)
- [x] 1.6 ESLint `no-restricted-imports` forbidding `**/test/**` from non-test files in `apps/web` and `worker`
  - Evidence: a deliberate violation fails `npm run lint` (output in report), then reverted
- [x] 1.7 `npm install` regenerates `package-lock.json`; commit `chore(merge): integrate inspectoria pet-registry into foundation workspace`
  - Evidence: merge commit SHA — `97e0fa4`

## 2. Green baseline after merge

- [x] 2.1 `npm run typecheck` passes for web, shared, worker, supabase (only strict-config type fixes)
  - Evidence: summary in `reports/2026-10-13-step-2-baseline.md` — green, no fixes needed
- [x] 2.2 `npm run lint` passes
  - Evidence: output in step-2 report — exit 0 after removing 3 warnings
- [x] 2.3 `npm run test` passes with projects `web`, `shared`, `worker`; counts per project recorded
  - Evidence: counts in step-2 report — web 246, shared 275, worker 25 (546 total)
- [x] 2.4 Commit `chore: align worker and shared with foundation tooling`
  - Evidence: commit SHA — see `git log` (`chore: align worker and shared with foundation tooling`; tooling alignment itself landed in the merge commit, this commit carries the lint cleanups + report)

## 3. Database: reconcile Inspectoría migrations (SQL tests first)

- [x] 3.1 Rename `supabase/tests/pet_registry_pgtap.sql` → `010_inspectoria_core.test.sql`; remove traits assertions; add failing assertions: `organizations` has `timezone` + `updated_at`; org update changes `updated_at` without error; `set_updated_at()` keeps `search_path=''`; `animals` has **no** `distinctive_traits` / `traits_status`
  - Evidence: failing output in `reports/2026-10-13-step-3-migrations.md` — 4 failed + bad plan (14 planned, 4 ran)
- [x] 3.2 Edit `20261012010000_pet_registry_core.sql` and any later migration touching traits per design D2/D17
  - Evidence: `git diff` of the migrations in the report — only the core migration referenced traits
- [x] 3.3 `supabase/seed.sql`: foundation `organizations` columns; `dry_run`; empty allowlist
  - Evidence: seed diff in report (`[db.seed] enabled = true` so reset loads it)
- [x] 3.4 `npm run db:reset` from zero + `npm run test:db`: foundation tests 000–006 and 010 pass
  - Evidence: pgTAP totals in report — Files=8, Tests=150, PASS
- [x] 3.5 Commit `fix(db): extend foundation organizations and drop unused vision columns`
  - Evidence: commit SHA — see `git log` (`fix(db): extend foundation organizations and drop unused vision columns`)

## 4. Database: usernames, areas, area columns, RLS, storage (SQL tests first)

- [x] 4.1 Failing `supabase/tests/015_profiles_username.test.sql` (pattern, case-insensitive uniqueness, no client change incl. admin); implement `20261013000050_profiles_username.sql`. In the same task, failing tests `packages/shared/src/auth/username.test.ts` (pattern identical to the SQL check, lowercase, `usernameToAuthEmail`) then implement `packages/shared/src/auth/username.ts` (pure; needed by seeds in 5.6)
  - Evidence: failing then green output (SQL + Vitest) in `reports/2026-10-13-step-4-rls.md` — 015 ok (14), `username.test.ts` 22 passed; foundation fixtures 001–006 gained `username` (no assertion changes)
- [x] 4.2 Failing `011_areas.test.sql` (slug unique per org; cross-org membership rejected; `current_area_ids()` / `is_area_member()` for member, non-member, admin, inactive, other org; admin-only writes); implement `20261013000100_areas.sql`
  - Evidence: failing then green — `relation "public.areas" does not exist` → 011 ok (37), report §4.2
- [x] 4.3 Failing `012_inspectoria_rls.test.sql` covering every row of design D4 (two orgs, areas Inspectoría + Obras; member/lead/operator/admin/support/inactive personas; select isolation per table; zero client writes; `whatsapp_line_secrets`, `messages.raw`, `jobs.payload` permission errors; area-mismatch insert rejected)
  - Evidence: failing output — `column "area_id" of relation "whatsapp_lines" does not exist`, report §4.3
- [x] 4.4 Implement `20261013000200_inspectoria_area_columns.sql` (columns, triggers, checks incl. `jobs.job_type` without `analyze_traits`, observability columns, `worker_heartbeats`, `bot_config_events`, indexes, secret hash columns)
  - Evidence: migration applies on reset (seed area/line/hash brought forward from 5.6; `animals`/`animal_photos.area_id` nullable until 5.4 sets `not null` — report deviations 1–2)
- [x] 4.5 Implement `20261013000300_inspectoria_rls.sql` until 012 passes
  - Evidence: 012 green — 73 assertions ok
- [x] 4.6 Failing `013_animal_media_storage.test.sql` (member reads own area path; other area/org/anon denied; private; MIME + size limits); implement `20261013000400_animal_media_storage.sql`
  - Evidence: 013 green — 12 assertions ok; full suite `Files=12, Tests=286, PASS`
- [x] 4.7 Commit `feat(db): usernames, areas and area-level RLS for inspectoria tables`
  - Evidence: commit SHA — see `git log` (`feat(db): usernames, areas and area-level RLS for inspectoria tables`)

## 5. Database: panel functions, registration wiring, types, seeds (SQL tests first)

- [x] 5.1 Failing `014_bot_ops_functions.test.sql`: `set_bot_send_mode` (`production`/`dry_run` ok, `allowlist` → `INVALID_SEND_MODE`, `STALE_SETTINGS`, `FORBIDDEN`), `rotate_line_webhook_secret` (plaintext once, hashes only, previous expiry, `consume_previous_secret`), `retry_failed_job` (`JOB_NOT_FAILED`, `FORBIDDEN`), `reset_registration_session` (`STALE_STEP`), event row in same transaction, `bot_config_events` update/delete rejected, `stamp_webhook` throttle, `area_bot_health` stuck rules, `list_area_threads` ordering
  - Evidence: failing output in `reports/2026-10-13-step-5-functions.md` — `function public.area_bot_health(unknown) does not exist`
- [x] 5.2 Implement `20261013000500_bot_ops_functions.sql` until 014 passes
  - Evidence: 014 green — 72 assertions ok (`messages.push_name` added to 000200/000300, report deviation 1)
- [x] 5.3 Extend 010 with failing assertions: completion functions set `area_id`, insert `citizen_areas` once, store `citizens.privacy_notice_version`; concurrent completion still yields unique `EPU-YYYY-SEQ5`
  - Evidence: failing output — `complete_animal_registration(...) does not exist`, planned 30 ran 9 (concurrency covered by row lock + unique index assertions; pgTAP is single-session)
- [x] 5.4 Implement `20261013000600_registration_area_wiring.sql` until 010 passes
  - Evidence: full `npm run test:db` green, totals in report — `Files=13, Tests=374, PASS`
- [x] 5.5 Regenerate `database.types.ts` (`npm run db:types`); fix compile errors
  - Evidence: `npm run typecheck` green (no code changes needed)
- [x] 5.6 Seeds: `seed.sql` (Inspectoría area, line with `area_id`, dev secret hash, `dry_run`); `seed.ts` switched to `SEED_ADMIN_USERNAME` / `SEED_ADMIN_PASSWORD` (synthetic email, membership); `db:reset` + `db:seed` twice, counts asserted (seed uses `usernameToAuthEmail` from 4.1; if the `.invalid` suffix is rejected here, run spike 8.1 now and apply its fallback)
  - Evidence: counts before/after second run in report — identical `1|1|1|1|dry_run|1|1|1|1`, both exit 0; `.invalid` accepted by `admin.createUser`
- [x] 5.7 Commit `feat(db): bot operations functions and area wiring for registrations`
  - Evidence: commit SHA — see `git log` (`feat(db): bot operations functions and area wiring for registrations`)

## 6. Channel: Evolution spike and webhook fixes (TDD)

- [x] 6.1 Spike (timebox 2 h) against local `evoapicloud/evolution-api:v2.3.7` (no pairing needed for shape checks; pairing-dependent checks deferred to 13.2): confirm `/chat/getBase64FromMediaMessage`, `/message/sendText`, `/message/sendMedia`, `/instance/connectionState`, `/webhook/set` (headers, `base64: false`) from docs + responses; sanitized fixtures under `worker/src/test/fixtures/evolution/` and `apps/web/src/test/fixtures/evolution/`
  - Evidence: `reports/2026-10-13-step-6-evolution-spike.md` with docs links, sanitized responses, D8 fallback decisions — header auth confirmed (no `?s=` fallback), getBase64 `{key,message}` confirmed, 18 fixtures; findings: `apikey` instance token in webhook body (stripped in 6.5), Windows host reachable only via WSL gateway (12.8), compose provider missing (12.8)
- [x] 6.2 Failing tests `features/whatsapp-inbound/verify-secret.test.ts` (hash compare, previous within/after grace, consume on first new use, missing hash → 503)
  - Evidence: failing output — `Tests 11 failed | 1 passed (12)` (`hashWebhookSecret is not a function`); see `reports/2026-10-13-step-6-webhook.md`
- [x] 6.3 Implement `verify-secret.ts` + `repositories/lines.ts`
  - Evidence: tests green — `Test Files 2 passed / Tests 21 passed` (verify-secret 12 + lines 9; hash matches the SQL seed digest)
- [x] 6.4 Failing tests `ingest-event.ts` / `route.test.ts` (area tagging, fromMe → `origin = handset` no job, base64 stripped from `raw`, `download_media` without URL, unknown instance 404 no stamp, missing env → 503 `SERVICE_MISCONFIGURED` + redacted `logError`)
  - Evidence: failing output — `Tests 20 failed | 17 passed (37)` (ingest 18/18, route 2/7); `download_media` asserted as "webhook never enqueues it, no URL in jobs"; shared contract change sequenced to 7.5/7.7 (report deviation 1)
- [x] 6.5 Implement ingest + thin route (no store selection logic)
  - Evidence: tests green; `route.ts` under 40 lines — 79/79 in webhook scope, full suite 59 files / 609 tests, typecheck + lint 0, pgTAP 374 PASS, `npm run build` OK; `route.ts` 29 lines; local smoke 200/200(dup)/401 + DB rows verified
- [x] 6.6 Commit `fix(webhook): hashed line secret, fail-closed config and area tagging`
  - Evidence: commit SHA — see `git log` (`fix(webhook): hashed line secret, fail-closed config and area tagging`); related fixes `a08c525` (shared imports) and `4fa1567` (edge instrumentation)

## 7. Worker fixes (TDD)

- [x] 7.1 Failing `worker/src/infrastructure/env.test.ts` (each required variable missing → named; removed variables incl. `LLM_VISION_*` absent from schema)
  - Evidence: failing output in `reports/2026-10-13-step-7-worker.md` — `Tests 12 failed (12)`
- [x] 7.2 Implement worker env + fail-closed boot + scripts `worker:dev` / `worker:start` (`--env-file=worker/.env.local`) + `worker/.env.example`
  - Evidence: tests green; run without file exits 1 naming variables (output in report) — 12/12; boot prints the 4 names, exit 1
- [x] 7.3 Remove the vision feature (D17): delete `analyze-traits.ts`, vision client + tests, `vision-traits.ts`, job type, enqueue after completion, i18n traits copy; adapt flow tests
  - Evidence: `rg -n "analyze_traits|vision|traits" worker packages apps -g '!**/archive/**'` returns nothing; tests green — rg (also excluding `.next`/`node_modules`/tsbuildinfo) exit 1 with no matches; vitest 58 files / 616 passed; typecheck + lint 0; see `reports/2026-10-13-step-7-worker.md` §7.3
- [x] 7.4 Failing Evolution client tests (fixtures from 6.1): `downloadMedia` uses `getBase64FromMediaMessage` with key + content, never the CDN URL; `sendText` never calls `sendButtons`; Zod response parsing; connection state mapping incl. network error → `unknown`
  - Evidence: failing output — `Tests 24 failed (24)` in `reports/2026-10-13-step-7-worker.md` §7.4
- [x] 7.5 Implement client + `evolution/schemas.ts`; drop `buttons` from `send_outbound`; numbered-text menus
  - Evidence: tests green; `rg -n "sendButtons" worker packages` empty — 61 files / 651 passed; typecheck + lint 0; rg exit 1; see report §7.5
- [x] 7.6 Failing `download-media` tests (MIME sniffed from bytes, > 10 MB rejected, path `{org}/{area}/{message}.{ext}`, linked in `animal_photos`, final failure → re-prompt + pending cleared)
  - Evidence: failing output — `Tests 11 failed | 7 passed (18)` + sniff module missing; report §7.6
- [x] 7.7 Implement `download-media.ts` (sniff helper moved to `packages/shared` if pure)
  - Evidence: tests green — 63 files / 673 passed; typecheck + lint 0; sniff helper in `packages/shared/src/media/sniff-image.ts`; report §7.7
- [x] 7.8 Failing flow tests: `Listo` with stored photo completes; `Listo` with pending photo → "guardando" then auto-complete via `complete_registration`; pending final failure asks to resend; menus accept number or label (accent-insensitive); invalid option re-prompts; welcome has **no** privacy text; completion sends confirmation + privacy notice (same or next message) and stores `privacy_notice_version`
  - Evidence: failing output — `Tests 7 failed | 25 passed (32)` + privacy-notice module missing; report §7.8
- [x] 7.9 Implement D9 + D19 (session fields, `complete_registration` job, lease use, i18n notice) in `packages/shared` and worker
  - Evidence: tests green — `Test Files 65 passed (65) / Tests 696 passed (696)`, typecheck 0, lint 0; report §7.9
- [x] 7.10 Failing `send-outbound` tests: env cannot override DB mode; `production` sends to any phone (`sent`); `simulated`/`blocked`; backoff retries; last attempt → one `failed` row with `error_code`; no duplicates across retries
  - Evidence: failing output — `Tests 6 failed (6)` in `worker/src/jobs/send-outbound.test.ts`; report §7.10
- [x] 7.11 Implement D10 (remove env send defaults from `JobContext`, `fail_job_final`)
  - Evidence: tests green; `rg -n "SEND_MODE|ALLOWLIST_PHONES" worker packages apps` only in docs — `Tests 702 passed (702)`; rg outside `*.test.ts` → no matches (remaining hits are negative regression tests only); report §7.11
- [x] 7.12 Failing health tests: heartbeat interval; connection poll writes state; Evolution down → `unknown`, loop survives; final job failure writes redacted `error_logs` (`source = 'worker'`, phone absent)
  - Evidence: failing output — `Tests 8 failed | 1 passed (9)`; report §7.12
- [x] 7.13 Implement `worker/src/features/health/**`, `infrastructure/heartbeat.ts`, `infrastructure/error-log.ts`
  - Evidence: tests green — `Test Files 69 passed (69) / Tests 711 passed (711)`, typecheck 0, lint 0; report §7.13
- [x] 7.14 Commit series `fix(worker): …` / `refactor(worker): remove vision traits` (one commit per fix)
  - Evidence: commit SHAs in report — §7.14 (`c1c6d0c`, `0638ace`, `cca0eac`, `be1d3ff`, `de3f557`, `b8878ce`, `9674237`)

## 8. Auth: username login (TDD)

- [x] 8.1 Spike on the local stack: `admin.createUser({ email: 'probe@users.epuyen.invalid', email_confirm: true })` + `signInWithPassword`; if rejected, switch suffix to `.test` (D16) and record it
  - Evidence: `reports/2026-10-13-step-8-username-auth.md` with outcome; probe user deleted — `.invalid` create + sign-in ok on GoTrue v2.197.0; probe users count 0
- [x] 8.2 If 8.1 chose the `.test` fallback, update the suffix constant in `packages/shared/src/auth/username.ts` and its tests (otherwise mark N/A with reason)
  - Evidence: tests green or "N/A — `.invalid` accepted" in report — N/A — `.invalid` accepted (report §8.2)
- [x] 8.3 Failing tests `contracts/auth` + `features/auth/sign-in.test.ts` + `login-form.test.tsx` (identifier username vs email, field errors, mapping with `AUTH_ORG_SLUG`, "Usuario o contraseña incorrectos.", no-JS POST); implement contract, sign-in, form ("Usuario" field), i18n, `AUTH_ORG_SLUG` in web env + `.env.example`
  - Evidence: tests green; existing auth tests updated, not deleted — red `24 failed | 57 passed (81)` → full `729 passed (729)`, typecheck 0, lint 0; report §8.3
- [x] 8.4 Commit `feat(auth): username and password login`
  - Evidence: commit SHA — `9787662`

## 9. Panel: admin areas and operators

- [x] 9.1 Failing tests `contracts/admin.ts`, `features/admin/{areas,create-operator}.test.ts` (FORBIDDEN for non-admin, duplicate username case-insensitive, password ≥ 10, synthetic email + `email_confirm`, membership created, compensating delete, no password in logs)
  - Evidence: failing output in `reports/2026-10-13-step-9-admin.md` — `Tests 43 failed | 1 passed (44)`
- [x] 9.2 Implement features + repositories (`areas.ts`, `operators.ts` via Auth Admin API after `requireRole(['admin'])`)
  - Evidence: tests green — features/contracts `44 passed (44)`, repositories `26 passed (26)`; local GoTrue duplicate → `email_exists` 422; report §9.2
- [x] 9.3 Pages `(panel)/admin/areas`, `(panel)/admin/operators` + components (list, create form with username + initial password, member add/remove) + tests; nav "Administración" admins only
  - Evidence: component tests green; `nav-items.test.ts` updated — `21 passed (21)`; full `814 passed (814)`, typecheck 0, lint 0; report §9.3
- [x] 9.4 Commit `feat(admin): manage areas, memberships and create operators by username`
  - Evidence: commit SHA — `102ef31`

## 10. Panel: area navigation and Conversations

- [x] 10.1 Failing tests `features/areas/resolve-area.test.ts` (404 when hidden), accessible areas (member vs admin), sidebar areas with three links
  - Evidence: failing output in `reports/2026-10-13-step-10-conversations.md` — `Tests 14 failed | 21 passed (35)`
- [x] 10.2 Implement area resolution, sidebar section, `(panel)/areas/[areaSlug]/layout.tsx`
  - Evidence: tests green — `35 passed (35)`; report §10.2
- [x] 10.3 Failing tests `features/conversations/*` (thread key encode/decode, masked phone / push name, delivery badges, handset marker, location link, never selects `raw`)
  - Evidence: failing output — `Test Files 7 failed (7)`; report §10.3
- [x] 10.4 Implement repository (`list_area_threads`, explicit column list) + pages + components + 15 s auto-refresh
  - Evidence: tests green — `60 passed (60)`; full `888 passed (888)`, typecheck 0, lint 0; local RPC / `raw` 42501 check in report §10.4
- [x] 10.5 Commit `feat(panel): area conversations with delivery status`
  - Evidence: commit SHA — `18d420d`

## 11. Panel: Registrations

- [x] 11.1 Failing tests `features/registrations/*` (search schema, list mapping with photo count, detail incl. `unknown` rabies, "Sin ubicación", health-card label, signed URLs 300 s with user client, no traits fields)
  - Evidence: failing output in `reports/2026-10-13-step-11-registrations.md` — `Test Files 8 failed (8)`
- [x] 11.2 Implement repositories + `infrastructure/storage/animal-media.ts` + pages `registrations`, `registrations/[animalId]`, citizens tab
  - Evidence: tests green — `940 passed (940)`, typecheck 0, lint 0; local PostgREST select check in report §11.2
- [x] 11.3 Commit `feat(panel): area registrations with signed photo URLs`
  - Evidence: commit SHA — `52e6b45`

## 12. Panel: Bot page and ops scripts

- [x] 12.1 Failing tests `features/bot-ops/*` (health thresholds 120 s / 30 min, kill-switch banner, error-code → es-AR, `production` requires typed confirmation, `dry_run` one confirmation, allowlist shown read-only if present, rotate shows plaintext once, retry/reset role gating)
  - Evidence: failing output in `reports/2026-10-13-step-12-bot.md` — `Test Files 13 failed (13)`
- [x] 12.2 Implement repositories (`bot-ops.ts` → D5 functions) + server actions + page `(panel)/areas/[areaSlug]/bot` + components (health card, sessions by step, stuck list, failed jobs, send-mode switch, rotation dialog, last 20 events)
  - Evidence: tests green — 13 files / 93 tests; full `1033 passed (1033)`, typecheck 0, lint 0, build OK; report §12.2 (local render deferred to 13.1, Windows port reservation)
- [x] 12.3 Commit `feat(panel): bot operations page with kill switch`
  - Evidence: commit SHA — `429fdd4`
- [x] 12.4 Failing tests `scripts/bootstrap/plan.test.ts` (wrong ref guard, idempotent plan, `production` + empty allowlist only on insert, existing send mode preserved, secret only when hash null, admin username validated, password never in output); implement `scripts/bootstrap-production.ts` + `plan.ts` + `supabase-io.ts` (env-or-prompt for admin credentials, hidden password) + `npm run bootstrap:prod`
  - Evidence: tests green; output in `reports/2026-10-13-step-12-ops-scripts.md` — red (module missing) → `25 passed (25)`; typecheck 0
- [x] 12.5 `scripts/supabase.mjs` subcommand `db:push:prod` (pooler URL from `SUPABASE_PROJECT_REF` + `SUPABASE_CLOUD_DB_PASSWORD`, never echoed, `--dry-run` passthrough) + unit test on the URL builder
  - Evidence: test green; `--dry-run` against the **local** DB URL works — tests green (`pooler-url.test.mjs` 5 passed); local `--dry-run` via `SUPABASE_PUSH_DB_URL` → `Local database is up to date.` (step-15 report §12.5)
- [x] 12.6 `scripts/evolution-set-webhook.ts` (`npm run evolution:set-webhook`: prompts for URL and secret, calls `/webhook/set` per D8, prints config without the header value) + unit test on the request builder
  - Evidence: test green — `webhook-request.test.ts` 10 passed; report §12.6
- [x] 12.7 `scripts/smoke-production.ts` (`npm run smoke:prod`: health 200, webhook without secret 401, heartbeat < 120 s, connection `open`, send mode `production`; read-only) + unit tests on checks
  - Evidence: test green — `checks.test.ts` 11 passed; report §12.7 (401 probe stamps a rejected webhook, noted)
- [x] 12.8 `worker/Containerfile` + compose service `epuyen-worker` (D14) + scripts `evolution:up/down/logs`; image builds on Podman
  - Evidence: build output in report — `Successfully tagged localhost/epuyen-worker:latest`; fail-closed exit 1 in the container; no `.env` in the image
- [x] 12.9 Commit `feat(ops): production bootstrap, pooler push, webhook setup, smoke test and worker container`
  - Evidence: commit SHA — `0fefbd4`

## 13. Local end-to-end (local Supabase + local Evolution + real phones)

> 2026-10-14 deviation (human decision, quoted in the step-13 report): 13.2–13.6 are deferred. The Podman WSL VM lost outbound internet after the WinNAT restart, so Evolution cannot fetch a QR locally. The user chose to pair the Inspectoría number directly in production (15.12) and to cover the WhatsApp round-trip with 15.13–15.14; the negative checks of 13.5 move to production once paired (kill switch both ways on the production Bot page, wrong-secret curl against Vercel). The VM network must be repaired before 15.11.

- [x] 13.1 Start stack: `db:reset`, `db:seed`, `npm run dev`, `npm run evolution:up` (Evolution + worker container pointed at local Supabase via `host.containers.internal`); log in with the seeded admin **username**; Bot page shows worker `activo`
  - Evidence: screenshot + output in `reports/2026-10-13-step-13-local-e2e.md`
- [ ] 13.2 **[HUMAN — STOP]** User scans the QR in the Evolution manager (`http://127.0.0.1:8080/manager`) with a **test** WhatsApp number (preferred) or the Inspectoría number; agent then runs `evolution:set-webhook` to `http://host.containers.internal:3000/api/webhooks/evolution` with the dev secret and finishes the pairing-dependent checks of 6.1
  - Evidence: Bot page `conectado` + recent accepted webhook; which number was used recorded
- [ ] 13.3 Agent switches send mode to `production` from the panel (typed confirmation)
  - Evidence: `bot_config_events` row; banner gone
- [ ] 13.4 **[HUMAN — STOP]** User sends, from a personal phone, a full registration: two photos, location skipped, rabies `No sé`, then `Listo` right after the second photo; agent watches the panel
  - Evidence: thread shows `sent` replies and the privacy notice at the end; Registros shows `EPU-YYYY-00001` with 2 photos rendering; DB counts (no PII) in report
- [ ] 13.5 Negative checks by the agent: wrong secret (curl) → rejected webhook on Bot page; `dry_run` kill switch → next reply `simulado`, then back to `production`; stop worker container → `Bot detenido` within 3 min, restart → `activo`; allowlist set by SQL → `bloqueado`, then reverted
  - Evidence: screenshots/outputs in report; DB restored
- [ ] 13.6 **[HUMAN — STOP]** If the Inspectoría number was paired locally: user decides to keep the pairing for group 15 or log it out; agent records the decision
  - Evidence: line in report

## 14. Mandatory verification steps

- [ ] 14.1 Review and Update Existing Unit Tests (MANDATORY): every changed module has tests; obsolete button/env/memory-fallback/vision/email-login tests removed or rewritten
  - Evidence: added/removed test files in `reports/2026-10-13-step-14-1-unit-review.md`
- [ ] 14.2 Run Unit Tests and Verify Database State (MANDATORY - AGENT MUST EXECUTE): DB baseline counts, targeted then full `npm run test` + `npm run test:db`, counts re-checked, restored if needed
  - Evidence: `reports/2026-10-13-step-14-2-unit-test-and-db-verification.md` (template in `docs/openspec-tasks-mandatory-steps.md`)
- [ ] 14.3 Manual Endpoint Testing with curl (MANDATORY - AGENT MUST EXECUTE): `GET /api/health`; webhook valid secret (text, image, location, duplicate, group, fromMe, missing id), no secret 401, unknown instance 404, missing env 503; DB restored after each create
  - Evidence: `reports/2026-10-13-step-14-3-curl.md` (secrets redacted)
- [ ] 14.4 E2E Testing with browser MCP (MANDATORY - AGENT MUST EXECUTE): username login (ok / wrong / inactive); admin creates area member and operator by username, operator logs in and sees only Inspectoría; Conversations list/thread; Registrations search/detail/photos; Bot page: kill switch both ways, `allowlist` not offered, rotate secret (shown once), retry failed job, reset stuck session; non-member 404; DB restored
  - Evidence: `reports/2026-10-13-step-14-4-e2e.md` with screenshots
- [ ] 14.5 Quality scripts: `typecheck`, `lint`, `test`, `test:db` all exit 0
  - Evidence: outputs appended to the 14.2 report

## 15. Production: Supabase push, Vercel link, bootstrap, PC stack, smoke

- [x] 15.1 **[HUMAN — STOP]** User pastes `SUPABASE_CLOUD_SERVICE_ROLE_KEY` into root `.env.local` (and confirms `SUPABASE_CLOUD_DB_PASSWORD` is set); agent verifies only that the variables are non-empty
  - Evidence: "set / empty" check output in `reports/2026-10-14-step-15-production.md` (no values) — all five cloud keys `set`
- [x] 15.2 **[HUMAN — STOP]** Cloud auth hardening in the Supabase dashboard (signup off, email provider on, confirmations off, min password 10); agent verifies via `auth/v1/settings` where possible
  - Evidence: settings output or screenshot in report — disable_signup True, email on, mailer_autoconfirm True; min length 10 confirmed by the human (report §15.2)
- [x] 15.3 `npm run db:push:prod -- --dry-run` through the pooler; review list (all migrations, in order)
  - Evidence: dry-run output — 2026-10-14 first run: pooler reachable, push refused with `DbPushMissingLocalError` (remote versions `20261013124411…124546` not local) → design D13 amendment, task 15.3a; re-run after 15.3a: `Remote database is up to date.`
- [x] 15.3a **[HUMAN — STOP]** Production holds the pre-reconciliation pet-registry schema and seed rows but no user data (D13 amendment). Capture row counts, get explicit human OK, then `npm run db:reset:prod` (`supabase db reset --db-url <pooler> --no-seed`, no shell, password never printed); re-run 15.3 dry-run (nothing to push)
  - Evidence: counts before (0 citizens / animals / messages / auth users), quoted human OK, reset output, `npm run db:migrations:prod` local = remote — all in step-15 report §15.3a
- [x] 15.4 `npm run db:push:prod`; `supabase migration list` local = remote
  - Evidence: output — reset applied the 19 migrations; `db:migrations:prod` 19/19 local = remote; push dry-run `upToDate: true`
- [x] 15.5 Bootstrap rehearsal on local (wrong-ref guard, then two runs)
  - Evidence: counts unchanged on second run; secret printed only on first — guard exit 1 with zero rows; run 1 creates 8 actions; run 2 `No changes`; `dry_run` preserved on re-run; username login ok (report §15.5)
- [x] 15.6 **[HUMAN — STOP]** User runs `npm run bootstrap:prod`, types the admin **username**, full name, and password at the prompt, and saves the printed webhook secret in a password manager; agent then checks row counts and `send_mode = production`
  - Evidence: script summary (no secrets) + counts in report — run by the agent at the human's request (random password + secret to a local file the human opened); 8 actions; 1 row per bootstrap table, send_mode=production (report §15.6)
- [x] 15.7 **[HUMAN — STOP]** User runs `npx vercel login` and `npx vercel link` (selects the existing project and confirms its name); agent records project name and verifies root `apps/web` + build/install settings
  - Evidence: project name and settings in report; `.vercel/` gitignored — `bosquegracias-projects/epuyendigital`; settings patched to root `apps/web`, Next.js, D15 install/build; `vercel link`'s `.gitignore` edit reverted (report §15.7)
- [x] 15.8 Agent sets Vercel env vars for **Production only** via `vercel env add` reading values from `.env.local` without printing them (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `AUTH_ORG_SLUG`); confirms Preview has none
  - Evidence: `vercel env ls` output (names and scopes only) — 4 vars, Production only (service role `sensitive`); created via `vercel api` from a deleted temp file (report §15.8)
- [ ] 15.9 Deploy to Production (`vercel deploy --prod` or push per project config); `GET /api/health` 200; admin logs in with username; a Preview deployment's webhook returns 503
  - Evidence: deployment URL + outputs in report
  - Partial 2026-10-15: `https://epuyendigital.vercel.app` READY, health 200, `/login` 200, deployment URLs 401 (Vercel Authentication, supersedes the Preview 503 check); admin username login pending with the human at 15.14 (report §15.9)
- [ ] 15.10 **[HUMAN — STOP]** On the PC: user sets Windows power plan "never sleep" and approves the Task Scheduler auto-start task the agent prepares (`podman machine start` + `podman compose … up -d`); user keeps the PC on from now on
  - Evidence: `schtasks /query /tn <task>` output; power settings screenshot
- [ ] 15.11 Agent writes `worker/.env.local` (cloud URL + key from `.env.local`, Evolution key from `infra/evolution/.env`) and runs `npm run evolution:up`; production Bot page shows worker `activo`
  - Evidence: screenshot
  - Partial 2026-10-15: worker recreated against production (`sendModes … production`), smoke heartbeat 30 s; Bot page screenshot pending with 15.14 (report §15.11)
- [ ] 15.12 **[HUMAN — STOP]** User scans the QR with the Inspectoría phone (`+5492944216586`) if not already paired; then runs `npm run evolution:set-webhook` and types the Vercel URL and the saved secret at the prompt
  - Evidence: Bot page `conectado` + accepted webhook
  - Partial 2026-10-15: paired by the human (state `open`), webhook set by the agent with the secret read from the bootstrap output file; smoke `whatsapp_connection connected`; accepted webhook pending with 15.14 (report §15.12)
- [x] 15.13 `npm run smoke:prod` (health, 401 without secret, heartbeat fresh, connection open, send mode `production`)
  - Evidence: exit 0 output in report — 5/5 PASS (report §15.13)
- [ ] 15.14 **[HUMAN — STOP]** User completes one real registration from any phone in `production` mode (photo included) while the agent watches the panel
  - Evidence: Registros shows the animal with its photo and municipal ID; thread shows `sent` and the privacy notice at the end

## 16. Documentation (MANDATORY)

- [ ] 16.1 `docs/runbooks/production-inspectoria.md`: everything in spec `production-deployment` (pooler push, bootstrap, Vercel link, PC power + auto-start, QR, webhook, secret rotation, kill switch, operator password reset in the dashboard, what each Bot page warning means, rollback)
  - Evidence: file exists; read-through checklist in report
- [ ] 16.2 `README.md`, `.env.example` (incl. `AUTH_ORG_SLUG`, `SEED_ADMIN_USERNAME`), `worker/.env.example`, `infra/evolution/.env.example`, `infra/evolution/README.md`; every `process.env` key documented
  - Evidence: `rg -o "process\.env\.[A-Z_]+" apps worker scripts supabase` cross-checked
- [ ] 16.3 `docs/data-model.md` (username, areas, `area_members`, `citizen_areas`, line `area_id`, secret hashes, heartbeats, config events, traits removed), `docs/architecture.md` §7 hosting decision
  - Evidence: diff in report
- [ ] 16.4 Root `ARCHITECTURE_SDD.md` (English): integrated monorepo, username login mapping, webhook → jobs → worker → Evolution flow, area RLS, panel routes, SQL functions + error codes, Zod contracts (no LLM boundary), fail-closed rules, deployment topology
  - Evidence: headings + "Updated for inspectoria-production-panel"
- [ ] 16.5 Root `STUDENT_DECISION_LOG.md` (Spanish): mapa de flujo de datos; por qué gana la foundation en el merge; por qué se editan migraciones no aplicadas; por qué se borran las columnas de rasgos; por qué hash del secreto; por qué usuario + email sintético `.invalid`; por qué texto plano y no botones; aviso de privacidad al final; `dry_run` como freno de emergencia y allowlist dormida; panel como observabilidad; control de salida (Zod en Evolution y acciones); glosario (área, línea, worker, heartbeat, dry run, allowlist, Baileys, pooler)
  - Evidence: sections present
- [ ] 16.6 `.planning/REQUIREMENTS.md` traceability (INSP-PET-07 descoped, FND-01 amended), `ROADMAP.md`, `STATE.md`
  - Evidence: diff in report
- [ ] 16.7 Skill mirrors: re-sync `.cursor/skills/**` if any `ai-specs/skills/**` changed
  - Evidence: sync output or "no skill changes"

## 17. Review gates (no archive without all of them)

- [ ] 17.1 `/opsx:verify` (mechanical) — no CRITICAL
  - Evidence: `reports/verify-mechanical.md`
- [ ] 17.2 Acceptance matrix: every WHEN/THEN of the 11 delta specs copied literally with independent evidence (curl, browser, read-only SQL)
  - Evidence: `reports/acceptance-matrix.md`
- [ ] 17.3 Adversarial review in a **new session** (`audit inspectoria-production-panel`), scope includes the absorbed `inspectoria-pet-registry-ux-v2` code and its pending task 5.3; fixes via spec update first (base-standards §7) until PASS / PASS WITH GAPS without Major/Blocker
  - Evidence: `reports/adversarial-review*.md`
- [ ] 17.4 **[HUMAN — STOP]** Human OK for archive
  - Evidence: quoted approval in `reports/acceptance-matrix.md`
- [ ] 17.5 `/opsx:archive`: sync the 11 delta specs into `openspec/specs/` (ux-v2 deltas only through this change), move to `openspec/changes/archive/YYYY-MM-DD-inspectoria-production-panel/`, open the pull request to `main`
  - Evidence: archive path; PR link
