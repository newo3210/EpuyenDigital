# Step 15 — Production (Supabase push, bootstrap rehearsal)

Date: 2026-10-14. No secret values in this report.

## 15.1 Cloud variables

Root `.env.local` checked by key name only:

```
SUPABASE_PROJECT_REF = set
SUPABASE_CLOUD_URL = set
SUPABASE_CLOUD_ANON_KEY = set
SUPABASE_CLOUD_SERVICE_ROLE_KEY = set
SUPABASE_CLOUD_DB_PASSWORD = set
```

## 15.3 Dry-run through the pooler (first run)

```
Target: postgresql://postgres.ornqhujsmwjaegjadjar:***@aws-0-ca-central-1.pooler.supabase.com:5432/postgres
DRY RUN: migrations will *not* be pushed to the database.
Connecting to remote database...
{"code":"DbPushMissingLocalError","message":"Remote migration versions not found in local migrations directory." …
 supabase migration repair --status reverted 20261013124411 20261013124500 20261013124511 20261013124518 20261013124546}
```

`npm run db:migrations:prod`: the 19 local versions had no remote counterpart; remote held only `20261013124411`, `…124500`, `…124511`, `…124518`, `…124546` (2026-10-13 12:44–12:45).

## 15.3a Production state and reset

Row counts before the reset (service-role `count: exact, head: true`; `null` = table absent):

```
organizations=1  org_settings=1  whatsapp_lines=1  whatsapp_line_secrets=1  neighborhood_codes=2
citizens=0  animals=0  animal_photos=0  registration_sessions=0  messages=0  jobs=0
profiles=null  areas=null  area_members=null  error_logs=null  worker_heartbeats=null  bot_config_events=null
auth users=0
```

Interpretation: the five remote versions are the pre-reconciliation pet-registry migrations plus their seed (one line with a **plaintext** webhook secret), applied by a cloud agent; no foundation tables, no users, no citizen data. Design D13 amended, task 15.3a added (base-standards §7) before acting.

Human OK (2026-10-14, AskQuestion "Producción no está vacía: necesito tu OK"): **"Sí, autorizo resetear la base de producción"**.

```
npm run db:reset:prod -- --yes
Target: postgresql://postgres.ornqhujsmwjaegjadjar:***@aws-0-ca-central-1.pooler.supabase.com:5432/postgres
Do you want to reset the remote database? [y/N] y
Resetting remote database...
Applying migration 20260930000100_foundation.sql...
… (19 migrations, in order) …
Applying migration 20261013000600_registration_area_wiring.sql...
{"target":"remote","version":"","message":"Reset remote database."}
```

## 15.3 (re-run) / 15.4 Push and history

```
npm run db:migrations:prod   → 19 rows, local = remote for every version (20260930000100 … 20261013000600)
npm run db:push:prod -- --dry-run
{"upToDate":true,"dryRun":true,"migrations":[],"seeds":[],"roles":[],"message":"Remote database is up to date."}
```

The reset applied the full history, so the push itself has nothing left to apply.

Post-reset probe: `organizations / profiles / areas / org_settings / whatsapp_lines / whatsapp_line_secrets / citizens / animals / worker_heartbeats / bot_config_events / error_logs` all `rows=0`; buckets `avatars:public, animal-media:private`.

## 12.5 evidence (local dry-run through the same wrapper)

```
SUPABASE_PUSH_DB_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres npm run db:push:prod -- --dry-run
Target: postgresql://postgres:***@127.0.0.1:54322/postgres
{"upToDate":true,"dryRun":true,… "message":"Local database is up to date."}
```

## 15.5 Bootstrap rehearsal on the local stack

Local DB reset **without seed** (`npm run db:reset -- --no-seed`) to mimic the empty project; `BOOTSTRAP_SUPABASE_URL=http://127.0.0.1:54321`, local service key, admin credentials from the shell env (password random, never printed).

```
--- guard (BOOTSTRAP_CONFIRM_PROJECT_REF = production ref, target = local) ---
Target project: local (http://127.0.0.1:54321)
WRONG_PROJECT_REF: the confirmation does not match the target project
exit=1
counts before:       organizations=0 areas=0 whatsapp_lines=0 whatsapp_line_secrets=0 org_settings=0 profiles=0 area_members=0 auth_users=0
--- run 1 ---
Bootstrap OK - admin "admin".
Applied: create_organization, create_area, create_line, create_settings, create_line_secret, create_admin_user, create_admin_profile, ensure_membership.
Webhook secret (shown ONCE …): <secret-43-chars>
counts after run 1:  organizations=1 areas=1 whatsapp_lines=1 whatsapp_line_secrets=1 org_settings=1 profiles=1 area_members=1 send_mode=production allowlist=0 auth_users=1
--- run 2 ---
Bootstrap OK - admin "admin".
No changes: everything already existed.
counts after run 2:  identical to run 1
```

Extra checks: `send_mode` set to `dry_run`, bootstrap re-run → `No changes`, `send_mode after rerun = dry_run` (kill switch preserved; restored to `production` afterwards). `signInWithPassword(admin@users.epuyen.invalid)` with the anon key → ok; own profile `{"username":"admin","role":"admin","is_active":true}`.

## 15.2 Cloud auth hardening

Human changed the dashboard settings (AskQuestion: «Sí, ya están los 3 cambios»). `GET /auth/v1/settings` (anon key) before → after:

```
disable_signup      False → True
external.email      True  → True
mailer_autoconfirm  False → True   (confirmations off)
```

`minimum_password_length` is not exposed by that endpoint; set to 10 by the human (confirmed in the same answer).

## 15.6 Production bootstrap

