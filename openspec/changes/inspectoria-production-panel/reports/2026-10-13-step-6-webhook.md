# Step 6.2–6.6 — Hashed line secret, fail-closed webhook, area tagging

Date: 2026-10-13. Spike evidence: `2026-10-13-step-6-evolution-spike.md`.

## 6.2 Failing tests — `verify-secret.test.ts`

```
 Test Files  1 failed (1)
      Tests  11 failed | 1 passed (12)
TypeError: hashWebhookSecret is not a function
```
(The single pass is "no secrets row → 503", which the old plaintext implementation already returned.)

Cases: SQL-compatible hex hash (`a05053d5…` = `encode(sha256(convert_to('dev-webhook-secret-change-me','UTF8')),'hex')` read from the local DB), missing hash / missing row / malformed hash → 503, missing/empty/wrong secret → 401, stored hash itself never accepted, previous within grace accepted, previous after expiry → 401, first use of new secret → `consumePrevious`, consumed previous → 401.

## 6.3 Implementation — green

- `apps/web/src/features/whatsapp-inbound/verify-secret.ts`: `hashWebhookSecret` (hex SHA-256), `verifyWebhookSecret(hashes, provided, now)` → `{ ok, matched, consumePrevious }`; constant-time compare on decoded digests.
- `apps/web/src/infrastructure/repositories/lines.ts` (+ `lines.test.ts`, red first: "no tests" / module missing): `findLineByInstance` (line, area, hashes), `stampWebhook` (`stamp_webhook` RPC), `consumePreviousSecret`.

```
 Test Files  2 passed (2)
      Tests  21 passed (21)
```

## 6.4 Failing tests — `ingest-event.test.ts` / `route.test.ts`

```
 ❯ |web| src/features/whatsapp-inbound/ingest-event.test.ts (18 tests | 18 failed)
 ❯ |web| src/app/api/webhooks/evolution/route.test.ts (7 tests | 2 failed)
 Test Files  2 failed | 1 passed (3)
      Tests  20 failed | 17 passed (37)
```

Covered with the 6.1 fixtures: area tagging on message + job, duplicate delivery, `fromMe` → outbound/`handset`/`sent`, no job, no push name, `base64` **and `apikey`** stripped from `raw` while key + media content kept, webhook never enqueues `download_media`, location, group / non-message event / missing id ignored after auth, unknown instance → 404 with no stamp, missing instance → 400, invalid JSON → 400, wrong/missing secret → 401 + stamp `UNAUTHORIZED`, no hash → 503 + stamp `SECRET_NOT_CONFIGURED`, previous secret in grace, consume on first new use, `MissingEnvError` → 503 `SERVICE_MISCONFIGURED` + one `logError` (`source = 'api'`, body never read), persist failure → 500 `INTERNAL_ERROR` + `logError` with line context only. Route: under 40 lines, no env/client/Evolution code, mocked missing env → 503 + `logServerError`.

## 6.5 Implementation — green

- `ingest-event.ts`: `handleEvolutionWebhook(request, deps)` (store factory, `logError`, trace id, clock injected); store port `InboundStore`.
- `normalize-evolution.ts`: `readEvolutionEnvelope` (event canonicalized to dotted lowercase), `sanitizeRawPayload`; the silent `"inspectoria"` instance default was removed (missing instance → 400).
- `infrastructure/repositories/inbound.ts` (+ `inbound.test.ts`, red 6/6 first): `createSupabaseInboundStore(client)` — upsert with `area_id`, `origin`, `delivery_status`, `push_name`, sanitized `raw`; job row with `area_id`.
- `app/api/webhooks/evolution/route.ts`: 29 lines; admin client via `readServerEnv()` (fail closed).

```
 Test Files  7 passed (7)        (inbound feature + route + repositories)
      Tests  79 passed (79)
 Full suite: Test Files 59 passed (59) / Tests 609 passed (609); typecheck 0; lint 0; pgTAP Files=13, Tests=374 PASS
```

### Local smoke (Next dev + local Supabase, fixtures POSTed with the seed secret)

```
text     {"ok":true,"duplicate":false,...} [200]
dup      {"ok":true,"duplicate":true,...}  [200]
image    [200]   location [200]
fromMe   {"ok":true,"ignored":true,"reason":"from_me",...} [200]
group    {"ok":true,"ignored":true,"reason":"group"} [200]
conn     {"ok":true,"ignored":true,"reason":"event"} [200]
wrong    {"ok":false,"code":"UNAUTHORIZED"} [401]
```
DB rows: 4 messages all with the Inspectoría `area_id`; `handset|sent` for fromMe; no `apikey`, no `message.base64`, `data.key.id` kept; 3 `process_inbound` jobs with `area_id`, no `mediaUrl`; line `last_webhook_at` set, `last_webhook_rejected_code = UNAUTHORIZED`. Local DB reset + re-seeded afterwards.

## Deviations / notes

1. **`download_media` contract change moved to group 7.** The webhook never enqueues `download_media` (the worker does from `process_inbound`), so 6.4 asserts that the webhook enqueues only `process_inbound` without any URL and keeps key + content in `raw`. Dropping `mediaUrl` / adding `areaId` in `packages/shared/src/contracts/jobs.ts` is done in 7.5/7.7 together with the worker rewrite, so no commit leaves the worker build red. `messages.media_url` is still persisted (unused by the new download path; harmless, the current worker still keys on it until 7.7).
2. **`apikey` stripped from `raw`** (spike finding: it is the instance token) — hardening within the "no secrets in raw" intent; no spec change.
3. **Rejected requests with 503 `SECRET_NOT_CONFIGURED` are stamped** as rejected (spec: every rejected request for a known line).
4. **Pre-existing build defect fixed (separate commit):** merged Inspectoría files in `packages/shared` used `./x.js` relative specifiers; Turbopack's edge middleware bundle could not resolve them, so **every** route answered 500 in `next dev`. Fixed to extensionless imports (foundation convention) with a guard test `packages/shared/src/module-specifiers.test.ts`. Unit tests never caught it because Vitest resolves `.js` → `.ts`; recommend `npm run build` in the verify step.
5. **Pre-existing foundation build defect fixed (separate commit `fix(web)`):** `npm run build` failed (`UnhandledSchemeError: node:crypto`, trace `digest-ref.ts ← request-error.ts ← instrumentation.ts`) because the edge compilation of `instrumentation.ts` kept the dynamic imports after an early `return`. Moved the imports inside `if (process.env.NEXT_RUNTIME === 'nodejs') { … }` (Next's documented pattern) — no behavior change in Node. `npm run build` now compiles (13 static pages, routes incl. `/api/webhooks/evolution`).
