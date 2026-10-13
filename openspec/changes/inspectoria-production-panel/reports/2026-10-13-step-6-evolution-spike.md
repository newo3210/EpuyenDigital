# Step 6.1 — Evolution API v2.3.7 spike

Date: 2026-10-13. Image: `evoapicloud/evolution-api:v2.3.7` (reports `version: 2.3.7`, WhatsApp Web `2.3000.1050182637`).
Setup: throwaway Podman network with `postgres:16-alpine`, `redis:7-alpine` and the API on `127.0.0.1:8080`, `DATABASE_SAVE_DATA_NEW_MESSAGE=true`, `WEBHOOK_GLOBAL_ENABLED=false`. No pairing (pairing-dependent checks deferred to 13.2). Containers and network removed afterwards.

Sources: live responses (marked **observed**) and the original TypeScript shipped in the image source map (`/evolution/dist/main.js.map`, marked **source**): `whatsapp.baileys.service.ts` (`prepareMessage`, `getBase64FromMediaMessage`, `sendMessageWithTyping`), `instance.controller.ts` (`connectionState`), `webhook.controller.ts` (envelope). Docs: https://doc.evolution-api.com/v2/api-reference.

## Endpoint results

| Endpoint | Result | Evidence |
|---|---|---|
| `GET /instance/connectionState/{i}` | `{ instance: { instanceName, state } }`, `state` ∈ `open` / `connecting` / `close`; may be `undefined` if the instance is not loaded. Unknown instance → 404 | observed (`close`, 404) + source |
| `POST /webhook/set/{i}` `{ webhook: { enabled, url, headers, byEvents, base64, events } }` | 201; `headers` persisted and returned; `webhookBase64:false`, `webhookByEvents:false` | observed (`set` + `find`) |
| Webhook delivery | custom header `x-webhook-secret` **is sent** on every delivery; `content-type: application/json`; envelope `{ event, instance, data, destination, date_time, sender, server_url, apikey }` with dotted lowercase event names (`messages.upsert`, `connection.update`, `qrcode.updated`) | observed (in-container listener) + source |
| `POST /message/sendText/{i}` `{ number, text }` | success returns the stored message (`key.id` = external id); number not on WhatsApp → 400 `response.message: [{ jid, exists:false, number }]`; disconnected → 500 string message; schema error → 400 nested array | observed (500, 400 validation, 404 instance) + source (200, 400 not-on-WA) |
| `POST /message/sendMedia/{i}` `{ number, mediatype:'image', mimetype, caption, media, fileName }` | `media` accepts URL or raw base64; success shape as sendText with `imageMessage` | observed (500 on unreachable URL) + source |
| `POST /chat/getBase64FromMediaMessage/{i}` `{ message: { key, message }, convertToMp4:false }` | 200 `{ mediaType, fileName, caption, size, mimetype, base64, buffer:null }`. With `message.message` present Evolution decrypts using `mediaKey` (no DB lookup); key-only body falls back to its DB (`DATABASE_SAVE_DATA_NEW_MESSAGE=true`) → `400 ["Message not found"]` when absent | observed (both 400 paths) + source |

## Decisions for D8 (no spec/design change required)

1. **Header auth confirmed** → the `?s=` query-param fallback is **not** needed; route keeps `x-webhook-secret` (plus existing alternatives).
2. **Media download**: send `{ key, message }` taken from `raw.data` (key + message content). `mediaKey` arrives as an indexed object (`{"0":…}`) because Evolution serializes `Uint8Array`; passing it back unchanged works (Evolution re-hydrates objects). Key-only remains a fallback only.
3. **Error parsing**: `response.message` is a string, a string array, an object array, or a nested array → Zod schema must accept `unknown` and the client maps to a redacted error code (`EVOLUTION_HTTP_<status>`), never echoing the body (it can contain phone numbers).
4. **Connection state mapping**: `open→connected`, `connecting→connecting`, `close→disconnected`, anything else / missing / network error → `unknown`.
5. **Event filter**: only `messages.upsert` is ingested; other events (e.g. `connection.update`) are acknowledged after line + secret checks and ignored (state comes from the worker poll per spec).

## Findings that affect later tasks

- **Instance token in webhook body (security, 6.4/6.5)**: the envelope field `apikey` equals the instance token (verified: equals the `hash` returned by `/instance/create`, not the global key). Ingest strips `apikey` from the stored `raw` in addition to `message.base64`. This is hardening within the existing "no secrets / no base64 in raw" intent; tests in 6.4 cover it.
- **Host reachability from Podman on Windows (12.8 / 13.1 / 13.2)**: inside a Podman (WSL) container `host.containers.internal` resolves to `169.254.1.2` and **refuses connections** to services on the Windows host. The Windows host **is** reachable through the WSL default gateway (`podman machine ssh "ip route show default"`, here `172.26.128.1`, changes per WSL boot). The local webhook URL must therefore be computed at `evolution:up` / webhook-set time (or Next must run inside the Podman network). To be handled in 12.8 scripts; noted for the human in 13.2.
- **Compose provider missing**: `podman compose` fails ("looking up compose provider failed"); neither `docker-compose` nor `podman-compose` is installed. 12.8 scripts will call `podman` directly (network + `run`) instead of compose, or the human installs `podman-compose` (`pip install --user podman-compose`). Decision needed by 12.8.
- `fromMe` echoes carry `pushName: "Você"` → ingest must not store it as the citizen push name.
- `extendedTextMessage` is folded into `message.conversation` by Evolution (`messageType: 'conversation'`).

## Fixtures (sanitized: fake phones `54929440000xx`, fake ids, tokens redacted)

`apps/web/src/test/fixtures/evolution/`: `messages-upsert-text.json`, `messages-upsert-image.json` (includes `message.base64` to test stripping), `messages-upsert-location.json`, `messages-upsert-from-me.json`, `messages-upsert-group.json`, `connection-update.json` (observed).

`worker/src/test/fixtures/evolution/`: `send-text-200.json` (source), `send-text-400-not-on-whatsapp.json` (source), `send-text-400-validation.json` (observed), `send-text-500-disconnected.json` (observed), `send-media-200.json` (source), `get-base64-200.json` (source; tiny JPEG payload), `get-base64-400-not-found.json` (observed), `get-base64-400-fetch-failed.json` (observed), `connection-state-open.json` (source), `connection-state-close.json` (observed), `instance-404.json` (observed), `webhook-set-201.json` (observed).

Deferred to 13.2 (needs pairing): real `messages.upsert` text/image/location bodies and a successful `getBase64FromMediaMessage` against a real image.
