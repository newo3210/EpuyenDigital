## MODIFIED Requirements

### Requirement: Secure Evolution webhook for Inspectoría line
The system SHALL accept inbound WhatsApp events only for a configured Evolution instance (line) and SHALL reject requests without a valid webhook secret sent in header `x-webhook-secret` (alternatives `x-evolution-secret` and `Authorization: Bearer` remain accepted). The database SHALL store only the SHA-256 hash of the secret (`whatsapp_line_secrets.webhook_secret_hash`) and optionally a previous hash valid until `previous_secret_expires_at`; comparison SHALL be constant-time on the hashes. Each accepted request SHALL stamp `whatsapp_lines.last_webhook_at`; each rejected request for a known line SHALL stamp `last_webhook_rejected_at` and `last_webhook_rejected_code`, at most once per minute per line.

#### Scenario: Valid secret accepted
- **WHEN** Evolution POSTs a message with the correct webhook secret for the Inspectoría line
- **THEN** the handler returns HTTP 200, persists or enqueues the event, and updates `last_webhook_at`

#### Scenario: Missing or wrong secret rejected
- **WHEN** the webhook secret is missing or does not match the current or a non-expired previous hash
- **THEN** the handler returns HTTP 401, does not persist the message, and stamps `last_webhook_rejected_at` with code `UNAUTHORIZED`

#### Scenario: Misconfigured secret fails closed
- **WHEN** the line has no webhook secret hash configured
- **THEN** the handler returns HTTP 503 `SECRET_NOT_CONFIGURED` and does not process the payload

#### Scenario: Previous secret during grace
- **WHEN** the secret was rotated less than 24 hours ago and the new secret has not been used yet
- **THEN** a request with the previous secret is accepted

#### Scenario: Previous secret after first use of the new one
- **WHEN** a request with the new secret has been accepted
- **THEN** later requests with the previous secret return 401

#### Scenario: Unknown instance
- **WHEN** the payload names an instance with no line
- **THEN** the handler returns HTTP 404 `LINE_NOT_FOUND` and stamps nothing

### Requirement: Idempotent inbound text and media
Inbound messages SHALL be stored at most once per `(line_id, external_id)` with the line's `area_id`, and groups, broadcasts, and newsletters SHALL be ignored. Payloads without a stable Evolution message id SHALL NOT invent an `external_id`. The stored `raw` payload SHALL exclude any inline base64 media.

#### Scenario: Duplicate delivery
- **WHEN** the same Evolution message id is delivered twice
- **THEN** only one message row exists and the second call still returns 200

#### Scenario: Group ignored
- **WHEN** the payload is from a WhatsApp group
- **THEN** the system returns 200 and creates no citizen or registration session

#### Scenario: Missing message id ignored
- **WHEN** the Evolution payload has no `key.id` (and no alternate stable message id)
- **THEN** the handler returns HTTP 200 with `ignored` and does not persist a message

#### Scenario: fromMe does not drive the bot
- **WHEN** the payload has `fromMe: true` (typed on the linked handset)
- **THEN** the system persists it as outbound with `delivery_status = sent` and origin `handset`, and SHALL NOT enqueue `process_inbound`

#### Scenario: Base64 stripped from raw
- **WHEN** Evolution includes `message.base64` in the payload
- **THEN** the stored `raw` has that field removed

### Requirement: Media download to private storage
Inbound images SHALL be downloaded outside the webhook by the worker, which SHALL obtain **decrypted** bytes from Evolution (`POST /chat/getBase64FromMediaMessage/{instance}` with the stored message key and content) and SHALL NOT fetch the WhatsApp CDN URL from the payload. The object SHALL be stored in private bucket `animal-media` under `{org_id}/{area_id}/{message_id}.{ext}` with a MIME type sniffed from the bytes (JPEG, PNG, WebP only, at most 10 MB) and linked to the message and to the in-progress animal photo set. After the last attempt fails, the worker SHALL enqueue an es-AR message asking the citizen to resend the photo and SHALL leave the session able to continue.

