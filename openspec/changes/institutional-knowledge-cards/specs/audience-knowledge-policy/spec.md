## MODIFIED Requirements

### Requirement: Citizen retrieval is strictly filtered
For `audience=citizen`, retrieval SHALL include only published, in-date, same-org citizen-audience cards whose cited documents have `visibility=public_guidance` and `citizen_use` other than `none`. Internal and restricted documents SHALL NEVER be returned on the citizen path. Citizen WhatsApp v1 SHALL NOT retrieve chunks as a fallback. Draft, in-review, observed, expired, and archived cards SHALL NEVER be returned on the citizen path.

#### Scenario: Internal doc excluded from citizen search
- **WHEN** a citizen question matches an internal procedure document strongly
- **THEN** that document’s content is not returned and cannot appear in `bot_runs.sources` for that citizen run

#### Scenario: Draft card excluded from citizen search
- **WHEN** a citizen question matches a draft citizen card strongly
- **THEN** that card is not returned and cannot appear in `bot_runs.sources` for that citizen run

### Requirement: Generation strictness follows audience
Citizen answers SHALL be short orientation drafts grounded only in published citizen-audience cards that satisfy document audience policy, SHALL NOT invent policy, and SHALL NOT attach files unless `citizen_use=attach`. Operator answers MAY be longer, MAY use operational cards and retrieved internal excerpts the actor may see, and MAY propose attachments when `internal_use` allows.

#### Scenario: Citizen summarize only
- **WHEN** `citizen_use=summarize_only` and a published citizen card covers the question
- **THEN** the WhatsApp reply contains drafted guidance without attaching the source file

#### Scenario: Operator may propose attach
- **WHEN** `audience=operator` and the document allows attach/share
- **THEN** the assistant result MAY include proposed attach document ids for note/task use
