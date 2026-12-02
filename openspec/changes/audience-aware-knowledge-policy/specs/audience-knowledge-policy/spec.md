# audience-knowledge-policy Specification

## Purpose
Enforce dual-audience use of one municipal knowledge corpus: constrained citizen drafting vs broader internal operator use, including file share rules.

## Requirements

### Requirement: Documents carry audience-use policy
Each knowledge document SHALL declare `visibility` (`public_guidance` | `internal` | `restricted`), `citizen_use` (`none` | `summarize_only` | `cite_title` | `attach`), and `internal_use` (including summarize/cite/attach/share_cross_area as applicable), plus optional `share_with_area_ids`. Invalid combinations SHALL be rejected at write time (e.g. `citizen_use=attach` with non-public visibility).

#### Scenario: Reject citizen attach on internal doc
- **WHEN** an admin tries to save `visibility=internal` with `citizen_use=attach`
- **THEN** the upsert is rejected with a validation error and no row is changed

### Requirement: Citizen retrieval is strictly filtered
For `audience=citizen`, retrieval SHALL include only active, in-date, same-org chunks whose document has `visibility=public_guidance` and `citizen_use` other than `none`. Internal and restricted documents SHALL NEVER be returned on the citizen path.

#### Scenario: Internal doc excluded from citizen search
- **WHEN** a citizen question matches an internal procedure document strongly
- **THEN** that document’s chunks are not returned and cannot appear in `bot_runs.sources` for that citizen run

### Requirement: Operator retrieval is broader but still ACL’d
For `audience=operator`, retrieval MAY include internal documents when `internal_use` allows and the actor’s areas match ownership or `share_with_area_ids` (or an explicit org-wide internal allow). Restricted documents SHALL require admin or explicitly shared access as defined in design; they SHALL NOT be world-readable to all operators.

#### Scenario: Cross-area share allowed
- **WHEN** an operator in area Acción Social asks about a document owned by Obras that lists Acción Social in `share_with_area_ids` and allows share
- **THEN** chunks from that document MAY be returned to the operator assistant

#### Scenario: Cross-area share denied
- **WHEN** an operator’s areas are not owners and not in `share_with_area_ids`
- **THEN** those chunks are not returned

#### Scenario: Operator drafts are not world-readable
- **WHEN** an operator assistant run stores an internal excerpt on `bot_runs` for a conversation
- **THEN** another operator who can open that conversation cannot read the draft by direct `SELECT`

### Requirement: Generation strictness follows audience
Citizen answers SHALL be short orientation drafts grounded only in citizen-eligible chunks, SHALL NOT invent policy, and SHALL NOT attach files unless `citizen_use=attach`. Operator answers MAY be longer, MAY quote retrieved internal excerpts, and MAY propose attachments when `internal_use` allows.

#### Scenario: Citizen summarize only
- **WHEN** `citizen_use=summarize_only` and retrieval hits
- **THEN** the WhatsApp reply contains drafted guidance without attaching the source file

#### Scenario: Operator may propose attach
- **WHEN** `audience=operator` and the document allows attach/share
- **THEN** the assistant result MAY include proposed attach document ids for note/task use

### Requirement: Delivery prevents citizen leakage
The system SHALL NOT send internal or restricted storage objects to citizen WhatsApp (bot or composer). Attempts SHALL fail with a clear error and SHALL NOT call Evolution for that attachment.

#### Scenario: Composer blocks internal file to citizen
- **WHEN** an operator tries to send an internal-only knowledge file on a citizen conversation
- **THEN** the send is rejected and no Evolution media call is made
