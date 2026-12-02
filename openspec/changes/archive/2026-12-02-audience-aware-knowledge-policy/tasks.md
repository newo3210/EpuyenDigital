## 0. Setup

- [x] 0.1 Create/switch branch `cursor/audience-aware-knowledge-policy-472e` from latest `main`
  - Evidence: `git branch --show-current` → `cursor/audience-aware-knowledge-policy-472e` (not switched)
- [x] 0.2 Confirm baseline: archived chatbot-llm knowledge tables + env placeholders `LLM_CHAT_*` / `LLM_EMBEDDING_*`
  - Evidence: migration `20261108200000_chatbot_llm.sql`, `packages/shared/src/infrastructure/env.ts`

## 1. Contracts + pure policy (TDD)

- [x] 1.1 Add Zod enums/schemas for visibility, citizen_use, internal_use, audience; reject invalid combos in unit tests
  - Path: `packages/shared/src/contracts/**` or `domain/audience-policy.ts`
- [x] 1.2 Pure functions: `isDocumentEligibleForAudience`, `canAttachToCitizen`, `canShareCrossArea` with failing tests first
- [x] 1.3 Extend `decideBotReply` (or sibling) inputs with audience + policy-filtered hits; citizen never sees internal sources — TDD

## 2. Database + RLS

- [x] 2.1 Migration: policy columns on `knowledge_documents`, `share_with_area_ids` (array or junction), `bot_runs.audience`, checks for invalid citizen attach
- [x] 2.2 Replace/extend `search_knowledge_chunks` with audience + actor area params; keep service_role-only execute for worker search
- [x] 2.3 SECURITY DEFINER RPCs for upsert/list/set active/reindex with admin + area-lead rules; revoke client writes
- [x] 2.4 pgTAP: citizen search excludes internal; cross-area deny/allow; operator cannot upsert; support cannot upsert

## 3. Worker — index + LLM clients

- [x] 3.1 Embedding + chat LLM clients (OpenAI-compatible) reading `LLM_CHAT_*` / embedding env; dry-run friendly errors
- [x] 3.2 `index_document`: PDF/text extract → chunk → embed → `replace_knowledge_chunks`; status ready/failed
- [x] 3.3 `bot_reply`: pass `audience=citizen`; use policy search; draft via chat LLM grounded on hits; record audience on `bot_runs`; attach only if citizen attach allowed
- [x] 3.4 Internal assistant job/handler (`assistant_ask` or equivalent): `audience=operator`; return draft + proposed attaches; no WhatsApp send

## 4. Web — catalog + assistant + leakage guard

- [x] 4.1 Knowledge catalog UI: list/filter by area/flags; upload PDF/text; activate/reindex; i18n es-AR
- [x] 4.2 Internal assistant UI (panel): ask → draft → attach to note/task actions
- [x] 4.3 Composer/outbound guard: reject internal knowledge files on citizen threads (server action + tests)

## 5. Docs (root + product)

- [x] 5.1 Update `ARCHITECTURE_SDD.md` (EN) for audience-aware knowledge + assistant flows
- [x] 5.2 Update `STUDENT_DECISION_LOG.md` (ES) data-flow, why dual audience, output control
- [x] 5.3 Update `docs/data-model.md` and `docs/flows.md` marks for policy fields and assistant
- [x] 5.4 Update `.env.example` with chat/embedding vars and short comments

## 6. Mandatory verification

- [x] 6.1 Review and update existing unit tests affected by bot-decision / knowledge / outbound
- [ ] 6.2 Run unit tests + DB verification; write report under `openspec/changes/audience-aware-knowledge-policy/reports/`
  - Evidence: unit tests were run (`reports/unit-tests.md`). pgTAP was not executed: NO_DOCKER (`reports/db-verification.md`). The combined gate is open until Postgres runs.
- [ ] 6.3 Manual endpoint/RPC testing with curl (agent-executed); report in `reports/`
  - BLOCKED/NO_DOCKER. `reports/curl.md` records that no API process and no curl ran.
- [ ] 6.4 E2E browser (catalog + assistant + citizen dry_run path) when stack available; honest NO_DOCKER gap otherwise
  - BLOCKED/NO_DOCKER. `reports/e2e-browser.md` is a panel-component note, not a browser pass.
- [x] 6.5 Acceptance matrix from specs (WHEN/THEN copied literally)
  - Evidence: `reports/acceptance-matrix.md`
- [x] 6.6 Adversarial review in a **new session** (writer ≠ reviewer)
  - Evidence: `reports/adversarial-review.md` + `reports/adversarial-review-reaudit.md` PASS WITH GAPS; human accepted NO_DOCKER 2026-12-02

## 7. Out of scope guards

- [x] 7.1 Do not implement fine-tuning or weight training
  - Evidence: no training job or weight artifact. LLM is HTTP chat/embeddings only.
- [x] 7.2 Do not add a separate operator WhatsApp bot line in this change
  - Evidence: assistant records a panel run and does not enqueue `send_outbound`.
- [x] 7.3 Do not build full mass-import DMS unless explicitly approved as in-scope addendum
  - Evidence: catalog is single-document upload/register only.

## 8. Adversarial fixes (round 1)

Source: `reports/adversarial-review.md` (FAIL). Check a box only after the evidence line is true.

