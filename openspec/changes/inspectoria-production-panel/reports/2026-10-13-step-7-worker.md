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
