# bot-decision Specification

## Purpose
Citizen WhatsApp `bot_reply`: silent rules, privacy, hours, policy-filtered retrieval, grounded drafting (chat LLM or extractive fallback), cite-or-handoff, no invention, no internal leakage. Synced from archive `2026-12-02-audience-aware-knowledge-policy`.

## Requirements

### Requirement: Bot answers from knowledge with citations
When eligible, `bot_reply` SHALL answer using retrieved **citizen-eligible** knowledge chunks and SHALL include source citations according to `citizen_use` (title cite when allowed) in the outbound text and in `bot_runs.sources`. It SHALL NOT invent municipal policy outside retrieved content. Empty retrieval or confidence below threshold SHALL hand off with reason `low_confidence`.

#### Scenario: Answer cites a document
- **WHEN** a neighbor asks a question covered by an indexed public FAQ with cite permission
- **THEN** the outbound reply cites that document title and `bot_runs.decision` is `answered`

#### Scenario: Low confidence hands off
- **WHEN** retrieval confidence is below the configured citizen threshold
- **THEN** the bot sends at most one clarification or hands off with `low_confidence`, and does not invent an answer

### Requirement: Human ownership silences the bot
While a conversation has a human owner or `bot_state` is `paused` or `handoff`, `bot_reply` SHALL record `silent` and SHALL NOT send a citizen-facing answer. Global `bot_paused` or `BOT_KILL_SWITCH` SHALL likewise force silent (and SHALL leave or place the conversation in queue without a new answer).

#### Scenario: Claimed thread is silent
- **WHEN** an operator has claimed the conversation and the neighbor writes again
- **THEN** `bot_runs.decision` is `silent` and no bot WhatsApp text is sent

### Requirement: Privacy notice on first contact
On the first eligible inbound for a conversation, before other Q&A, the bot SHALL send the privacy notice (Ley 25.326) once and record that fact so it is not repeated for that conversation.

#### Scenario: First message gets privacy
- **WHEN** a new conversation receives its first citizen text and the bot is eligible
- **THEN** the privacy notice is sent once and subsequent turns do not resend it

### Requirement: Out of hours informs and hands off
Outside business hours the bot SHALL send the out-of-hours message, hand off with reason `out_of_hours`, and leave the case in queue.

#### Scenario: Message after hours
- **WHEN** a citizen writes outside configured business hours and the bot is eligible
- **THEN** they receive the hours message and the conversation is queued for humans

### Requirement: Handoff ack is once per episode
When handing off, the bot SHALL send a single citizen acknowledgement for that queue episode. Additional citizen messages during the same handoff episode SHALL NOT send another ack.

#### Scenario: Second message during handoff
- **WHEN** the bot already handed off and the citizen writes again before a human claims
- **THEN** no second handoff ack is sent and `bot_runs.decision` is `silent` or equivalent non-ack

### Requirement: Citizen path records audience on every run
Every citizen `bot_reply` execution SHALL insert a `bot_runs` row with `audience=citizen`, decision, sources (citizen-eligible only), confidence, and model id (chat model or documented fallback).

#### Scenario: Citizen run tagged
- **WHEN** the WhatsApp bot answers or hands off
- **THEN** `bot_runs.audience` is `citizen` and sources reference only public_guidance-eligible chunks

### Requirement: Constrained citizen drafting from filtered chunks
When eligible and retrieval returns citizen-eligible hits above threshold, the bot SHALL draft a short orientation answer grounded in those hits (chat LLM when configured; deterministic extractive fallback otherwise). It SHALL NOT use internal/restricted chunks. It SHALL NOT invent procedures outside retrieved content.

#### Scenario: Answer without attachment
- **WHEN** hits exist with `citizen_use=summarize_only` or `cite_title`
- **THEN** the outbound WhatsApp text is drafted guidance and no knowledge file is attached
