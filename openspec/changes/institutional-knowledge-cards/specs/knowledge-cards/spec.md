## ADDED Requirements

### Requirement: One knowledge-card entity
The system SHALL store institutional knowledge as cards with title, area, topic, audience, summary, structured fields, sources, validity, status, validator, and validation time. A card MAY cite several documents. A document MAY feed several cards. A card is derived knowledge. The original document remains the authority.

#### Scenario: Card cites two documents
- **WHEN** an area lead saves a card whose sources name two catalogued documents
- **THEN** both source links are stored and neither original is replaced by the card

### Requirement: Card lifecycle is independent of document indexing
Card status SHALL be independent of document `index_status`. Allowed publication-facing statuses SHALL include `draft`, `in_review`, `observed`, `published`, `expired`, and `archived`. `index_status` (`pending` / `indexing` / `ready` / `failed`) SHALL NOT be treated as a card publication state.

#### Scenario: Indexed document has no published card
- **WHEN** a document reaches `index_status=ready` and no card is published
- **THEN** citizen WhatsApp MUST NOT treat that document as published knowledge

### Requirement: Publication requires human validation
A card SHALL become `published` only after human validation that records validator and timestamp. Draft, in-review, observed, expired, and archived cards MUST NOT enter citizen retrieval.

#### Scenario: Draft card stays out of citizen retrieval
- **WHEN** a citizen asks about a topic whose only card is `draft`
- **THEN** that card is not returned to citizen retrieval

### Requirement: Who may publish a card
An admin SHALL publish any card. The owning area lead SHALL publish a card for an area they lead. Operators and support MUST NOT publish.

#### Scenario: Owning area lead publishes
- **WHEN** an area lead publishes a validated card for an area they lead
- **THEN** the card status becomes `published` with validator and timestamp

#### Scenario: Operator cannot publish
- **WHEN** an operator attempts to publish a card
- **THEN** the call is rejected with `FORBIDDEN`

### Requirement: Card transitions run in SQL
Card status changes SHALL run inside atomic SQL functions that check the expected state, lock the row, and write history in the same transaction. Application code MUST NOT write card status columns directly.

#### Scenario: Publish from unexpected state is rejected
- **WHEN** a publish RPC is called on a card that is not in a publishable validated state
- **THEN** the function rejects the transition and the status does not change
