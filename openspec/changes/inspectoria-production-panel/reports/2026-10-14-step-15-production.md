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