Human decision (AskQuestion): «Usuario `admin` / nombre 'Administrador Municipal' — lo corrés vos con contraseña aleatoria en archivo». The agent ran `npm run bootstrap:prod` with `BOOTSTRAP_CONFIRM_PROJECT_REF`, `BOOTSTRAP_ADMIN_*` from the shell env (password random, never printed); the whole output went to a file outside the repo and OneDrive that the human opened in Notepad to copy the password and the webhook secret. Only non-secret lines were read back:

```
Target project: ornqhujsmwjaegjadjar (https://ornqhujsmwjaegjadjar.supabase.co)
Bootstrap OK - admin "admin".
Applied: create_organization, create_area, create_line, create_settings, create_line_secret, create_admin_user, create_admin_profile, ensure_membership.
```

Counts (service role, `HEAD count=exact`): `organizations=1 areas=1 whatsapp_lines=1 whatsapp_line_secrets=1 org_settings=1 profiles=1 area_members=1 citizens=0 animals=0 messages=0 jobs=0`; `send_mode=production`, allowlist 0; line `inspectoria` `unknown`; profile `admin admin active=True`.

## 15.7 Vercel link

Human approved the CLI device login (`vercel login`, account `bosquegracias-5646`). The Vercel MCP lists projects but returns 403 for project reads/writes on scope `bosquegracias-projects`, so the CLI was used.

```
vercel link --yes --project epuyendigital --scope bosquegracias-projects
✓ Linked          bosquegracias-projects/epuyendigital
```

`vercel link` appended `VERCEL_OIDC_TOKEN` to root `.env.local` (other keys intact) and `.vercel` + `.env*` to `.gitignore`; the `.gitignore` edit was reverted (`.vercel/` already ignored; `.env*` would hide new `.env.example` files).

Settings found: root `.`, framework `Other`. Patched per D15 (`vercel api PATCH /v9/projects/epuyendigital`):

```
rootDirectory                   : apps/web
framework                       : nextjs
installCommand                  : cd ../.. && npm ci
buildCommand                    : cd ../.. && npm run build -w @epuyen/web
outputDirectory                 : (default)
nodeVersion                     : 24.x
sourceFilesOutsideRootDirectory : True
```

## 15.8 Environment variables (Production only)

Created one by one with `vercel api POST /v10/projects/epuyendigital/env` from a temp JSON file built from `.env.local` and deleted right after (values never printed). `vercel env ls`:

```
AUTH_ORG_SLUG                  Config   Production
SUPABASE_SERVICE_ROLE_KEY      Secret   Production   (type sensitive)
NEXT_PUBLIC_SUPABASE_ANON_KEY  Config   Production
NEXT_PUBLIC_SUPABASE_URL       Config   Production
```

No Preview or Development entries.

## 15.9 Deploy

`vercel deploy --prod` from the repo root (project not Git-connected, push deferred — design D15 amendment). Two failed builds before the good one:

1. `Module not found: Can't resolve '@/infrastructure/supabase/...'` — the first `.vercelignore` had an unanchored `supabase` pattern; fixed by anchoring repo-root folders with `/`.
2. `@tailwindcss/oxide`: `Cannot find native binding` (npm optional-deps bug, npm/cli#4828) — `package-lock.json` only held `oxide-win32-x64-msvc`. Re-resolved the `@tailwindcss/postcss` subtree: the diff only adds the 11 other `@tailwindcss/oxide-*` 4.3.3 platform entries.

```
Production      https://epuyendigital-2ox9c7ehm-bosquegracias-projects.vercel.app
✓ Compiled successfully … ✓ Generating static pages (16/16)
▲ Aliased         https://epuyendigital.vercel.app      readyState READY
```

Probes:

```
200 https://epuyendigital.vercel.app/api/health  {"ok":true,"service":"epuyen-web",…}
200 https://epuyendigital.vercel.app/login
404 POST /api/webhooks/evolution (before bootstrap: no line `inspectoria` yet)
401 https://epuyendigital-2ox9c7ehm-….vercel.app/api/health  (deployment URLs behind Vercel Authentication; the production alias is public)
```

Preview deployments sit behind Vercel Authentication and have no Supabase env, so the "Preview webhook returns 503" check is superseded by the 401 from Vercel's protection. Admin username login on production is left to the human (15.14), so the production password never enters the agent session.

## 15.11 Worker on the PC → production

After the Windows reboot the Podman VM has internet again (`curl https://web.whatsapp.com` → 200) and no `54xxx` port exclusions. `worker/.env.local` rewritten from root `.env.local` + `infra/evolution/.env` (keys only checked: `SUPABASE_URL` host `ornqhujsmwjaegjadjar.supabase.co`, others `set`). `evolution:up` kept the old worker container (`podman-compose` does not recreate on env-file changes); `up -d --force-recreate --no-deps epuyen-worker` fixed it:

```
{"msg":"worker_started","workerId":"pc-inspectoria","version":"0.0.0","sendModes":{"ae8e4e16-…":"production"}}
```

## 15.12 Pairing and webhook

The Evolution instance `inspectoria` (created during 13.2, `groupsIgnore: true`) was paired by the human with +5492944216586 through a local self-refreshing QR page (QR written to a temp folder, no API key in the page). State `open`. Webhook set by the agent with the secret read from the bootstrap output file (not printed):

```
Webhook set for instance "inspectoria":
url: https://epuyendigital.vercel.app/api/webhooks/evolution
enabled: true
events: MESSAGES_UPSERT, CONNECTION_UPDATE
byEvents: false
base64: false
headers: x-webhook-secret: ***
```

## 15.13 Smoke test

```
Smoke test - https://epuyendigital.vercel.app
PASS  health                           HTTP 200
PASS  webhook_rejects_without_secret   HTTP 401
PASS  worker_heartbeat                 30 s ago
PASS  whatsapp_connection              connected
PASS  send_mode                        production
exit: 0
```
