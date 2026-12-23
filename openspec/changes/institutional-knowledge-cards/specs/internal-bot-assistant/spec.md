## MODIFIED Requirements

### Requirement: Operators can ask the assistant in the panel
An authenticated operator or area lead SHALL submit a question with optional conversation/task context. The system SHALL run retrieval with `audience=operator` and return a draft answer, sources, confidence, and optional proposed attachments. Operator retrieval MAY use operational cards and deeper fragments the actor is allowed to see. Support MAY use a read-only ask if product enables it; support SHALL NOT attach or mutate knowledge. Using the assistant MUST NOT publish cards and MUST NOT send citizen WhatsApp answers from unpublished cards.

#### Scenario: Operator ask returns draft and sources
- **WHEN** an operator submits a question covered by indexed internal or public documents they may access
- **THEN** the response includes draft text and source references and a `bot_runs` (or equivalent assistant run) row with `audience=operator`

#### Scenario: Operator drafts are not readable through direct bot_runs SELECT
- **WHEN** another operator who can open the same conversation selects `bot_runs`
- **THEN** the select is denied and that assistant draft's answer and sources are not returned
- **AND** `list_bot_runs` for the thread returns citizen runs only
- **AND** `list_operator_assistant_runs` returns the draft to the asking operator, or to admin and support, and not to the other operator

#### Scenario: Empty or low-confidence ask
- **WHEN** retrieval is empty or below the operator threshold
- **THEN** the assistant reports that it cannot answer from knowledge and does not invent municipal policy

#### Scenario: Operator may use an operational card
- **WHEN** an operator asks about a procedure covered by a published operational card they may access
- **THEN** the assistant MAY draft from that card and list its sources
