# Adversarial re-audit - audience-aware-knowledge-policy

**Reviewer session**: independent (writer != reviewer). Skill: `.cursor/skills/adversarial-review/SKILL.md`.
**Branch**: `cursor/audience-aware-knowledge-policy-472e` at `dbaff3d` (round-1 fixes `0311187` + docs).
**Prior review**: `reports/adversarial-review.md` (FAIL: B1-B2, M1-M8, m1-m9).
**Claimed fixes**: `reports/adversarial-fixes-round1.md`, `tasks.md` section 8.
**Method**: read the CURRENT code, the new migration `20261202143000_knowledge_rls_storage_guards.sql`, pgTAP 012, the worker jobs, the web actions and the shared contracts. Re-ran `npm test` (100 files, 732 tests passed) and `tsc --noEmit` for `worker`, `packages/shared` and `apps/web` (clean). **No Docker / Supabase**: no SQL, pgTAP, curl, browser or live LM Studio run was possible. Every SQL verdict below is "on paper".

## Verdict

**FAIL (narrow)**. All 2 prior Blockers and all 8 prior Majors are fixed on paper. One new Major remains: the `m4` fix is incomplete and leaves operator assistant drafts (which can quote internal or restricted excerpts) readable by any user who can open the conversation, through a direct `bot_runs` SELECT. Per the skill, one Major keeps the verdict at FAIL. It is a small SQL fix. The rest is `PASS WITH GAPS` material (NO_DOCKER and minors).

Archive is **not advisable yet** (see the end).

## Re-check of prior Blockers and Majors

| Id | Prior finding | Status now | Evidence in current code |
|---|---|---|---|
| B1 | Any org member could `SELECT` every document body and chunk | **Closed on paper** | `20261202143000...sql`: `drop policy knowledge_chunks_select_org` + `revoke select on knowledge_chunks from public, anon, authenticated`. `knowledge_documents_select_org` is dropped and replaced by `knowledge_documents_select_audience`, which calls the SECURITY DEFINER wrapper `knowledge_document_visible_to_caller` (operator predicate, caller areas, admin flag). `rg` finds no `from('knowledge_chunks')` in `apps/`. pgTAP 012 has `42501` on direct chunk select and 0-row checks for a restricted document of another area. **Not executed.** |
| B2 | Index read the wrong bucket; citizen send passed a storage key to `readFile` | **Closed on paper** | `index-document.ts` reads `readStorage(path, { bucket: KNOWLEDGE_DOCS_BUCKET })` and sets `STORAGE_READ_FAILED` (no swallowed `EMPTY_DOCUMENT`). `supabase-store.ts` `readStorage` takes `options.bucket`. `send-outbound.ts` downloads bytes from `knowledge-docs` and calls `evolution.sendImage({ mediaBytes, mime, fileName })`. `evolution/client.ts` uses bytes first and `readFile` only for a bundled local path. Unit tests `index-document.test.ts` and `citizen-attach.test.ts` pass. Live storage and Evolution not run. |
| M1 | Worker guard was opt-in and bypassable | **Closed** | `sendOutboundJobSchema.superRefine` rejects a non-bundled `mediaPath` without `knowledgeDocumentId` (`ORPHAN_MEDIA_PATH`). `handleSendOutbound` blocks that case (also on schema failure), loads the document, checks `orgId`, `canAttachToCitizen`, org prefix on `storage_path`, and ignores the payload `mediaPath` when a document id exists. Tests: id with mismatched path, orphan key, internal document. Residual: see m-R6. |
| M2 | Composer action was dead code with an empty `sendMedia` | **Closed** | `sendComposerTextAction` calls `sendCitizenKnowledgeFileAction` when `knowledgeDocumentId` is posted. The action reads `get_knowledge_attach_policy`, runs the guard, and calls `enqueue_citizen_knowledge_send` (SQL re-checks visibility, attach flags, expiry, org-owned path, conversation visibility; payload carries no `mediaPath`). The stub is gone. UX is a raw UUID text input (m-R5). |
| M3 | `set title = title` ambiguity on update | **Closed on paper** | Migration upsert uses `v_title` and `set title = v_title`. pgTAP 012 covers admin update, area-lead own area, foreign area `FORBIDDEN`. Not executed. |
| M4 | Wrong embedding dimension or failure made the document unsearchable | **Closed** | `index-document.ts` keeps text chunks with `embedding = null`, sets `ready` and records `EMBEDDING_FAILED` / `EMBEDDING_DIMENSIONS` in `index_error`; logs `embedding_skipped`. `LLM_EMBEDDING_TIMEOUT_MS` exists in `env.ts`, `worker/src/index.ts`, `.env.example`. Panel and assistant job only pass a vector of length 1536. |
| M5 | `json_object` always sent | **Closed on paper** | `openai-compatible.ts` defaults to plain text, parses fenced or embedded JSON, and retries as text on HTTP 400 when `json_object` was requested. `LLM_CHAT_RESPONSE_FORMAT` default `text`. Unit test asserts no `response_format`. Live LM Studio call not made (NO_DOCKER-class gap). |
| M6 | Panel bypassed the job, raw `fetch`, no timeout | **Closed (design smell remains)** | `askAssistantAction` uses the shared client with `parseLlmClientEnv`, timeout and an optional query embedding (`p_query_embedding` on `operator_search_knowledge`). The job is enqueued with `recordedRunId` so the worker does not draft twice. Residual: m-R4. |
| M7 | `tasks.md` ticked gates that never ran | **Closed** | 6.2, 6.3, 6.4, 6.6 are `[ ]` with BLOCKED / NO_DOCKER notes. The matrix labels SQL rows PARTIAL. The 8.9 checkbox only records that the unchecking happened. |
| M8 | `storage_path` was caller-controlled | **Closed for org scope, partial for area scope** | Upsert requires `storage_path like current_org_id() || '/%'`, rejects `..`, validates `p_area_id` and each share id against the org (m9 closed). pgTAP 012 covers a foreign-org path, a foreign-org area and a foreign-org share. Residual: m-R2, m-R3. |

