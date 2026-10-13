## Why

Two lines of work branched from `main` (787b935) and never met: the **foundation** (panel, Supabase Auth, roles, org RLS, error logs) and the **Inspectoría pet-registry bot** (webhook, worker, shared registration domain), which a cloud agent built without the foundation. Neither can run in production alone: the bot recreates `organizations`, its tables have RLS with zero policies (operators see nothing), it has three blockers for a real end-to-end run (encrypted WhatsApp media, buttons that Baileys does not render, configuration that silently falls back to memory/env), and there is no production bootstrap. The product owner wants to go **live in production now**, open to every citizen, with the real Inspectoría number (`+5492944216586`) and the **panel as the only observability surface** (no log reading).

## Roadmap coverage

- **Phase 1 — Fundación:** FND-04 (areas, minimal: create/list/activate), FND-05 (operator ↔ area membership), FND-06 (area-level RLS on every Inspectoría table), FND-02 (partial: admin creates an operator with **username**, role, and initial password), FND-01 (amended: operators sign in with username + password). FND-03 (edit role / deactivate / reset password) and Q-3 (last-admin protection) stay in `areas-operators-admin`.
- **Phase 2 — Canal WhatsApp (partial, Inspectoría line only):** WA-02 (partial: line connection state visible), WA-03, WA-04, WA-05 (images only), WA-09 (fromMe persisted as outbound echo), WA-11 (partial: emergency switch `production` ↔ `dry_run` in the panel), WA-12.
- **Phase 2.1 — Inspectoría (INSERTED):** INSP-PET-01, 03, 04, 05, 06, 08 fixed for a real run; INSP-PET-02 becomes an informative privacy notice at the end of the conversation; INSP-PET-07 is **descoped to photo storage only** (vision traits removed, see Human decisions #6).
- **Phase 7 — Operación (partial):** OPS-04 (deployment runbook for Supabase cloud + Vercel + PC stack).

## What Changes

1. **Integration (no new behavior):** merge `origin/cursor/inspectoria-pet-registry-ux-v2-4cd2` into this branch. The webhook route moves into the foundation `apps/web` with its layering; `worker/` and the registration domain in `packages/shared` join the foundation workspaces and tooling (Vitest projects, ESLint, TS-source package exports). Duplicates are resolved in favor of the foundation (redaction, env parsing, seed) as listed in design D1.
2. **One clean migration history for an empty production DB:** the Inspectoría core migration extends the foundation `organizations` instead of recreating it, stops redefining `set_updated_at()`, and drops the unused vision columns. New migrations add usernames, areas, area membership, area columns, RLS policies, storage policies, panel functions, and observability columns. Everything is proven with pgTAP on a local reset **before** any cloud push.
3. **Username login:** operators sign in with **username + password**; the server maps the username to a synthetic non-deliverable Supabase Auth email (`<username>@users.<org-slug>.invalid`). No real emails, no confirmation emails, no password reset by email.
4. **Areas and operators (minimum):** `areas`, `area_members`, `citizen_areas`; each WhatsApp line belongs to an area; the Inspectoría area owns line `inspectoria`; admins manage areas, memberships, and create operators (username + initial password).
5. **Area panel pages** (`/areas/[areaSlug]/…`): **Conversations** (per-citizen thread, inbound/outbound, delivery status `sent | simulated | blocked | failed`), **Registrations** (citizens + animals, municipal ID `EPU-YYYY-SEQ5`, photos through short-lived signed URLs), **Bot** (worker heartbeat, WhatsApp connection, last webhook, sessions per step and stuck sessions, failed jobs with redacted error, retry job, reset session, admin-only emergency switch `production` ↔ `dry_run`, webhook secret rotation). This replaces SQL editing.
6. **Bot fixes (TDD):** photos fetched decrypted from Evolution (`POST /chat/getBase64FromMediaMessage/{instance}`), stored privately and linked in `animal_photos`; outbound always plain text (numbered menus); permanent send failure recorded as `failed`; permanent media failure re-prompts the citizen; `org_settings` is the only source of send mode (env `SEND_MODE` removed); webhook secret stored as SHA-256 hash with a rotation grace window; web and worker **fail closed** when required configuration is missing; worker loads its env file; the vision/traits feature is removed (job, client, env, columns, UI).
7. **Production bootstrap + runbook:** idempotent `npm run bootstrap:prod` (org, Inspectoría area, line, hashed webhook secret printed once, `org_settings` with `send_mode = production` and empty allowlist, first admin from a username/password typed at run time + membership); migrations pushed through the Supabase pooler; **link to the existing Vercel project** (panel + webhook, env vars in Vercel Production only); Evolution API + worker as Podman containers on the user's PC; QR pairing; instance webhook with `x-webhook-secret`; smoke test directly in `production` mode.

## Recommendation on `inspectoria-pet-registry-ux-v2`

**Absorb it.** Its code is already on the merge source and is exercised by every fix here; its delta specs were never synced to main specs; its only pending task is the adversarial review (5.3). This change carries its deltas (copied into `specs/pet-registration-conversation` and `specs/animal-registry`, then amended), and this change's independent adversarial review explicitly covers the ux-v2 scope. On merge, the ux-v2 folder is moved to `openspec/changes/archive/2026-10-13-inspectoria-pet-registry-ux-v2-absorbed/` with `status: absorbed` and **no separate spec sync** (sync happens once, at this change's archive).

