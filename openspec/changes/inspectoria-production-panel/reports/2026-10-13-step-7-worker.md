# Step 7 — Worker fixes (TDD)

Date: 2026-10-13.

## 7.1 Failing — `worker/src/infrastructure/env.test.ts`

```
 Test Files  1 failed (1)
      Tests  12 failed (12)
```
Cases: complete env + defaults (`WORKER_ID` = host name, poll 1000, heartbeat 30000, state poll 60000, bot enabled), coercion, each of the 4 required variables missing → named alone (`it.each`), empty values missing, invalid URL named, removed variables (`SEND_MODE`, `ALLOWLIST_PHONES`, `WEBHOOK_SECRET`, `INSPECTORIA_DISPLAY_PHONE`, `EVOLUTION_INSTANCE`, `LLM_VISION_*`) absent from the schema shape and ignored at parse, boot prints names only and exits 1.

## 7.2 Implementation — green

- `worker/src/infrastructure/env.ts`: `workerEnvSchema`, `parseWorkerEnv`, `WorkerEnvError`, `loadWorkerEnvOrExit` (injectable IO).
- `worker/src/index.ts`: boots via `loadWorkerEnvOrExit()`; no env send mode (interim `dry_run` fallback constant in `JobContext` until 7.11 removes the field).
- Root scripts `worker:dev` (`tsx watch --env-file=worker/.env.local …`) and `worker:start`; `worker/.env.example` (no secrets, documents host vs compose `EVOLUTION_BASE_URL`).

```
 Test Files  1 passed (1)   Tests  12 passed (12)
 worker project: 6 files / 34 tests; worker typecheck 0; lint 0
```
Real boot check: `npx tsx worker/src/index.ts` with no env → `Missing or invalid worker environment variables: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, EVOLUTION_BASE_URL, EVOLUTION_API_KEY`, exit 1. `npm run worker:start` without `worker/.env.local` → Node `worker/.env.local: not found` (exit 9) — expected until the human creates the file.