### Prior minors

| Id | Status |
|---|---|
| m1 PDF extract | Open and honest. Documented limitation, paste `body_text` is the supported path. |
| m2 filter before prompt | Closed (`bot-reply.ts` and `assistant-ask.ts` call `filterHitsForAudience` before `buildDraftUserPrompt`; test added). |
| m3 citation grounding | Closed (`draftIsGrounded`, excerpt cap). Side effect: a model that omits `citationChunkIds` always falls back to the excerpt. |
| m4 auditability | **Not closed** for direct table reads. See M-R1. |
| m5 observability | Closed (reason-coded logs, distinct `STORAGE_READ_FAILED`). |
| m6 policy semantics | Open. Still needs a human decision (org-wide `internal` with null area; area lead authorizing `attach`). Not recorded as a decision in `design.md`. |
| m7 UX | Half closed. Org-wide option hidden for area leads. A blocked citizen send still persists a `blocked` outbound row (worker `block()` and orphan branch). |
| m8 pgTAP 010 | Not executed. 010 seeds `ready` documents, so a regression is unlikely on paper. |
| m9 org validation of areas | Closed on paper. |

## New and remaining findings

| # | Severity | Area | Finding | Evidence | Suggested fix |
|---|---|---|---|---|---|
| M-R1 | **Major** | RLS / leakage (incomplete m4 fix) | `bot_runs_select_visible` (set in `20261202120000...sql` lines 861-884) first branch allows any row whose `conversation_id` is a conversation the caller can see, with no audience check. `authenticated` still has `grant select on public.bot_runs` (`20261108200000_chatbot_llm.sql` line 422). `record_operator_assistant_run` accepts a `p_conversation_id` and stores operator `answer` and `sources`. An admin or lead who asks the panel assistant from a conversation therefore writes a draft that may quote an internal or restricted excerpt, and every other user who can open that conversation can read it with `from('bot_runs').select('answer,sources')`. The round-1 fix only filtered `list_bot_runs` to `audience = 'citizen'`. This is the same privilege class as B1 and contradicts "SHALL NOT be world-readable to all operators". | `20261202143000...sql` lines 433-472 (RPC filtered) versus the unchanged policy; `rg "on public.bot_runs"` shows no later policy or revoke. pgTAP 012 has no `bot_runs` read test. | **SQL**: change the policy so the conversation branch also requires `audience = 'citizen'`, and keep the operator branch (`actor_user_id = auth.uid()` or admin/support). Add pgTAP: operator B cannot select operator run of operator A on a shared conversation. Update the acceptance matrix row "Ask while thread claimed". |
| m-R2 | Minor | SQL | Backslash guard is ineffective: `v_storage like '%\%'` uses the default LIKE escape, so the pattern means "ends with a literal `%`", not "contains a backslash". Harmless on Supabase storage, but the check does what its author did not intend. | Migration upsert, storage checks. | Use `position(E'\\' in v_storage) > 0`. |
| m-R3 | Minor | Storage ownership | Prefix is org-scoped only. An area lead could still point a document of their area at another area's object path in the same org if the path is known (UUID-prefixed, not guessable). The web action also uploads with the service role before the RPC authorizes the area, so a rejected save leaves an orphan object. | Migration upsert; `features/knowledge/actions.ts` (upload, then RPC; no cleanup). | Accept as residual or require the path to match an object created by that request; delete the upload when the RPC fails. |
| m-R4 | Minor | Assistant design | `assistant_ask` enqueued with `recordedRunId` is a no-op job (returns an empty outcome and records nothing). If `enqueue_assistant_ask` fails after the run was recorded, the user sees an error although the run exists. No consumer reads the worker result. | `assistant-ask.ts` lines 35-46; `askAssistantAction` end. | Either stop enqueueing when the panel already answered, or make the job the single path. Not a leak. |
| m-R5 | Minor | UX | The composer attach is a free-text document id field with no catalog picker, and the attach branch skips `ensure_owner_for_reply`. | `message-composer.tsx` lines 41-49; `outbound/actions.ts` lines 34-38. | Pick from `list_knowledge_documents` filtered to `citizen_use = attach`; claim the thread. |
| m-R6 | Minor | Defense in depth | `isBundledLocalMediaPath` accepts any absolute path, so a `send_outbound` job with `mediaPath: "/etc/..."` and no document id would still be read from disk. Only the service role and SECURITY DEFINER RPCs insert jobs (`jobs` has RLS enabled and no client policies), so it is not reachable by users today. | `jobs.ts` line 22; `send-outbound.ts` line 81. | Allow-list the bundled asset directory in the worker instead of any absolute path. |
| m-R7 | Minor | Verification | The whole SQL surface (new 500-line migration, pgTAP 010, 011, 012, the search predicate, RLS, upsert update path) was never executed. This is the main risk left after the code review. | `reports/db-verification.md`, `adversarial-fixes-round1.md` "Remaining gaps". | Run `npm run test:db` with Docker before archive. See also curl, browser, LM Studio live call. |
| m-R8 | Minor | LLM output | Because a draft without `citationChunkIds` is discarded, small local models that ignore that field will always produce the raw excerpt, and the failure is not logged. | `audience-policy.ts` `draftIsGrounded` and `composeGroundedReply`. | Log `draft_ungrounded` so the gap is visible. |

