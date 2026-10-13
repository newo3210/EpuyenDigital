## ADDED Requirements

### Requirement: Fail-closed web configuration
In any deployed environment the web app SHALL NOT use in-memory stores. If the webhook handler lacks `NEXT_PUBLIC_SUPABASE_URL` or `SUPABASE_SERVICE_ROLE_KEY`, it SHALL return HTTP 503 `SERVICE_MISCONFIGURED`, persist nothing, and report a redacted error through the foundation error pipeline. In-memory stores SHALL exist only in test code.

#### Scenario: Missing service role key on Vercel
- **WHEN** a deployment has no `SUPABASE_SERVICE_ROLE_KEY` (e.g. a Preview) and Evolution posts a message
- **THEN** the webhook returns 503 `SERVICE_MISCONFIGURED`

#### Scenario: No memory store in the build
- **WHEN** the production bundle is inspected
- **THEN** no module named `memory-*-store` is imported by non-test code

### Requirement: Fail-closed worker configuration
The worker SHALL load its environment from `worker/.env.local` (or the container env file), validate it with Zod at startup, and exit with code 1 naming every missing variable when `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `EVOLUTION_BASE_URL`, or `EVOLUTION_API_KEY` is missing. Env variables `SEND_MODE`, `ALLOWLIST_PHONES`, `WEBHOOK_SECRET`, and `LLM_VISION_*` SHALL NOT exist.

#### Scenario: Worker without Evolution key
- **WHEN** the worker starts without `EVOLUTION_API_KEY`
- **THEN** it exits with code 1 and the message names `EVOLUTION_API_KEY`

#### Scenario: Env file loaded
- **WHEN** `npm run worker:start` runs with a filled `worker/.env.local`
- **THEN** the worker starts, writes a heartbeat, and logs `worker_started` with the effective send mode read from the database

### Requirement: Single migration history for an empty database
`supabase db reset` on an empty database SHALL apply every migration in order without errors, and every pgTAP test SHALL pass, before any migration is pushed to the cloud. The same history SHALL be pushed to the production project through the session pooler.

#### Scenario: Local reset from zero
- **WHEN** a developer runs `npm run db:reset` and `npm run test:db`
- **THEN** all migrations apply and all SQL tests pass

#### Scenario: Cloud push
- **WHEN** the operator runs the documented `db push` against `aws-0-ca-central-1.pooler.supabase.com:5432` with user `postgres.<ref>`
- **THEN** `supabase migration list` shows local and remote histories identical

### Requirement: Idempotent production bootstrap
`npm run bootstrap:prod` SHALL upsert: organization `epuyen` (timezone `America/Argentina/Buenos_Aires`), area `inspectoria`, line `inspectoria` (`+5492944216586`, area Inspectoría), `org_settings` with `send_mode = production` and an empty allowlist, and the first admin (auth user with synthetic email from `usernameToAuthEmail`, `email_confirm = true`, profile with role `admin` and that username, Inspectoría membership as lead). The admin username, full name, and password SHALL be read from process env if present, otherwise prompted interactively (password hidden); the script SHALL never write them to any file or log. It SHALL generate a webhook secret only if the line has none, store its hash, and print the plaintext once. Re-running SHALL change nothing (an existing `org_settings` row keeps its current send mode) and print no secret. It SHALL refuse to run unless `BOOTSTRAP_CONFIRM_PROJECT_REF` equals the target project ref.

#### Scenario: First run
- **WHEN** the bootstrap runs against the empty migrated production project
- **THEN** all rows exist, `send_mode` is `production`, the admin can log in with the chosen username, and the plaintext webhook secret is printed once

#### Scenario: Second run
- **WHEN** the bootstrap runs again
- **THEN** row counts and send mode are unchanged and no secret is printed

#### Scenario: Wrong project guard
- **WHEN** `BOOTSTRAP_CONFIRM_PROJECT_REF` does not match the URL's project ref
- **THEN** the script exits with code 1 before any write

### Requirement: Deployment topology and runbook
The repository SHALL document in `docs/runbooks/production-inspectoria.md` (es-AR allowed) the exact steps for: Supabase cloud auth hardening (signup off, email confirmations off, password minimum 10), migration push via pooler, bootstrap, linking the **existing** Vercel project (`npx vercel link`, root `apps/web`, env vars scoped to Production only, Preview without Supabase env), Evolution API + worker as Podman containers on the PC (`infra/evolution`, port bound to 127.0.0.1, Windows "never sleep", auto-start via Task Scheduler), QR pairing, setting the instance webhook to `https://<vercel-domain>/api/webhooks/evolution` with header `x-webhook-secret`, secret rotation, the `dry_run` kill switch, resetting an operator password in the Supabase dashboard, and rollback.

#### Scenario: Someone follows the runbook
- **WHEN** a person with the listed credentials follows the runbook top to bottom on a clean PC
- **THEN** the Bot page shows worker `activo`, WhatsApp `conectado`, send mode `production`, and a recent accepted webhook

### Requirement: Production smoke test
A scripted smoke test (`npm run smoke:prod`) SHALL check `GET /api/health` on Vercel, that the webhook rejects a request without secret (401), that the worker heartbeat is fresh, that the line connection state is `open`, and that `send_mode` is `production`; a manual registration from any phone SHALL then complete in `production` mode with a municipal ID, a stored photo, and be visible in the panel.

#### Scenario: Smoke passes
- **WHEN** the stack is deployed and paired
- **THEN** `npm run smoke:prod` exits 0 and the manual registration appears in Registros with its photo and the thread shows `sent` replies
