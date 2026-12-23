## MODIFIED Requirements

### Requirement: Every decision is logged
Every `bot_reply` execution SHALL insert exactly one `bot_runs` row for that attempt with decision, sources, confidence, model, latency, and token counts when available. Authenticated clients SHALL NOT insert, update, or delete `bot_runs`. Citizen sources SHALL cite published cards when a card was used. Citizen sources MUST NOT cite draft cards or a citizen chunk fallback.

#### Scenario: Answer creates a run
- **WHEN** the bot answers a question
- **THEN** a `bot_runs` row exists with `decision = answered` and non-empty sources when a published card was used

#### Scenario: Draft card is not a citizen source
- **WHEN** a citizen run hands off because only a draft card matched
- **THEN** `bot_runs.sources` does not include that draft card
