# Adversarial re-audit - audience-aware-knowledge-policy (round 2)

**Reviewer session**: independent (writer != reviewer). Skill: `.cursor/skills/adversarial-review/SKILL.md`.
**Branch**: `cursor/audience-aware-knowledge-policy-472e` at `0a3ec88` (`fix(db): stop authenticated reads of operator bot drafts`).
**Prior reports**: `reports/adversarial-review.md` (FAIL: B1-B2, M1-M8), re-audit round 1 (FAIL: M-R1 only; its findings are folded in below), `reports/adversarial-fixes-round2.md` (claimed fix).
**Method**: read the CURRENT migration `20261202160000_bot_runs_select_guard.sql`, pgTAP `013_bot_runs_select_guard.test.sql`, every other reference to `bot_runs` in SQL and TypeScript (`rg`), the web repository and the docs. Re-ran `npm test` (101 files, 735 tests passed) and `tsc --noEmit` for `apps/web`, `packages/shared` and `worker` (clean; `next typegen` in `npm run typecheck` needs `NEXT_PUBLIC_SUPABASE_*` env, an environment issue, not a code issue).
**No Docker / Supabase** (`docker` is not installed): no SQL, pgTAP, curl, browser or live LM Studio run was possible. Every SQL verdict is "on paper".

## Verdict

**PASS WITH GAPS.**

No Blocker and no Major remains. The M-R1 fix closes the `bot_runs` leak by removing the read path instead of narrowing the policy. What is left is the NO_DOCKER gap (SQL never executed) plus minors.

## M-R1 re-check (the only open Major)

| Question | Result | Evidence |
|---|---|---|
| Is the broad policy gone? | Yes | Migration line 4: `drop policy if exists bot_runs_select_visible on public.bot_runs`. No later migration recreates it (160000 is the last file in `supabase/migrations`). |
| Can `authenticated` still `SELECT` the table? | No | Line 5: `revoke select on table public.bot_runs from public, anon, authenticated`. The original grant (`20261108200000_chatbot_llm.sql:422`, `grant select ... to authenticated`) was table-level, and the audience migration added no column-level grant, so the table-level revoke is sufficient. RLS stays enabled, so even a regrant would fall back to no policy = no rows. |
| Does any other path expose `bot_runs`? | No | `rg` over `supabase/`, `apps/`, `worker/`, `packages/`: only `list_bot_runs` (SECURITY DEFINER, filters `audience = 'citizen'`) and `list_operator_assistant_runs` (SECURITY DEFINER) read it for users. No view, no SECURITY INVOKER function, no realtime publication (`supabase_realtime` is only given `conversations`, `messages`, `conversation_events`). The web app only calls `list_bot_runs` (`infrastructure/repositories/knowledge.ts:72`); no `.from('bot_runs')` exists. |
| Is the operator-draft RPC correct? | Yes, on paper | Requires an operator-class role. Optional `p_conversation_id` must be in the caller's org and pass `conversation_visible_to_caller`. Rows require `org_id = current_org_id()`, `audience = 'operator'`, and `actor_user_id = auth.uid()` or role in (`admin`, `support`). `set search_path = ''`, all objects schema-qualified, execute revoked from `public, anon`. |
| Does `create or replace` of `list_bot_runs` clash with the earlier definition? | No | Same signature and same `returns table` columns as `20261202143000` (lines 433-471), so replace is legal; it is now a faithful re-statement. |
| Is the worker affected? | No | The worker writes and reads `bot_runs` with the service role (bypasses RLS and keeps its grants; the revoke touches only `public, anon, authenticated`). `record_operator_assistant_run` and `enqueue_assistant_ask` are SECURITY DEFINER. |
| Is there a test for the leak? | Yes (not executed) | pgTAP 013 (`plan(8)`, 8 assertions): `has_table_privilege` is false, `throws_ok 42501` on direct operator-draft select, citizen run still listed, drafts hidden from the thread RPC, other operator gets 0 drafts, area lead gets only their own, admin gets 2, admin thread RPC hides drafts. Seed data mirrors the 011 seed (same columns for `org_settings`, `whatsapp_lines`, `conversations`); conversation is in the operator's area so `conversation_visible_to_caller` should pass. Static test `rls-round2-bot-runs.test.ts` passes (3 tests). |
| Docs and spec aligned? | Yes | Spec scenarios, `design.md`, acceptance matrix row "Operator drafts are not readable through direct bot_runs SELECT" (PARTIAL), `ARCHITECTURE_SDD.md` (line 173), `STUDENT_DECISION_LOG.md` (line 18), `docs/data-model.md`. `tasks.md` and matrix do not claim execution. |