- [x] 8.1 **B1** Revoke authenticated direct SELECT on `knowledge_chunks`. Restrict `knowledge_documents` SELECT with the operator audience predicate so internal/restricted bodies are not org-wide. pgTAP: JWT operator cannot read internal chunk content. List/search stay on SECURITY DEFINER RPCs.
  - Evidence: migration `20261202143000_knowledge_rls_storage_guards.sql`; static test `rls-round1-migration.test.ts`; pgTAP `012_knowledge_rls_fixes.test.sql` (written, not executed: NO_DOCKER).
- [x] 8.2 **B2** Index reads bucket `knowledge-docs` (the upload bucket). Citizen outbound downloads those bytes and passes a buffer to Evolution. A storage key is not a local `readFile` path. Storage failures use `STORAGE_READ_FAILED`.
  - Evidence: `index-document.test.ts` reads `knowledge-docs` and ignores `animal-media`; a missing object sets `STORAGE_READ_FAILED`. `citizen-attach.test.ts` sends `mediaBytes` and `fileName`.
- [x] 8.3 **M1** Knowledge `send_outbound` requires `knowledgeDocumentId`, derives `storage_path` from the row, runs `canAttachToCitizen`, and rejects an orphan storage key in `mediaPath`.
  - Evidence: `sendOutboundJobSchema` issues `ORPHAN_MEDIA_PATH`. Citizen-attach tests block the orphan key and ignore a mismatched `mediaPath`.
- [x] 8.4 **M2** Composer can enqueue a citizen knowledge send through the guard. The empty `sendMedia` stub is gone.
  - Evidence: `deliverCitizenKnowledgeFile` enqueues the document id and skips internal files. `message-composer.test.tsx` shows the optional field. The action calls `enqueue_citizen_knowledge_send`.
- [x] 8.5 **M3** Upsert update assigns `title = v_title`. pgTAP covers admin update and area-lead own/foreign area.
  - Evidence: static test asserts `set title = v_title`. pgTAP 012 covers the update paths (not executed: NO_DOCKER).
- [x] 8.6 **M4** Embedding failure or a non-1536 vector still stores text chunks with `index_status = ready` and records the reason. Trigram search can run. `LLM_EMBEDDING_TIMEOUT_MS` exists.
  - Evidence: `index-document.test.ts` keeps chunks `ready` with `EMBEDDING_FAILED` and `EMBEDDING_DIMENSIONS`. `.env.example` documents `LLM_EMBEDDING_TIMEOUT_MS`.
- [x] 8.7 **M5** Chat completions do not require `response_format: json_object`. JSON is parsed from message content. A chat failure is logged and the draft falls back to extractive text.
  - Evidence: `chat-client.test.ts` asserts no `response_format` and parses fenced JSON. Failures log `chat_draft_failed`.
- [x] 8.8 **M6** The panel assistant is the interactive path (timeout, env contract, query embedding when the client is configured). It enqueues `assistant_ask` with `recordedRunId` so the worker does not draft twice. Jobs without that id still run the full handler.
  - Evidence: `askAssistantAction` uses `parseLlmClientEnv`, `completeOpenAiJson`, optional `p_query_embedding`, then `enqueue_assistant_ask`. `assistant-ask.test.ts` skips a second draft when `recordedRunId` is set.
- [x] 8.9 **M7** Tasks 6.2–6.4 stay unchecked: unit tests are not a database, curl, or browser gate. Live pgTAP/curl/E2E remain NO_DOCKER.
  - Evidence: section 6 boxes 6.2, 6.3, and 6.4 are `[ ]` with BLOCKED/NO_DOCKER notes.
- [x] 8.10 **M8** `storage_path` must start with `current_org_id()/`. Area ids and share targets must belong to the caller org. Area-lead write rules stay in `knowledge_actor_can_write`.
  - Evidence: upsert in `20261202143000_knowledge_rls_storage_guards.sql`. Static test checks the prefix. pgTAP 012 rejects a foreign-org path (not executed: NO_DOCKER).
- [x] 8.11 **Minors** Filter hits before the prompt (m2). Reject ungrounded citation ids and truncate the extractive fallback (m3). Log LLM/storage failures (m5). Validate area ownership (m9). Hide org-wide catalog option for area leads (m7). `list_bot_runs` shows citizen runs. Assistant runs check conversation visibility (m4). PDF extract stays literal-`Tj` only; paste `body_text` is the supported path for real PDFs (m1).
  - Evidence: `bot-reply.test.ts` keeps internal text out of the prompt. `audience-policy.test.ts` drops an unknown citation. `knowledge-admin.test.tsx` hides the org-wide option for area leads. SQL filters `list_bot_runs` to citizen runs. `extract-text.ts` documents the PDF limit.

## 9. Adversarial fixes (round 2)

Source: `reports/adversarial-review-reaudit.md` (FAIL, M-R1). Check a box only after the evidence line is true.

- [x] 9.1 **M-R1** Authenticated clients cannot `SELECT` `bot_runs`. `list_bot_runs` stays citizen-only for the thread. Operator drafts are read with `list_operator_assistant_runs` by the asking actor, or by admin and support. pgTAP: an operator JWT who can open the conversation gets `42501` on direct `SELECT` of operator-audience rows.
  - Evidence: migration `20261202160000_bot_runs_select_guard.sql`; static test `rls-round2-bot-runs.test.ts`; pgTAP `013_bot_runs_select_guard.test.sql` (written, not executed: NO_DOCKER).