#### Scenario: Animal photo stored
- **WHEN** the citizen sends an image during the photo step
- **THEN** the worker stores decrypted image bytes in private storage and links them to the in-progress registration

#### Scenario: Encrypted CDN URL never fetched
- **WHEN** the payload contains `imageMessage.url` on `mmg.whatsapp.net`
- **THEN** the worker makes no request to that URL

#### Scenario: Non-image rejected at photo step
- **WHEN** the citizen sends a PDF or audio during the animal photo step
- **THEN** the bot asks for a photo (image) again

#### Scenario: Permanent download failure
- **WHEN** every attempt of `download_media` fails
- **THEN** the job ends `failed`, the citizen receives "No pudimos guardar la foto, ¿podés enviarla de nuevo?", and the session stays at the photo step without a pending photo

### Requirement: Outbound send-mode guard
All bot outbound messages SHALL pass through a single send entry point that honors `dry_run`, `allowlist`, and `production`, read **only** from `org_settings` of the line's organization (a missing row means `dry_run`). Production runs in `production`; `dry_run` is the emergency kill switch; `allowlist` is retained in the guard for future use and can only be set directly in the database. Every attempt outcome SHALL be persisted as an outbound message with `delivery_status` in `sent`, `simulated`, `blocked`, `failed`.

#### Scenario: Production sends to anyone
- **WHEN** send mode is `production` and any citizen phone writes to the line
- **THEN** the bot reply is sent through Evolution and persisted as `sent`

#### Scenario: Dry run
- **WHEN** send mode is `dry_run`
- **THEN** the outbound text is persisted as `simulated` and Evolution is not called

#### Scenario: Allowlist blocks unknown phone
- **WHEN** send mode is `allowlist` and the destination phone is not listed
- **THEN** the send is persisted as `blocked`; no Evolution call is made

#### Scenario: Env cannot override
- **WHEN** the worker process has an environment variable `SEND_MODE=production` and `org_settings.send_mode = dry_run`
- **THEN** the message is persisted as `simulated`

#### Scenario: Send exhausted
- **WHEN** Evolution returns errors on every attempt of a `send_outbound` job
- **THEN** exactly one outbound message is persisted with `delivery_status = failed` and the redacted error code

## ADDED Requirements

### Requirement: Plain-text outbound only
The worker SHALL send every bot message with `POST /message/sendText/{instance}` (or `sendMedia` for the location-help image). Menus SHALL be rendered as numbered text inside the message body. The `send_outbound` job contract SHALL NOT carry buttons.

#### Scenario: Menu message
- **WHEN** the bot asks for species
- **THEN** Evolution receives one `sendText` call whose text contains `1. Perro`, `2. Gato`, `3. Otro`, and no `sendButtons` call is made

### Requirement: Worker health reporting
The worker SHALL upsert a heartbeat row (`worker_heartbeats`: worker id, org, version, started_at, last_seen_at) at least every 30 seconds and SHALL poll `GET /instance/connectionState/{instance}` every 60 seconds, storing the state and check time on the line. Failures to reach Evolution SHALL store state `unknown`, not crash the worker.

#### Scenario: Evolution down
- **WHEN** the Evolution container is stopped while the worker runs
- **THEN** within 2 minutes the line shows connection state `unknown` and the heartbeat stays fresh

### Requirement: Worker errors reach the support screen
When a job fails its last attempt, the worker SHALL insert a redacted `error_logs` row (`source = 'worker'`, trace id = job id) using the foundation redaction contract, so support and admins see it without reading logs.

#### Scenario: Final failure logged
- **WHEN** a `send_outbound` job fails its last attempt with an error containing a phone number
- **THEN** an `error_logs` row with `source = 'worker'` exists and its message does not contain the phone
