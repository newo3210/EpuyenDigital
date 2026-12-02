# Adversarial fixes round 2 — audience-aware-knowledge-policy

Branch: `cursor/audience-aware-knowledge-policy-472e`
Source verdict: `reports/adversarial-review-reaudit.md` (FAIL, M-R1 only).
This file records what changed. It is not a new adversarial review and it is not an archive gate.

## What was fixed

| Id | Change | Evidence |
|---|---|---|
| M-R1 | New migration revokes `SELECT` on `bot_runs` for `public`, `anon`, and `authenticated`, and drops `bot_runs_select_visible`. Thread history stays on `list_bot_runs` (`audience = citizen`). Operator drafts are read with `list_operator_assistant_runs`: the asking actor, or admin and support in the same org. Another operator who can open the conversation does not receive those rows. | `supabase/migrations/20261202160000_bot_runs_select_guard.sql`. Static test `rls-round2-bot-runs.test.ts`. pgTAP `013_bot_runs_select_guard.test.sql` asserts `42501` on `select answer, sources from bot_runs where audience = 'operator'`. Not executed. |

## Tests

`npm test`: 735 passed (101 files), including `rls-round2-bot-runs.test.ts`. pgTAP 013 was not executed. Docker / Supabase local was not used in this session (NO_DOCKER).

## Remaining gaps

- Live Postgres: the `42501` denial, the citizen-only thread RPC, and the author/admin split on `list_operator_assistant_runs` are unread SQL until `npm run test:db`.
- The panel does not call `list_operator_assistant_runs` yet. The safe read path exists; the assistant screen still shows the draft from the action response, not from a history query.
- Round-1 live gaps remain: pgTAP 010–012, curl, browser catalog/assistant/composer, and a live LM Studio call were not run.
- Compressed PDF text extraction is still a stub.
- This change is not archived.
