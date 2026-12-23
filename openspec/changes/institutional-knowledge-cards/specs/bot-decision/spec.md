## MODIFIED Requirements

### Requirement: Bot answers from knowledge with citations
When eligible, `bot_reply` SHALL answer using retrieved **published citizen-audience cards** and SHALL include source citations according to `citizen_use` (title cite when allowed) in the outbound text and in `bot_runs.sources`. It SHALL NOT invent municipal policy outside retrieved published cards. It SHALL NOT answer from citizen chunk search in v1. Empty retrieval or confidence below threshold SHALL clarify or hand off with reason `low_confidence`.

#### Scenario: Answer cites a published card
- **WHEN** a neighbor asks a question covered by a published citizen card with cite permission
- **THEN** the outbound reply cites that card or its source title and `bot_runs.decision` is `answered`

#### Scenario: Low confidence hands off
- **WHEN** no published citizen card covers the question or confidence is below the configured citizen threshold
- **THEN** the bot sends at most one clarification or hands off with `low_confidence`, and does not invent an answer

### Requirement: Citizen path records audience on every run
Every citizen `bot_reply` execution SHALL insert a `bot_runs` row with `audience=citizen`, decision, sources (published citizen cards only), confidence, and model id (chat model or documented fallback).

#### Scenario: Citizen run tagged
- **WHEN** the WhatsApp bot answers or hands off
- **THEN** `bot_runs.audience` is `citizen` and sources reference only published citizen-audience cards

### Requirement: Constrained citizen drafting from filtered chunks
When eligible and retrieval returns published citizen-audience cards above threshold, the bot SHALL draft a short orientation answer grounded in those cards (chat LLM when configured; deterministic extractive fallback otherwise). It SHALL NOT use internal/restricted content. It SHALL NOT use unpublished cards. It SHALL NOT use citizen chunk search as a v1 fallback. It SHALL NOT invent procedures outside retrieved content.

#### Scenario: Answer without attachment
- **WHEN** a published citizen card covers the question with `citizen_use=summarize_only` or `cite_title`
- **THEN** the outbound WhatsApp text is drafted guidance and no knowledge file is attached

#### Scenario: Unpublished card does not draft
- **WHEN** the only matching card is `draft` or `in_review`
- **THEN** the bot does not draft from that card
