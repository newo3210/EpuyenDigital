# Adversarial fixes round 1 — audience-aware-knowledge-policy

Branch: `cursor/audience-aware-knowledge-policy-472e`
Source verdict: `reports/adversarial-review.md` (FAIL).
This file records what changed. It is not a new adversarial review and it is not an archive gate.

## What was fixed

| Id | Change | Evidence |
|---|---|---|
| B1 | New migration revokes `SELECT` on `knowledge_chunks` for `authenticated` and replaces the org-wide document policy with `knowledge_document_visible_to_caller`. List and search stay on SECURITY DEFINER RPCs. | `supabase/migrations/20261202143000_knowledge_rls_storage_guards.sql`. Static test `rls-round1-migration.test.ts`. pgTAP `012_knowledge_rls_fixes.test.sql` asserts `42501` on direct chunk `SELECT`. |
| B2 | `index_document` downloads `knowledge-docs`. `send_outbound` passes those bytes to Evolution (`mediaBytes`). A storage key is not passed to `readFile`. A missing object is `STORAGE_READ_FAILED`. | `index-document.test.ts`, `citizen-attach.test.ts`. |
| M1 | Knowledge media requires `knowledgeDocumentId`. The path comes from the row and must start with the org id. An orphan storage key is `ORPHAN_MEDIA_PATH` and is persisted as blocked. Bundled absolute paths (location help) stay local files. | `sendOutboundJobSchema`, `citizen-attach.test.ts`, dry-run image test still passes. |
| M2 | The composer has an optional public document id. The action runs the citizen attach guard and calls `enqueue_citizen_knowledge_send`. The empty `sendMedia` stub is gone. | `citizen-knowledge-send.test.ts`, `message-composer.test.tsx`. |
| M3 | Upsert update uses `v_title`. | Static SQL test. pgTAP 012 covers admin update and area-lead own/foreign area. |
| M4 | Embedding HTTP failure or a non-1536 vector still stores text chunks with `index_status = ready` and `index_error` set. `LLM_EMBEDDING_TIMEOUT_MS` is in env. | `index-document.test.ts`, `.env.example`. |
| M5 | Chat defaults to no `response_format`. JSON is parsed from the message, including fences. Failures log `chat_draft_failed` and the draft falls back to the excerpt. | `chat-client.test.ts`. |
| M6 | The panel is the interactive assistant: env contract, timeout, optional 1536 query embedding, then `enqueue_assistant_ask` with `recordedRunId`. The worker still runs the full handler when that id is absent and does not draft twice when it is present. | `askAssistantAction`, `assistant-ask.test.ts`. |
| M7 | Tasks 6.2, 6.3, and 6.4 are unchecked. Unit tests are not a database, curl, or browser pass. | `tasks.md` section 6. |
| M8 | `storage_path` must start with `current_org_id()/` and must not contain `..`. Area and share ids must belong to the caller org. | Migration upsert. pgTAP 012. |
| m2 | Hits are filtered before `buildDraftUserPrompt`. | `bot-reply.test.ts`. |
| m3 | A draft with an empty or unknown citation id is discarded. The excerpt is capped. | `audience-policy.test.ts`. |
| m4 | `record_operator_assistant_run` checks conversation visibility. `list_bot_runs` returns `audience = citizen` only. Knowledge links select is no longer org-wide. | Migration SQL. Not executed. |
| m5 | Embedding, chat, and storage failures log a reason code. | Worker logs in the unit output. |
| m7 | Area leads do not see “Toda la organización” on the catalog form. | `knowledge-admin.test.tsx`. |
| m1 | PDF extract remains literal `(...) Tj`. Real compressed PDFs stay `PDF_TEXT_UNAVAILABLE`. Paste `body_text` is the supported path. | `extract-text.ts`, acceptance matrix. |

## Tests

`npm test`: 732 passed (100 files). Shared, web, and worker `tsc --noEmit` passed for the touched packages. `next typegen` was not run (it requires `NEXT_PUBLIC_SUPABASE_*`).

pgTAP 010, 011, and 012 were not executed. Docker / Supabase local is not available in this session (NO_DOCKER).

## Remaining gaps

- Live Postgres: direct `SELECT` denial, upsert update, storage-path rejection, and search after the new policies are unread SQL until `npm run test:db`.
- Live LM Studio call was not made. The client no longer sends `json_object` by default; compatibility with the host in `.env.example` is still unverified.
- Browser catalog, assistant, and composer flows were not opened.
- Curl against the RPCs was not run.
- Compressed PDF text extraction is still a stub.
- The panel records the operator draft itself and enqueues `assistant_ask` so the worker does not repeat it. A pending job without `recordedRunId` is the worker path. There is no poll of the worker result in the panel.
- Archive stays blocked until a later verify and a new adversarial review.

## Chosen paths

- New migration instead of editing `20261108200000_chatbot_llm.sql` or `20261202120000_audience_aware_knowledge.sql`.
- Interactive operator assistant stays in the panel server action. The worker job is enqueued from that action.
- Citizen file delivery is a job (`enqueue_citizen_knowledge_send`), not an Evolution call inside the server action.
