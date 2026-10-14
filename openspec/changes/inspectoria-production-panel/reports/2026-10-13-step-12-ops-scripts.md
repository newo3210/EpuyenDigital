# Step 12 — Ops scripts (12.4–12.8)

Date: 2026-10-14. New Vitest project `scripts` (`scripts/vitest.config.ts`, added to the root `vitest.config.ts`) and `tsc -p scripts` in the root `typecheck`.

## 12.4 Production bootstrap

Failing first: `scripts/bootstrap/plan.test.ts` → `Test Files 1 failed` (module `./plan` missing). Then green: `Tests 25 passed (25)`.

Covered: project guard (`<ref>.supabase.co` → ref, `127.0.0.1`/`localhost` → `local`, mismatch → `WRONG_PROJECT_REF`, unknown host → `UNKNOWN_PROJECT_URL`); env (`SUPABASE_CLOUD_*` defaults, `BOOTSTRAP_*` overrides, missing names only); plan order on an empty project; idempotent plan (`[]`) on a bootstrapped one; `org_settings` inserted as `production` + empty allowlist **only** when missing, existing `dry_run` / `allowlist` preserved; secret only when the hash is null; profile promotion; lead membership; line in another area → `LINE_AREA_MISMATCH`; profile in another org → `PROFILE_ORG_MISMATCH`; password asked only for a new auth user, full name only for a new profile; credential schema (username pattern, name 2–80, password ≥ 10); secret = 32 bytes base64url, hash = lowercase hex SHA-256; summary prints the secret only when generated and never the password.

Files: `scripts/bootstrap/plan.ts` (pure), `scripts/bootstrap/supabase-io.ts` (reads by natural keys, applies in order, compensating `deleteUser` if the profile insert fails), `scripts/bootstrap/prompt.ts` (visible + hidden raw-mode prompt), `scripts/bootstrap-production.ts`, `npm run bootstrap:prod` (`tsx --env-file=.env.local`). The confirmation ref is read from `BOOTSTRAP_CONFIRM_PROJECT_REF` or typed at a prompt; admin credentials from `BOOTSTRAP_ADMIN_*` or prompts (password hidden, typed twice).

Local rehearsal (two runs, counts unchanged, secret only on the first) is task 15.5.

## 12.5 Pooler push

`scripts/lib/pooler-url.mjs` + `pooler-url.test.mjs` (red: module missing → green `5 passed`): `postgresql://postgres.<ref>:<urlencoded pwd>@aws-0-ca-central-1.pooler.supabase.com:5432/postgres`, host override, errors name `SUPABASE_PROJECT_REF` / `SUPABASE_CLOUD_DB_PASSWORD` only, `redactDbUrl` masks the password.

`scripts/supabase.mjs` subcommands `db:push:prod` and `migration:list:prod` (`npm run db:push:prod [-- --dry-run]`, `npm run db:migrations:prod`): print only the redacted target, run `node node_modules/supabase/dist/supabase.js … --db-url <url>` **without a shell** (the password never reaches `cmd.exe`). `SUPABASE_POOLER_HOST` overrides the host; `SUPABASE_PUSH_DB_URL` overrides the whole URL for a local rehearsal.

Pending: `--dry-run` against the local DB URL (local Supabase blocked, see below).

## 12.6 Evolution webhook setup

`scripts/evolution/webhook-request.ts` + test (red → green `10 passed`): `POST {base}/webhook/set/{instance}` with `apikey`, body per D8 (`enabled`, `url`, `headers.x-webhook-secret`, `byEvents:false`, `base64:false`, `MESSAGES_UPSERT` + `CONNECTION_UPDATE`); URL must be https (plain http only for loopback / RFC 1918 / container host aliases) and end in `/api/webhooks/evolution`; the printed config masks header values and never echoes unknown bodies.

`scripts/evolution-set-webhook.ts`, `npm run evolution:set-webhook`: loads `infra/evolution/.env`, prompts for the URL and the secret (hidden) unless `EVOLUTION_WEBHOOK_URL` / `EVOLUTION_WEBHOOK_SECRET` are set.

## 12.7 Production smoke test

`scripts/smoke/checks.ts` + test (red → green `11 passed`): health 200; webhook without secret exactly 401 (503 = misconfigured, 200 = open); heartbeat < 120 s; line `connected` (Evolution `open`); `send_mode = production`; exit code 1 on any failure; https app URL (http only for localhost).

`scripts/smoke-production.ts`, `npm run smoke:prod`: service-role reads only. The 401 probe posts `{ event, instance: "inspectoria", data: {} }` without secret, which stamps `last_webhook_rejected_at` on the line (expected side effect, visible on the Bot page).

## 12.8 Worker container

- `worker/Containerfile` (`node:24-alpine`, `npm ci` of worker + shared + root tools only, `tsx worker/src/index.ts`, `USER node`), root `.containerignore` (no `.env*` except examples, no `node_modules`, no web sources).
- `infra/evolution/docker-compose.yml`: service `epuyen-worker` (`env_file: ../../worker/.env.local`, `EVOLUTION_BASE_URL=http://evolution-api:8080`, `restart: unless-stopped`, no ports); Evolution gains `DATABASE_SAVE_DATA_NEW_MESSAGE=true`, `WEBHOOK_GLOBAL_ENABLED=false` (D8).
- `npm run evolution:up` / `evolution:down` / `evolution:logs` (`podman compose … --env-file infra/evolution/.env`). Compose provider: `podman-compose 1.6.0` installed with `pip install --user` (its `Scripts` folder must be on `PATH`).
- `podman-compose` cannot build from a repo path containing a space ("no Containerfile … found"), so the compose service only references `image: localhost/epuyen-worker:latest` and the image is built separately with `npm run worker:image` (rebuild after worker changes, then `evolution:up`).

```
podman build -f worker/Containerfile -t localhost/epuyen-worker:latest .
…
STEP 13/13: CMD ["node_modules/.bin/tsx", "worker/src/index.ts"]
Successfully tagged localhost/epuyen-worker:latest

podman run --rm localhost/epuyen-worker:latest
Missing or invalid worker environment variables: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, EVOLUTION_BASE_URL, EVOLUTION_API_KEY
exit=1

find /app -name '.env*' -not -path '*/node_modules/*'   → /app/worker/.env.example only
test -d node_modules/next                               → NO_NEXT
```

## Quality gates

```
npm run typecheck  → 0 (incl. tsc -p scripts)
npm run lint       → 0
npm run test       → Test Files 114 passed (114) / Tests 1079 passed (1079)
```

## Local environment findings (2026-10-14)

1. Windows reserved TCP 54001–54600 (`netsh interface ipv4 show excludedportrange protocol=tcp`), so neither WSL nor any process can listen on 127.0.0.1:54321–54324 → `supabase start` fails with `ECONNREFUSED 127.0.0.1:54322`. Fix needs an elevated shell (`net stop winnat` / `net start winnat`).
2. Rootless Podman `pasta` published ports only on `[::1]` through the WSL relay; `~/.config/containers/containers.conf` inside the Podman machine now sets `pasta_options = ["-4"]`, after which `127.0.0.1:<port>` works for default-network containers.