## Capabilities

### New Capabilities
- `areas-membership`: areas, operator ↔ area membership, line → area, citizen ↔ area visibility link, area RLS helpers, minimal admin management (areas, memberships, create operator by username).
- `area-conversations-panel`: per-area list of citizen threads and thread view with delivery status.
- `area-registrations-panel`: per-area citizens and animals, municipal IDs, signed-URL photos.
- `bot-operations-panel`: worker/WhatsApp/webhook health, sessions and failed jobs, retry/reset actions, emergency send-mode switch, webhook secret rotation, append-only config events.
- `production-deployment`: fail-closed configuration, worker env loading, idempotent production bootstrap, pooler migration push, existing Vercel project + PC stack runbook, smoke test.

### Modified Capabilities
- `operator-auth`: sign-in with username + password (synthetic email mapping); operator usernames.
- `inspectoria-whatsapp-channel`: hashed secret + rotation grace; fail closed on missing server config; line/area tagging and webhook health stamps; decrypted media download; plain-text outbound; failed sends recorded; send mode from DB only.
- `pet-registration-conversation`: absorbs ux-v2 (no consent gate, no barrio, optional GPS with help image, multi-photo finish, rabies `No sé`); numbered plain-text menus instead of interactive buttons; informative privacy notice at the end; photo-pending completion and media-failure re-prompt.
- `animal-registry`: absorbs ux-v2 (nullable GPS, `EPU` prefix, rabies `unknown`); vision traits removed; area-scoped photo paths and signed-URL access.
- `org-tenancy`: `organizations` gains `timezone` + `updated_at`; isolation extended to area level; least-privilege grants extended to the new tables and column-level grants on raw/payload columns.
- `local-dev-environment`: worker and Evolution are part of the documented local stack; quality scripts cover the worker workspace; seed admin by username; `.env.example` files for root, worker, and Evolution.

## Human decisions (2026-10-13, plan approved)

| # | Topic | Decision |
|---|---|---|
| 1 | Privacy (Ley 25.326) | Informative notice **at the end** (in/after the final confirmation message); no acceptance step; no legal sign-off required for this change |
| 2 | Vercel | Project **already exists**; tasks link to it (`npx vercel link`, user logs in); project name confirmed by the user at deploy time |
| 3 | PC uptime | Accepted: Windows "never sleep" + Podman/containers auto-start via Task Scheduler |
| 4 | WhatsApp / Baileys ban risk | Accepted; **no allowlist**: bot open to everyone from day one |
| 5 | Service role key | Vercel Production scope + `worker/.env.local`; user pastes `SUPABASE_CLOUD_SERVICE_ROLE_KEY` into `.env.local` themselves; rotate after the pilot |
| 6 | Vision provider | **Not needed**: traits feature removed entirely; photos are only received, decrypted, stored, linked, and shown |
| 7 | Send mode | Bootstrap sets `production` with empty allowlist; panel keeps `dry_run` as emergency kill switch; allowlist stays in DB/guard but is not editable from the panel |
| 8 | Login | Username + password only (no real emails) |
| 9 | Preview deploys | Fail closed; no production DB access |

## Impact

- **Code:** `apps/web` (webhook route + features/infrastructure, login form/contract, new panel pages, admin pages, nav), `worker/**` (vision client and `analyze_traits` deleted), `packages/shared/**` (registration domain, contracts, i18n), `supabase/migrations/**`, `supabase/tests/**`, `supabase/seed*`, `scripts/**`, `infra/evolution/**` (+ worker container), root config.
- **Data:** production Supabase project `ornqhujsmwjaegjadjar` (empty) receives the full history once. Any local DB built from the 2026-10-12 migrations must be reset (`npm run db:reset`). Local admin is re-seeded by username.
- **External systems:** existing Vercel project, Evolution API on the user's PC, WhatsApp number `+5492944216586` paired through Baileys, open to the public in `production` mode.
- **Docs:** root `ARCHITECTURE_SDD.md` + `STUDENT_DECISION_LOG.md`, `README.md`, `docs/data-model.md`, new `docs/runbooks/production-inspectoria.md`, `.planning/{ROADMAP,REQUIREMENTS,STATE}.md`.

## Out of scope

Vision / AI traits; allowlist editing in the panel; triage queue / claim / delegation (Phase 3); editing citizens or animals from the panel (Phase 4); operator role edit / deactivation / password reset and last-admin protection (`areas-operators-admin` — until then an admin resets a password in the Supabase dashboard, documented in the runbook); outbound from the panel (WA-08); delivered/read receipts (WA-10); audio/video/document media; multiple lines; LLM chatbot (Phase 6); CI (OPS-03); backups automation (OPS-05); reverse geocoding of barrio.

## Remaining risks (accepted by the human)

Baileys ban of the municipal number; bot down whenever the PC/Podman is down (visible in the panel); service role key on a personal PC; Vercel Hobby terms if the existing project is on Hobby; citizen PII and photos in a public-facing pilot with only an informative notice.
