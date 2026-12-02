# internal-bot-assistant Specification

## Purpose
Panel assistant for municipal operators and area leads: ask questions against the corpus with operator audience policy, draft answers, and optionally attach shareable files to notes, tasks, or handoff drafts—without auto-sending to the citizen WhatsApp channel.

## Requirements

### Requirement: Operators can ask the assistant in the panel
An authenticated operator or area lead SHALL submit a question with optional conversation/task context. The system SHALL run retrieval with `audience=operator` and return a draft answer, sources, confidence, and optional proposed attachments. Support MAY use a read-only ask if product enables it; support SHALL NOT attach or mutate knowledge.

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

### Requirement: Attach to note or task without WhatsApp send
When proposed documents allow attach/share for the actor, the operator SHALL attach them to an existing note or task (or create a note on a conversation) from the assistant result. That action SHALL NOT enqueue citizen WhatsApp outbound by itself.

#### Scenario: Attach to task for another area
- **WHEN** an operator attaches a shareable document to a task assigned to another area
- **THEN** the file is linked to the task and no citizen WhatsApp message is sent

### Requirement: Assistant does not bypass conversation bot pause rules for citizens
Using the internal assistant SHALL NOT cause citizen-facing `bot_reply` sends on paused/handed-off/owned conversations.

#### Scenario: Ask while thread claimed
- **WHEN** a conversation is claimed by a human and an operator uses the panel assistant about that case
- **THEN** only the panel draft is produced; no bot WhatsApp message is sent to the citizen
