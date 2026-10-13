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

## 7.6 Failing — download-media

- `packages/shared/src/media/sniff-image.test.ts`: JPEG / PNG / WebP detected from magic bytes; PDF, GIF, RIFF-WAVE, empty and truncated JPEG → `null`; `imageExtension` (`jpg|png|webp`); `MAX_MEDIA_BYTES = 10 MiB` (same as the `animal-media` bucket limit).
- `inspectoria-contracts.test.ts`: `download_media` requires `areaId`, strips `mediaUrl`.
- `worker/src/jobs/download-media.test.ts`: path `{org}/{area}/{message}.{ext}` with sniffed MIME even when Evolution claims `image/jpeg`; Evolution called with the stored key + content and the line instance; `animal_photos` link when the animal exists; PDF bytes → `failed` at attempt 1 with `UNSUPPORTED_MEDIA`, > 10 MB → `MEDIA_TOO_LARGE`, nothing stored; transient failure → `pending`, no citizen message; last attempt **or** permanent rejection → job `failed`, one `send_outbound` "No pudimos guardar la foto, ¿podés enviarla de nuevo?", session stays `animal_photos` with only that photo removed from `pendingMediaMessageIds` / `pendingMediaKinds`; `process_inbound` enqueues `{ type, messageId, orgId, areaId, kind, sessionId }`.

```
 FAIL packages/shared/src/media/sniff-image.test.ts  Cannot find module './sniff-image'
 Test Files  3 failed (3)
      Tests  11 failed | 7 passed (18)
```

## 7.7 Implementation — green