**M-R1: Closed on paper.**

## Re-check of earlier Blockers and Majors (no regression found)

| Id | Status | Note |
|---|---|---|
| B1 chunk and document body leak | Closed on paper | Unchanged since round 1: chunk SELECT revoked, document SELECT goes through the audience predicate. Round 2 touched only `bot_runs`. |
| B2 wrong bucket / storage key to `readFile` | Closed | Unit tests pass; live storage not run. |
| M1-M8 | Closed (M3, M5, M8 on paper) | No code in this round touches them. `git show --stat 0a3ec88` changes no worker file. |

## Remaining findings (none blocks archive)

| # | Severity | Finding | Suggested action |
|---|---|---|---|
| G1 | Gap (NO_DOCKER, honest) | pgTAP 010, 011, 012, 013, the 160000 migration itself, curl, browser, and a live LM Studio call were never executed. The SQL for B1, M8 and M-R1 is verified by reading only. | Run `npm run test:db` on a Docker machine, or record an explicit human acceptance. |
| m-R9 | Minor (design question) | `list_operator_assistant_runs` lets `support` read every operator draft in the org. A draft written by an area lead can quote a `restricted` excerpt of that lead's area, while support's own knowledge search excludes restricted documents (areas empty, not admin). So support can read, through a draft, text it could not retrieve itself. Spec and design state this on purpose ("admin and support"), support is already org-wide on conversations, and no UI calls the RPC yet. | Human decision: keep, or limit support to `citizen`-safe drafts or to the author. Record it in `design.md`. |
| m-R10 | Minor | `list_operator_assistant_runs` has no caller in the web app (documented in round-2 fixes). The panel shows the draft from the action response only, so the read path is untested end to end. | Wire a history query later, or leave as is. |
| m6 | Question | Policy semantics (org-wide `internal` with null area; area lead authority over citizen `attach`) are still not recorded as a decision. | Human decision. |
| m1 | Minor, documented | PDF text extraction is a stub; pasted `body_text` is the supported path. | None. |
| m-R2 | Minor | Backslash guard `like '%\%'` does not test for a backslash. | `position(E'\\' in v_storage) > 0`. |
| m-R3 | Minor | Storage prefix is org-scoped only; a rejected save leaves an uploaded orphan object. | Accept or clean up. |
| m-R4 | Minor | `assistant_ask` with `recordedRunId` is a no-op job. | Simplify later. |
| m-R5 | Minor | Composer attach is a raw UUID field; the attach branch skips `ensure_owner_for_reply`. | UX follow-up. |
| m-R6 | Minor | `isBundledLocalMediaPath` accepts any absolute path (not reachable by users; jobs are service-role only). | Allow-list a directory. |
| m-R8 | Minor | Ungrounded model drafts fall back to the excerpt without a log line. | Log `draft_ungrounded`. |
| m7 | Minor | A blocked citizen send still persists a `blocked` outbound row. | Follow-up. |

## Verification artifacts check

- `tasks.md`: honest (6.2, 6.3, 6.4, 6.6 stay unchecked with NO_DOCKER notes). 6.6 should be ticked only after the Docker run or an explicit human acceptance.
- Acceptance matrix: SQL rows PARTIAL; the new bot_runs row is PARTIAL and says "not executed". No overstated row found.
- `ARCHITECTURE_SDD.md` and `STUDENT_DECISION_LOG.md` are updated for this change (both mention the `bot_runs` read path).
- Tests: `npm test` 735 passed; `tsc --noEmit` clean for web, shared, worker. This proves the TypeScript and the static SQL string tests, not Postgres behavior.

## Archive recommendation

**Archive may proceed conditionally** (verdict PASS WITH GAPS), in this order:

1. **Before `/opsx:archive`**, either run `npm run test:db` (pgTAP 010-013) on a machine with Docker, or have the human owner accept the NO_DOCKER gap G1 in writing (one line in `tasks.md` 6.6 or the PR). The ACL core (B1, M8, M-R1) has only been read, never executed. If the Docker run fails, reopen the change and treat any pgTAP failure as a fix-before-archive item.
2. Decide m-R9 and m6 and note the decision in `design.md` (can be a one-line "accepted").
3. Confirm `ARCHITECTURE_SDD.md` and `STUDENT_DECISION_LOG.md` are in the archive commit (both present and current).
4. Remaining minors can be tracked as follow-ups; none needs a code change before archive.

Without step 1 the honest status is "ready to archive, not verified live".
