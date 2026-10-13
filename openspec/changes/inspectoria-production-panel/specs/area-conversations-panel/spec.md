## ADDED Requirements

### Requirement: Area navigation
The panel sidebar SHALL list the areas the operator can access (members: their areas; admins: all active areas of the org), each with links to Conversations, Registrations, and Bot. Opening `/areas/[areaSlug]/…` for an area the caller cannot access SHALL return 404 (no existence leak).

#### Scenario: Member sees own area
- **WHEN** an Inspectoría member logs in
- **THEN** the sidebar shows Inspectoría with Conversaciones, Registros, and Bot

#### Scenario: Foreign area
- **WHEN** an operator who is not a member opens `/areas/inspectoria/conversations`
- **THEN** the response is 404

### Requirement: Conversation list per area
The Conversations page SHALL list one row per `(line, phone)` with traffic in the area, ordered by most recent message first, showing citizen full name when known (otherwise the WhatsApp push name or the masked phone), last message preview (text truncated, media shown as a label), last message time in `America/Argentina/Buenos_Aires`, direction of the last message, and the current registration step if a session is open. The list SHALL be paginated (25 per page).

#### Scenario: New conversation appears
- **WHEN** a citizen sends their first message to the Inspectoría line and the operator reloads the page (or the 15-second auto-refresh fires)
- **THEN** the conversation appears at the top of the list

#### Scenario: Unknown citizen
- **WHEN** the phone has no citizen record yet
- **THEN** the row shows the push name or the phone masked as `+54 9 294 ***-**86`

### Requirement: Conversation thread
The thread view SHALL show every inbound and outbound message of that `(line, phone)` in chronological order with timestamp, direction, text, a media label or image thumbnail (signed URL) for stored images, location as coordinates with a map link, and for outbound messages a delivery status badge: `sent`, `simulated` (dry run), `blocked` (not in allowlist), or `failed` (exhausted retries). Messages typed on the line's handset (`fromMe`) SHALL appear as outbound with a "desde el teléfono" marker.

#### Scenario: Dry-run outbound visible
- **WHEN** the emergency switch set send mode to `dry_run` and the bot answers a citizen
- **THEN** the thread shows the bot message with badge `simulado`

#### Scenario: Blocked outbound visible
- **WHEN** a message was blocked by the send guard (mode `allowlist`, set only directly in the database, and the phone not listed)
- **THEN** the thread shows the bot message with badge `bloqueado`

#### Scenario: Failed outbound visible
- **WHEN** a send job exhausts its attempts
- **THEN** the thread shows the message with badge `falló` and the redacted error code on hover/expand

### Requirement: Conversation data stays area-scoped and minimal
Conversation queries SHALL run with the caller's session (RLS), SHALL never select `messages.raw`, and SHALL be read-only in this change (no outbound from the panel).

#### Scenario: Raw payload never exposed
- **WHEN** an authenticated operator queries `messages.raw` through the API
- **THEN** the request fails with a permission error
