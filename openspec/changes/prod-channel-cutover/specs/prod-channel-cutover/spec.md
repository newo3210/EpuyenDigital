# prod-channel-cutover

## ADDED Requirements

### Requirement: Hash-only line secrets authenticate inbound webhooks

The production webhook SHALL treat a 64-character lowercase SHA-256 `webhook_secret_hash` as a configured secret. Verification SHALL hash the presented secret with SHA-256 and compare in constant time. A matching current hash SHALL be accepted. A matching previous hash SHALL be accepted only while `previous_secret_expires_at` is in the future. Missing hash, ciphertext, and plaintext SHALL fail closed with `503 SECRET_NOT_CONFIGURED`. A wrong secret SHALL return `401 UNAUTHORIZED` and SHALL NOT persist a message.

#### Scenario: Live hash accepts the configured secret

- **WHEN** the line secret row has `webhook_secret_hash` and no ciphertext or plaintext
- **AND** Evolution posts the matching secret
- **THEN** authentication succeeds and inbound processing may continue

#### Scenario: Hash-only row rejects a wrong secret

- **WHEN** the line secret row has only `webhook_secret_hash`
- **AND** the request secret does not match the current or unexpired previous hash
- **THEN** the response is `401 UNAUTHORIZED`
- **AND** no message row is created

#### Scenario: Current main ciphertext still authenticates

- **WHEN** `webhook_secret_ciphertext` is present and `CREDENTIALS_ENCRYPTION_KEY` decrypts it
- **AND** the request secret matches the decrypted value
- **THEN** authentication succeeds even if a hash column is also present

### Requirement: Main registration signature writes the live area

Production `animals.area_id` is `NOT NULL`. The change SHALL add a `complete_animal_registration` overload with the `main` argument list and no `p_area_id`. That overload SHALL resolve the area from the citizen's open registration session for the organization, or from the organization's Inspectoría line `area_id` when no session area exists, and SHALL insert `animals.area_id`. The existing overload that takes `p_area_id` SHALL remain callable.

#### Scenario: Main worker fallback completes on production

- **WHEN** `complete_animal_registration` is called with the `main` argument list and without `p_area_id`
- **AND** `animals.area_id` is required
- **THEN** one animal row is inserted with a non-null `area_id`
- **AND** a municipal id is returned

#### Scenario: Live finalize signature still completes

- **WHEN** `finalize_registration_completion` calls `complete_animal_registration` with `p_area_id`
- **THEN** the area-scoped function still inserts the animal for that area

### Requirement: Cutover smoke does not publish knowledge

The production smoke SHALL open `/login` and confirm `/settings/knowledge` redirects anonymous users to login. It SHALL NOT publish a knowledge card and SHALL NOT start mass card drafting.

#### Scenario: Anonymous catalog stays closed

- **WHEN** an anonymous client requests `/settings/knowledge`
- **THEN** the response redirects to `/login`
