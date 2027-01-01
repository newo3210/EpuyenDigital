## MODIFIED Requirements

### Requirement: Webhook secret mandatory

The Evolution webhook SHALL reject requests that lack a valid webhook secret for the target line. A missing or wrong secret SHALL NOT persist messages or enqueue jobs. A configured secret MAY be stored as ciphertext, legacy plaintext, or a SHA-256 hash. Hash verification SHALL accept the current hash and an unexpired previous hash.

#### Scenario: Missing secret rejected

- **WHEN** a webhook request arrives without a valid secret header/query matching the line
- **THEN** the response is unauthorized/forbidden and no message row is created

#### Scenario: Valid secret accepted

- **WHEN** a webhook request arrives with the correct secret for the line
- **THEN** processing continues (normalize → persist → enqueue as applicable)

#### Scenario: Hash-only production secret accepted

- **WHEN** the line has a SHA-256 webhook secret hash and no recoverable plaintext
- **AND** the request presents the matching secret
- **THEN** processing continues
