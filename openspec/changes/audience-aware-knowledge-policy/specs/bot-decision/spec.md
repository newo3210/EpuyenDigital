# bot-decision Specification (delta)

## Purpose
Citizen WhatsApp `bot_reply` remains the constrained public path: policy-filtered retrieval, grounded drafting via chat LLM when available, cite-or-handoff, no invention, no internal leakage.

## ADDED Requirements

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

## MODIFIED Requirements

### Requirement: Bot answers from knowledge with citations
When eligible, `bot_reply` SHALL answer using retrieved **citizen-eligible** knowledge chunks and SHALL include source citations according to `citizen_use` (title cite when allowed) in the outbound text and in `bot_runs.sources`. It SHALL NOT invent municipal policy outside retrieved content. Empty retrieval or confidence below threshold SHALL hand off with reason `low_confidence`.

#### Scenario: Answer cites a document
- **WHEN** a neighbor asks a question covered by an indexed public FAQ with cite permission
- **THEN** the outbound reply cites that document title and `bot_runs.decision` is `answered`

#### Scenario: Low confidence hands off
- **WHEN** retrieval confidence is below the configured citizen threshold
- **THEN** the bot sends at most one clarification or hands off with `low_confidence`, and does not invent an answer
