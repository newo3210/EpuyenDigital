## MODIFIED Requirements

### Requirement: One-command local stack
The repository SHALL provide npm scripts that start the local Supabase stack, the web app, the worker, and the Evolution API stack on a Windows machine with Podman (no Docker), documented in the root README.

#### Scenario: Fresh start
- **WHEN** a developer with Node >= 20 and a running Podman machine runs `npm install`, `npm run db:start`, and `npm run dev`
- **THEN** Supabase services respond locally and the web app serves the login page at `http://localhost:3000/login`

#### Scenario: Worker and Evolution locally
- **WHEN** the developer fills `worker/.env.local` and `infra/evolution/.env` and runs `npm run evolution:up` and `npm run worker:dev`
- **THEN** Evolution answers on `http://127.0.0.1:8080` only, the worker writes a heartbeat to the local database, and the Bot page shows worker `activo`

#### Scenario: Supabase CLI cannot run on Podman
- **WHEN** `npm run db:start` fails because the container runtime is incompatible
- **THEN** the README documents the fallback: pointing `.env.local` to a dedicated Supabase cloud project for development and applying migrations with `npm run db:push`

### Requirement: Reproducible database
The database schema SHALL be defined only by versioned migrations and seeds, so that a reset produces an identical state. The local SQL seed SHALL create the Inspectoría area, line `inspectoria` with a development-only webhook secret hash, and `org_settings` in `dry_run` with an empty allowlist (local default stays safe; production is bootstrapped in `production`).

#### Scenario: Reset and seed
- **WHEN** a developer runs `npm run db:reset` followed by `npm run db:seed`
- **THEN** all migrations apply without errors, the organization "Municipalidad de Epuyén" exists with the Inspectoría area and line, and one admin profile exists with the username from `SEED_ADMIN_USERNAME` (synthetic auth email), can log in with `SEED_ADMIN_PASSWORD`, and is a member of Inspectoría

#### Scenario: Seed is idempotent
- **WHEN** `npm run db:seed` runs twice
- **THEN** no duplicate organization, area, line, membership, or admin is created and the command exits successfully

### Requirement: Documented environment variables
Every environment variable used by the code SHALL be listed with a description in `.env.example` (web + scripts), `worker/.env.example` (worker), or `infra/evolution/.env.example` (Evolution stack), and each process SHALL fail fast with a clear message when a required variable is missing.

#### Scenario: Missing variable
- **WHEN** the web app starts without `NEXT_PUBLIC_SUPABASE_URL`
- **THEN** startup fails with an error naming the missing variable

#### Scenario: Worker variable documented
- **WHEN** a reviewer greps the worker source for `process.env` keys
- **THEN** every key appears in `worker/.env.example`

### Requirement: Quality scripts
The repository SHALL expose `npm run typecheck`, `npm run lint`, `npm run test` (Vitest, projects `web`, `shared`, `worker`), and `npm run test:db` (SQL tests) from the root.

#### Scenario: Clean checkout passes checks
- **WHEN** a developer runs the four quality scripts on a clean checkout with the local stack running
- **THEN** all four exit with code 0 and the worker tests are included in the Vitest run
