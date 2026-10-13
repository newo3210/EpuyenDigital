## ADDED Requirements

### Requirement: Health summary
The Bot page SHALL show, for each line of the area: worker status (`activo` when the latest heartbeat is under 120 seconds old, otherwise `detenido` with "último latido hace N min"), WhatsApp connection state as last reported by the worker (`conectado`, `conectando`, `desconectado`, `desconocido`) with check time, time of the last accepted webhook, time and code of the last rejected webhook, effective send mode, and counts of pending/processing/failed jobs.

#### Scenario: Worker stopped
- **WHEN** the worker has not written a heartbeat for 3 minutes
- **THEN** the page shows `Bot detenido` in a prominent warning with the last heartbeat time

#### Scenario: Wrong webhook secret
- **WHEN** Evolution posts with an invalid secret
- **THEN** the page shows the last rejected webhook time with code `UNAUTHORIZED`

#### Scenario: Kill switch active
- **WHEN** send mode is `dry_run`
- **THEN** the page shows a prominent warning "Bot en modo simulación: no se envían mensajes"

### Requirement: Registration sessions overview
The page SHALL show open registration sessions grouped by step with counts, and list sessions considered stuck (not completed and no update for more than 30 minutes, or a processing lease expired) with masked phone, step, and last update.

#### Scenario: Stuck at photo step
- **WHEN** a session has been at the photo step without updates for 45 minutes
- **THEN** it appears in the stuck list with step `photos`

### Requirement: Failed jobs
The page SHALL list failed jobs (type, attempts / max attempts, redacted error, created and last-attempt times) without exposing job payloads, newest first, 25 per page.

#### Scenario: Media download failed
- **WHEN** a `download_media` job exhausts its attempts
- **THEN** it is listed with its redacted error code and no phone number or URL

### Requirement: Retry job and reset session
Area leads of the area and admins SHALL be able to retry a failed job (`retry_failed_job`) and reset a stuck registration session (`reset_registration_session`, which expires it so the next citizen message starts a fresh flow). Both SHALL be SQL functions that check role and area, lock the row (`FOR UPDATE`), verify the expected state, and append a `bot_config_events` row in the same transaction. Error codes: `FORBIDDEN`, `JOB_NOT_FOUND`, `JOB_NOT_FAILED`, `SESSION_NOT_FOUND`, `STALE_STEP`.

#### Scenario: Retry failed job
- **WHEN** an admin retries a failed job
- **THEN** the job returns to `pending` with `available_at = now()`, attempts reset to 0, and an event row records actor and job id

#### Scenario: Retry a job that is not failed
- **WHEN** a lead retries a job that is `done`
- **THEN** the function raises `JOB_NOT_FAILED` and nothing changes

#### Scenario: Operator cannot reset
- **WHEN** a plain operator calls `reset_registration_session`
- **THEN** the function raises `FORBIDDEN`

### Requirement: Emergency send-mode switch
Admins SHALL be able to switch the organization send mode between `production` and `dry_run` from the Bot page through `set_bot_send_mode(p_send_mode, p_expected_updated_at)`. Switching to `dry_run` SHALL take effect with one confirmation click ("Pausar envíos"); switching back to `production` SHALL require typing `production` in a confirmation field. The function SHALL accept only `production` and `dry_run` (`INVALID_SEND_MODE` otherwise), reject concurrent edits (`STALE_SETTINGS`), reject non-admins (`FORBIDDEN`), and append a `bot_config_events` row (actor, old and new mode). The `allowlist` mode and `allowlist_phones` column remain in the database and in the send guard for future use but are not editable from the panel; if the database holds `allowlist`, the page shows it read-only with the allowlist size and still offers the switch. Non-admins see the mode read-only.

#### Scenario: Pause sending
- **WHEN** an admin clicks "Pausar envíos" and confirms
- **THEN** `org_settings.send_mode` becomes `dry_run`, the next bot replies are persisted as `simulated`, and an event row exists

#### Scenario: Resume requires typed confirmation
- **WHEN** an admin selects `production` without typing the confirmation word
- **THEN** the change is not submitted

#### Scenario: Allowlist not settable from the panel
- **WHEN** an admin calls `set_bot_send_mode('allowlist', …)` through the API
- **THEN** the function raises `INVALID_SEND_MODE` and settings are unchanged

### Requirement: Webhook secret rotation
Admins SHALL be able to rotate a line's webhook secret through `rotate_line_webhook_secret(p_line_id)`, which generates a 32-byte random secret, stores only its SHA-256 hash, keeps the previous hash valid for 24 hours, appends a `bot_config_events` row, and returns the plaintext exactly once. The panel SHALL show the plaintext once with copy instructions for the Evolution webhook header and never again.

#### Scenario: Rotation with grace window
- **WHEN** an admin rotates the secret and Evolution still sends the old one
- **THEN** webhooks keep being accepted until the 24-hour grace window ends or the new secret is first used, whichever comes first

#### Scenario: Plaintext shown once
- **WHEN** the admin reloads the Bot page after rotating
- **THEN** the secret is not displayed and cannot be read through the API

### Requirement: Config events are append-only
`bot_config_events` SHALL accept inserts only from the panel SQL functions; updates and deletes SHALL be rejected for every client role. Admins and leads of the area SHALL read the latest 20 events on the Bot page.

#### Scenario: Tamper attempt
- **WHEN** an admin tries to delete a `bot_config_events` row through the API
- **THEN** the request is rejected and the row remains
