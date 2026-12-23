## ADDED Requirements

### Requirement: Citizen WhatsApp uses published cards only
For citizen WhatsApp v1, retrieval SHALL use only published, in-date, citizen-audience cards that also satisfy existing document audience policy. Citizen WhatsApp MUST NOT fall back to citizen-eligible chunk search. If no published card covers the question, the bot SHALL clarify or hand off and MUST NOT invent an answer.

#### Scenario: Published citizen card answers
- **WHEN** a neighbor asks a question covered by a published, in-date, citizen-audience card
- **THEN** `bot_reply` MAY draft from that card and records the card in `bot_runs.sources`

#### Scenario: Indexed chunks are not a citizen fallback
- **WHEN** a neighbor asks a question that matches citizen-eligible chunks and no published citizen card covers it
- **THEN** the bot does not answer from those chunks and instead clarifies or hands off

### Requirement: Staff and operator depth stays ACL’d
Authorized staff SHALL consult catalogued documents and extracted text under area and visibility rules, even when no card exists. The operator assistant MAY use operational cards and deeper fragments the actor is allowed to see. Those deeper paths MUST NOT leak into citizen WhatsApp.

#### Scenario: Staff reads a catalogued document without a card
- **WHEN** an area lead opens a catalogued document they may access and no card exists
- **THEN** they can read the original and extracted text

#### Scenario: Operator assistant may use an allowed fragment
- **WHEN** an operator asks about a clause in a document they may access
- **THEN** the assistant MAY use the operational card or an allowed fragment and MUST NOT send that fragment to citizen WhatsApp by itself