- `packages/shared/src/media/sniff-image.ts` (pure, exported from the package root): `sniffImageMime`, `imageExtension`, `MAX_MEDIA_BYTES`.
- `download_media` contract: `{ type, messageId, orgId, areaId, kind, sessionId? }` (no `mediaUrl`); `process_inbound` enqueues it for every inbound image with `message.areaId`; `SupabaseWorkerStore.enqueueJob` fills `jobs.area_id` when the payload carries `areaId`. `MessageRow.areaId` mapped from `messages.area_id` (not null).
- `worker/src/jobs/download-media.ts`: Evolution decrypt with `mediaRef` + line instance → size check → sniff → `{org}/{area}/{message}.{ext}` with the sniffed MIME → `messages.storage_path` → `animal_photos` link when the session already has the animal. Missing message / media ref / line, oversize and non-image throw `PermanentJobError`.
- `worker/src/jobs/errors.ts` `PermanentJobError`; consumer: permanent errors are not retried; when a job will not be retried it runs `dispatchFinalFailure` (registry `jobFinalFailureHandlers`). Hook errors are logged as `{ msg: "final_failure_hook_failed", jobId, jobType, code }` and never break the loop.
- `handleDownloadMediaFinalFailure`: under the session lock removes the message from `pendingMediaMessageIds` / `pendingMediaKinds` (only for the job's session), keeps the step, enqueues `animal.photo_failed` ("No pudimos guardar la foto, ¿podés enviarla de nuevo?").
- Existing worker tests used fake bytes (`[1,2,3,4]`) that are now rightly rejected; switched to JPEG/PNG headers (`worker/src/test/image-bytes.ts`) and the new payload shape. No assertions removed.
- Final failure status/`error_code` persistence via `fail_job_final` and backoff are D10 (7.10/7.11); this step uses the existing `markJobFailed(retry=false)`.

```
 Test Files  63 passed (63)   Tests  673 passed (673)
 typecheck 0; lint 0
```

## 7.8 Failing — photo completion (D9) + privacy notice (D19)

- `packages/shared/src/registration/state-machine.test.ts`: photo tests moved from "images received" (`animalPhotoCount`) to **stored** photos (`storedPhotoCount`); new: `Listo` with a pending photo → `animal.photos_saving`, `finishRequested = true`, no completion (also when another photo is already stored); only a pending health card and no animal photo → `photos_required`; menus by number/label accent- and case-insensitive (`2`, `PERRO`, `pequeno`, `NO SE`, `al dia`); `4` re-prompts the numbered species menu; welcome copy without privacy text.
- `packages/shared/src/i18n/es-AR/privacy-notice.test.ts`: v1 notice (Ley 25.326, Municipalidad de Epuyén / Inspectoría, purpose, access / rectification / deletion), informative only, unknown version → latest known text; `completionMessages` = confirmation (animal, citizen, municipal id) + notice in one message when ≤ 1 000 chars, else notice as the next message.
- `worker/src/features/registration/photo-completion.test.ts` (driver `worker/src/test/registration-driver.ts`): stored photo + `Listo` completes and links `{org}/{area}/{message}.jpg`; two stored photos linked; image + immediate `Listo` → "guardando la foto", then the queue alone completes through one `complete_registration` job and exactly one confirmation; only pending photo failing after `Listo` → resend copy, no animal, pending empty, `finishRequested` cleared, resend + `Listo` completes; `Listo` with no photo → "al menos una foto"; welcome without notice; confirmation followed by the notice; returning citizen with `privacy_notice_version = null` gets the org version at completion.

```
 FAIL packages/shared/src/i18n/es-AR/privacy-notice.test.ts  Cannot find module './privacy-notice'
 Test Files  3 failed (3)
      Tests  7 failed | 25 passed (32)
```
Passing already (kept as regressions): menus by number/label, invalid option, welcome copy, resend after final failure (7.7), no-photo block.

## 7.9 Implement D9 + D19

- **Shared**: `SessionPayload` gains `storedMedia[]` (`messageId`, `kind`, `storagePath`), `storedPhotoCount`, `finishRequested`; `animalPhotoCount` removed (Zod schema in `contracts/registration-session.ts` aligned). `animal_photos` step: `Listo` completes only when `storedPhotoCount ≥ 1` and nothing is pending; pending → `finishRequested = true` + `animal.photos_saving`; no stored and no pending animal photo → `photos_required`. New job contract `complete_registration {sessionId, orgId, areaId}`. New `i18n/es-AR/privacy-notice.ts` (`PRIVACY_NOTICES.v1`, `privacyNoticeText`, `completionMessages` with the 1 000-char single-message threshold).
- **Worker**:
  - `features/registration/complete-registration.ts`: pure `settleStoredMedia` / `settleFailedMedia` (pending → stored / dropped, decide `complete` vs `photos_required`) + `finishRegistration` (session `completing` → citizen upsert → `finalize_registration_completion` with `storedMedia` → confirmation + notice via `completionMessages` → session `done`).
  - `jobs/download-media.ts`: after storage, under the session lease (`runWithSessionLock` → `claim_session_processing` / `release_session_processing` in Supabase) records the stored media; when `finishRequested` and nothing is pending enqueues `complete_registration`. Late photos after completion are linked to the animal. Final failure drops the pending entry (enqueues `complete_registration` if another photo is stored, otherwise clears `finishRequested`) and always asks to resend.
  - `jobs/complete-registration.ts` (registered in `jobHandlers`): re-checks under the lease (session id, not completed, nothing pending, ≥ 1 stored photo) and calls `finishRegistration` — idempotent if enqueued twice.
  - `jobs/process-inbound.ts`: the previous "photo→finish race" block (polling `messages.storage_path` from the inbound job) replaced by the shared completion path.
  - Privacy notice version: `finalize_registration_completion` → `complete_animal_registration` already writes `citizens.privacy_notice_version` from `org_settings`; memory store mirrors it.
- **Deviations / decisions**:
  - Kept the existing field name `pendingMediaMessageIds` (+ `pendingMediaKinds`) instead of design's `pendingPhotoMessageIds`: it already tracks animal photos and health cards, renaming would only churn persisted session payloads.
  - Store port: removed `completeAnimalRegistration`, `markSessionCompleted`, `getPendingAnimalIdForSession`; added `getSessionById`. The Supabase `completeAnimalRegistration` fallback was broken (missing `p_area_id`) and is now unreachable — completion only goes through `finalize_registration_completion`, which now throws on RPC error / empty result (`FINALIZE_EMPTY_RESULT`).
  - Privacy notice v1 text lives in i18n (`PRIVACY_NOTICES.v1`); legal wording should be confirmed by the municipality (human checkpoint).

```
 Test Files  65 passed (65)   Tests  696 passed (696)
 typecheck 0; lint 0
```

## 7.10 Failing — send pipeline (D10)

`worker/src/jobs/send-outbound.test.ts` (test support: `MemoryEvolutionClient.sendError` to simulate Evolution failures):
- env `SEND_MODE` / `ALLOWLIST_PHONES` and context defaults cannot override `org_settings` (allowlist mode, empty allowlist → `blocked`, no Evolution call);
- `production` sends to a non-allowlisted phone, row `sent` with the Evolution id;
- `dry_run` → `simulated`, allowlist miss → `blocked`, both with `external_id = job:<jobId>`;
- re-running a non-sent job keeps one row;
- Evolution `EVOLUTION_HTTP_500`: attempts 1–4 back off 2/4/8/16 s with no rows; attempt 5 → `fail_job_final`, job `failed`, exactly one `failed` row with `error_code` and `job:<jobId>`.

```
 FAIL |worker| src/jobs/send-outbound.test.ts (6 tests | 6 failed)
   ignores env … → expected [ { … } ] to have a length of +0 but got 1
   production … / dry_run … → missing externalId / errorCode
   re-running … → expected length 1 but got 2
   backs off … → expected undefined to deeply equal [ 2000, 4000, 8000, 16000 ]
   last attempt … → finalFailedJobIds undefined
 Tests  6 failed (6)
```

## 7.11 Implement D10

- `JobContext` loses `defaultSendMode` / `defaultAllowlist` (removed from `index.ts` and every test context); `send-outbound.ts` reads `org_settings` only (`SupabaseWorkerStore.getOrgSettings` keeps the fail-safe `dry_run` when the row is missing — not env).
- Handlers receive `JobMeta { jobId }`; non-sent rows (`simulated` / `blocked` / `failed`) use `external_id = job:<jobId>`; `sent` keeps the Evolution id.
- Consumer: retry → `store.retryJob(id, error, 2^attempts s)` (`available_at` + `locked_at = null`); terminal → `store.failJobFinal` (RPC `fail_job_final`) then the final-failure hook. `send_outbound` final-failure hook writes one `failed` row with `error_code` (≤ 64 chars, redacted Evolution code).
- `persistOutbound` is now `INSERT … ON CONFLICT (line_id, external_id) DO NOTHING` (supabase-js `upsert` + `ignoreDuplicates`) with `origin = 'bot'`, `error_code`, and throws on error (it previously ignored insert errors). `area_id` comes from the `messages_area_matches_line` trigger. Checked on the local DB in a rolled-back transaction: two inserts with the same `job:` id → 1 row, `area_id` set.
- Store port: `markJobFailed` replaced by `retryJob` + `failJobFinal`; `OutboundRow` type.
- `LINE_NOT_FOUND` in `send_outbound` is now a `PermanentJobError` (no pointless retries).

```
 Test Files  66 passed (66)   Tests  702 passed (702)
 typecheck 0; lint 0
 rg -n "SEND_MODE|ALLOWLIST_PHONES" worker packages apps --glob "!**/node_modules/**" --glob "!**/*.test.ts"   → no matches (exit 1)
```
Remaining matches are only negative regression tests (`env.test.ts` rejects the keys, `send-outbound.test.ts` proves they are ignored); no production code references them.

## 7.12 Failing — worker health

Test support: `HealthStore` port in `infrastructure/store.ts`, `worker/src/test/memory-health-store.ts`; stubs `features/health/health-loops.ts` (no-op) and `infrastructure/error-log.ts` (throws) so failures are per assertion.
- `features/health/health-loops.test.ts` (fake timers): heartbeat at start + every 30 s with worker id / version per org; a failed heartbeat write does not stop the loop; `stop()` clears timers; connection poll stores the Evolution state per line at start + every 60 s; Evolution down (`EVOLUTION_NETWORK`) → `unknown`, heartbeat keeps beating.
- `infrastructure/error-log.test.ts`: row `source = 'worker'`, `level = 'error'`, `origin = 'server'`, `trace_id = job id`, `details.jobType`, phone and email redacted; null org kept.
- `jobs/final-failure-log.test.ts`: last attempt with an error containing a phone → one `error_logs` row (redacted, `trace_id = job id`); no row while retries remain (passes already — guard).

```
 ❯ src/infrastructure/error-log.test.ts (2 tests | 2 failed)      Error: NOT_IMPLEMENTED
 ❯ src/features/health/health-loops.test.ts (5 tests | 5 failed) expected [] to have a length of 1 …
 ❯ src/jobs/final-failure-log.test.ts (2 tests | 1 failed)       Target cannot be null or undefined
 Tests  8 failed | 1 passed (9)
```

## 7.13 Implement worker health

- `features/health/health-loops.ts`: `recordHeartbeats` (one row per org that owns a line), `pollConnectionStates` (Evolution state per line, any error → `unknown`), `startHealthLoops` (immediate tick + `setInterval` for `WORKER_HEARTBEAT_MS` / `EVOLUTION_STATE_POLL_MS`; failed ticks logged as `{msg, code}` redacted, never thrown; `stop()`).
- `infrastructure/heartbeat.ts`: `createSupabaseHealthStore` → `whatsapp_lines` list + RPCs `record_worker_heartbeat` / `record_line_connection_state` (service role).
- `infrastructure/error-log.ts`: `buildWorkerErrorLogRow` (redactText, ≤ 2 000 chars, `source worker`, `level error`, `origin server`, `trace_id = job id`, `details.jobType`); `WorkerStore.logWorkerError` (Supabase insert / memory push).
- Consumer: after `failJobFinal` writes the error log (org from payload, or through the line for `send_outbound` — `claim_next_job` does not return `org_id`, no SQL change needed), then runs the final-failure hook; a log write failure is logged by code only.
- `index.ts`: starts the health loops, version from `worker/package.json`, logs `worker_started` with the effective send mode per org read from `org_settings` (production-deployment spec scenario), stops the loops on shutdown.
- Local DB check (rolled back, `set local role service_role`): `error_logs` insert with the row shape, `record_worker_heartbeat`, `record_line_connection_state` → OK.

```
 Test Files  69 passed (69)   Tests  711 passed (711)
 typecheck 0; lint 0
```

## 7.14 Commit series

| Commit | Subject | Tasks |
|---|---|---|
| `c1c6d0c` | fix(worker): fail-closed env schema, boot exit and worker scripts | 7.1–7.2 |
| `0638ace` | refactor(worker): remove vision traits analysis (D17) | 7.3 |
| `cca0eac` | fix(worker): evolution v2.3.7 client with zod parsing and numbered text menus | 7.4–7.5 |
| `be1d3ff` | fix(worker): decrypt media through Evolution, sniff images and re-prompt on final failure | 7.6–7.7 |
| `de3f557` | fix(worker): complete registration after pending photos and send privacy notice at the end | 7.8–7.9 |
| `b8878ce` | fix(worker): send mode from org_settings only, exponential backoff and final failed row | 7.10–7.11 |
| `9674237` | feat(worker): heartbeat, connection state poll and redacted error logs on final job failure | 7.12–7.13 |

Each commit pairs the failing tests with their fix (one commit per fix).
