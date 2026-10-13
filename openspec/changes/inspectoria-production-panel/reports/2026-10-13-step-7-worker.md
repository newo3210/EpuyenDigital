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

## 7.4 Failing — `worker/src/infrastructure/evolution/client.test.ts`

Injectable `fetch` (third constructor argument) + 6.1 fixtures (`worker/src/test/fixtures/evolution/`, loader `worker/src/test/evolution-fixtures.ts`). `errors.ts` (`EvolutionError { code, status }`) created first so the red is per assertion, not "module not found".
Cases: `sendText` body `{ number, text }` + `apikey` header + `key.id`; legacy `buttons` never reach `sendButtons` nor the body; 400 (not on WhatsApp, validation), 500 (disconnected), 404 → `EVOLUTION_HTTP_<status>` with no phone/body text in the message; success without `key.id` → `EVOLUTION_BAD_RESPONSE`; network → `EVOLUTION_NETWORK`; `sendImage` base64 PNG via `sendMedia`; `downloadMedia({ instance, media: { key, message } })` → `POST /chat/getBase64FromMediaMessage/{i}` `{ message: { key, message }, convertToMp4: false }` (indexed `mediaKey` passed through), bytes decoded, no call outside `EVOLUTION_BASE_URL`; 400/404 redacted; empty `base64` → bad response; `getConnectionState` open/connecting/close/other/missing/garbage/404/network → `connected|connecting|disconnected|unknown`.

```
 Test Files  1 failed (1)
      Tests  24 failed (24)
```
(current client ignores the injected fetch, fetches the CDN URL argument, throws plain `Error`s and has no `getConnectionState`).

## 7.5 Implementation — green

- `worker/src/infrastructure/evolution/schemas.ts`: message key / media ref schemas, `mediaRefFromRaw(raw)` (reads `raw.data.{key,message}` stored by the webhook), response schemas (`key.id`, `base64` + `mimetype`, `instance.state`), `mapConnectionState`.
- `worker/src/infrastructure/evolution/errors.ts`: `EvolutionError { code: EVOLUTION_HTTP_<status> | EVOLUTION_NETWORK | EVOLUTION_BAD_RESPONSE, status }`; the message is the code only (response bodies can contain phone numbers).
- `worker/src/infrastructure/evolution/client.ts`: `sendText` (`{ number, text }` only), `sendImage`, `downloadMedia({ instance, media })` via `getBase64FromMediaMessage`, `getConnectionState` (never throws → `unknown`); injectable `fetch`.
- Buttons removed: `send_outbound` job schema and `outboundTextSchema` lose `buttons` (legacy keys are stripped by Zod); `renderEffect` returns `{ text, sendMedia? }`; process-inbound / send-outbound no longer pass buttons.
- Numbered menus: menu lines are `N. Label` (D8), new `RETURNING_MENU_LINES` used by `returning.greeting`; `normalizeChoice` accepts `"2."` and an echoed line such as `"1. Perro"`.
- Extra failing tests before the change (same red step): `menus.test.ts` (format), `inspectoria-contracts.test.ts` (no `buttons`), `worker/src/features/registration/effects.test.ts` (no `buttons`, numbered text) → `Tests 4 failed | 10 passed (14)`.
- **Scope note:** the client signature change forces a minimal `download-media.ts` change (media ref from `messages.raw` + line instance instead of `payload.mediaUrl`; `MessageRow.mediaRef`). MIME sniffing, size limit, storage path, contract change (`mediaUrl` → `areaId`) and failure re-prompt remain in 7.6/7.7.

```
 Test Files  61 passed (61)   Tests  651 passed (651)
 typecheck 0; lint 0
 rg -n "sendButtons" worker packages → exit 1 (no matches)
```
