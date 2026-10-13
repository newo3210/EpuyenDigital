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

## 7.3 Vision removal (D17)

Deleted: `worker/src/jobs/analyze-traits.ts`, `worker/src/infrastructure/llm/vision-client.ts` (+ test), `packages/shared/src/contracts/vision-traits.ts`.
Removed: the job type from `jobPayloadSchema` and the handler registry, the enqueue after registration completion, `JobContext.vision`, and the store port methods `listAnimalPhotoPaths` / `readStorage` / `updateAnimalTraits`. The Supabase implementation of the last one still wrote `distinctive_traits` / `traits_status`, columns the D2 migration already dropped, so completing a registration would have failed at runtime. No i18n copy for traits existed (`rg -i rasgos` → none).
Regression tests: shared `jobPayloadSchema.options` = exactly `download_media | process_inbound | send_outbound`; worker `jobHandlers` keys = the same three.

```
rg -n "analyze_traits|vision|traits" worker packages apps -g '!**/archive/**' -g '!**/.next/**' -g '!*.tsbuildinfo' -g '!**/node_modules/**'  → exit 1 (no matches)
 Test Files  58 passed (58)   Tests  616 passed (616)
 typecheck 0; lint 0
```