## Verification artifacts check

- `tasks.md`: honest (6.2, 6.3, 6.4, 6.6 unchecked). Section 8 boxes are ticked with evidence that is unit or static-SQL only, each note says "not executed: NO_DOCKER" where it applies.
- Acceptance matrix: SQL-dependent rows PARTIAL; no row overstated now. Missing rows: direct `bot_runs` SELECT, and `list_bot_runs` audience filter.
- `ARCHITECTURE_SDD.md` and `STUDENT_DECISION_LOG.md` were updated for the round-1 behavior (direct SELECT revoked, `knowledge-docs`, `enqueue_citizen_knowledge_send`, `recordedRunId`). They do not mention the `bot_runs` read path.
- Test results: `npm test` 732 passed, type checks clean. This confirms the TypeScript and the static SQL string tests, not Postgres behavior.

## Remaining issues table (summary)

| Id | Severity | Blocks archive |
|---|---|---|
| M-R1 `bot_runs` direct SELECT leaks operator drafts tied to a conversation | **Major** | Yes |
| m-R7 SQL, pgTAP, curl, browser, LM Studio never executed | Gap (NO_DOCKER, honest) | Needs human OK or a Docker run |
| m6 policy semantics decision | Question | Human decision |
| m1 PDF text extraction is a stub | Minor (documented) | No |
| m-R2, m-R3, m-R4, m-R5, m-R6, m-R8, m7 blocked row | Minor | No |

## Archive recommendation

**Do not archive yet.**

1. Fix M-R1 in a new migration (spec scenario first: "Operator drafts are not readable through direct `bot_runs` SELECT by other conversation viewers"), then add the pgTAP case. This is the only Major left.
2. Run `npm run test:db` (pgTAP 010, 011, 012) on a machine with Docker. If that cannot happen, the human must explicitly accept the NO_DOCKER gap in writing, because the ACL core (B1 and M8 in particular) is only verified on paper.
3. Make the m6 decision (org-wide `internal` with null area; area lead authority over citizen `attach`) and record it in `design.md`.
4. Re-run this re-audit in a fresh session. Expected result after step 1 and an accepted or closed NO_DOCKER gap: **PASS WITH GAPS**.

`tasks.md` 6.6 stays unchecked until that final session.
