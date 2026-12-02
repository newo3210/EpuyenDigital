# Acceptance matrix — audience-aware-knowledge-policy

WHEN/THEN lines are copied from the delta specs. Status is honest: unit or static SQL versus live database, curl, and browser (NO_DOCKER).

## audience-knowledge-policy

### Reject citizen attach on internal doc

- **WHEN** an admin tries to save `visibility=internal` with `citizen_use=attach`
- **THEN** the upsert is rejected with a validation error and no row is changed
- **Status:** PARTIAL. Zod `knowledgePolicySchema` rejects the combo in shared tests. SQL check `knowledge_documents_citizen_attach_public` and pgTAP `INVALID_FIELD` are written and not executed (NO_DOCKER).

### Internal doc excluded from citizen search

- **WHEN** a citizen question matches an internal procedure document strongly
- **THEN** that document’s chunks are not returned and cannot appear in `bot_runs.sources` for that citizen run
- **Status:** PARTIAL. `bot-decision` and `bot_reply` tests: internal hit is filtered and sources stay empty. SQL search predicate not executed (NO_DOCKER).

### Cross-area share allowed

- **WHEN** an operator in area Acción Social asks about a document owned by Obras that lists Acción Social in `share_with_area_ids` and allows share
- **THEN** chunks from that document MAY be returned to the operator assistant
- **Status:** PARTIAL. `canShareCrossArea` / `filterHitsForAudience` unit tests pass. pgTAP operator search not executed (NO_DOCKER).

### Cross-area share denied

- **WHEN** an operator’s areas are not owners and not in `share_with_area_ids`
- **THEN** those chunks are not returned
- **Status:** PARTIAL. Same pure-function tests. Live RPC not executed (NO_DOCKER).

### Operator drafts are not world-readable

- **WHEN** an operator assistant run stores an internal excerpt on `bot_runs` for a conversation
- **THEN** another operator who can open that conversation cannot read the draft by direct `SELECT`
- **Status:** PARTIAL. Migration revokes authenticated `SELECT` and the static test asserts that revoke. pgTAP `013` asserts `42501` and is not executed (NO_DOCKER).

### Citizen summarize only

- **WHEN** `citizen_use=summarize_only` and retrieval hits
- **THEN** the WhatsApp reply contains drafted guidance without attaching the source file
- **Status:** PASS (unit). `decideBotReply` answer has no attach ids and no `Fuente:` line.

### Operator may propose attach

- **WHEN** `audience=operator` and the document allows attach/share
- **THEN** the assistant result MAY include proposed attach document ids for note/task use
- **Status:** PASS (unit). Operator decision and `assistant_ask` return proposed ids and enqueue no WhatsApp job. The panel also enqueues `assistant_ask` with `recordedRunId` so the worker does not draft a second time. Live worker not run (NO_DOCKER).

### Composer blocks internal file to citizen

- **WHEN** an operator tries to send an internal-only knowledge file on a citizen conversation
- **THEN** the send is rejected and no Evolution media call is made
- **Status:** PARTIAL. Unit tests reject an internal document before enqueue, and the composer posts an optional document id into `enqueue_citizen_knowledge_send`. The worker blocks the send before Evolution. Browser and live Evolution were not exercised (NO_DOCKER).

## bot-decision

### Citizen run tagged

- **WHEN** the WhatsApp bot answers or hands off
- **THEN** `bot_runs.audience` is `citizen` and sources reference only public_guidance-eligible chunks
- **Status:** PARTIAL. `bot_reply` test asserts `audience: "citizen"` on the store insert and empty sources for an internal hit. Insert RPC not executed (NO_DOCKER).

### Answer without attachment

- **WHEN** hits exist with `citizen_use=summarize_only` or `cite_title`
- **THEN** the outbound WhatsApp text is drafted guidance and no knowledge file is attached
- **Status:** PASS (unit).

### Answer cites a document

- **WHEN** a neighbor asks a question covered by an indexed public FAQ with cite permission
- **THEN** the outbound reply cites that document title and `bot_runs.decision` is `answered`
- **Status:** PASS (unit) for `cite_title` (`Fuente:` + decision `answered`). Live FAQ index not loaded (NO_DOCKER).

### Low confidence hands off

- **WHEN** retrieval confidence is below the configured citizen threshold
- **THEN** the bot sends at most one clarification or hands off with `low_confidence`, and does not invent an answer
- **Status:** PASS (unit) for the existing clarify-once / handoff tree. Threshold against a live corpus not run (NO_DOCKER).

## internal-bot-assistant

### Operator ask returns draft and sources

- **WHEN** an operator submits a question covered by indexed internal or public documents they may access
- **THEN** the response includes draft text and source references and a `bot_runs` (or equivalent assistant run) row with `audience=operator`
- **Status:** PARTIAL. `assistant_ask` and `runOperatorAsk` return draft and sources with `audience=operator`. `record_operator_assistant_run` is not executed (NO_DOCKER). Panel page not opened in a browser.

### Operator drafts are not readable through direct bot_runs SELECT

- **WHEN** another operator who can open the same conversation selects `bot_runs`
- **THEN** the select is denied and that assistant draft's answer and sources are not returned. `list_bot_runs` returns citizen runs only. `list_operator_assistant_runs` returns the draft to the asking operator, or to admin and support, and not to the other operator.
- **Status:** PARTIAL. Static SQL test covers the revoke, the citizen filter, and the author/admin predicate. pgTAP `013` is written and not executed (NO_DOCKER).

### Empty or low-confidence ask

- **WHEN** retrieval is empty or below the operator threshold
- **THEN** the assistant reports that it cannot answer from knowledge and does not invent municipal policy
- **Status:** PASS (unit). Empty operator hits hand off with `CANNOT_ANSWER_FROM_KNOWLEDGE` and no attach ids.

### Attach to task for another area

- **WHEN** an operator attaches a shareable document to a task assigned to another area
- **THEN** the file is linked to the task and no citizen WhatsApp message is sent
- **Status:** PARTIAL. `attach_shared_knowledge` SQL does not mention `send_outbound` (static test). Live link + task ACL not executed (NO_DOCKER).

### Ask while thread claimed

- **WHEN** a conversation is claimed by a human and an operator uses the panel assistant about that case
- **THEN** only the panel draft is produced; no bot WhatsApp message is sent to the citizen
- **Status:** PARTIAL. `assistant_ask` test asserts zero `send_outbound` jobs. Claimed-thread browser path not run (NO_DOCKER).

## knowledge-base

### PDF upload indexes

- **WHEN** an admin uploads an active public_guidance PDF and indexing succeeds
- **THEN** `storage_path` is set, chunks exist, and `index_status` is ready
- **Status:** PARTIAL. The index job reads bucket `knowledge-docs` in the memory store and marks literal `(...) Tj` PDFs ready. Compressed municipal PDFs still return `PDF_TEXT_UNAVAILABLE`; paste `body_text` is the supported path. Live storage was not executed (NO_DOCKER).

### Embedding search used when present

- **WHEN** chunks have embeddings and an audience search runs
- **THEN** results are ordered by similarity score and only policy-eligible documents appear
- **Status:** PARTIAL. A 1536-vector is stored. A failed call or any other length still indexes the text with `index_status = ready` and `index_error` set, so trigram search can run. SQL cosine was not executed (NO_DOCKER). The panel passes a query embedding into `operator_search_knowledge` when the embedding client is configured.

### Admin uploads and indexes

- **WHEN** an admin uploads an active PDF and reindex completes
- **THEN** `knowledge_chunks` exist for that document and `index_status` is ready
- **Status:** PARTIAL. Same as PDF upload. Catalog UI exists; browser not run (NO_DOCKER).

### Operator cannot upload

- **WHEN** an operator calls the knowledge upsert RPC
- **THEN** the call is rejected with `FORBIDDEN`
- **Status:** PARTIAL. SQL `knowledge_actor_can_write` and pgTAP assert this. Not executed (NO_DOCKER). Web actions allow admin and area lead only.

### Expired document excluded

- **WHEN** a document's `valid_until` is in the past
- **THEN** its chunks are not returned by retrieval
- **Status:** PARTIAL. `isKnowledgeDocumentInForce` unit coverage. Archived pgTAP 010 and new search predicate not executed (NO_DOCKER).

## knowledge-catalog

### Area lead uploads for own area

- **WHEN** an area lead registers an active PDF for an area they lead
- **THEN** a `knowledge_documents` row exists for that org/area and an index job is enqueued
- **Status:** PARTIAL. RPC allows `area_lead` for `current_area_ids()`. Page role includes area lead. Not executed (NO_DOCKER).

### Operator cannot upload

- **WHEN** an operator calls the knowledge upsert RPC
- **THEN** the call is rejected with `FORBIDDEN`
- **Status:** PARTIAL. Same as knowledge-base. NO_DOCKER.

### Filter by area

- **WHEN** an admin filters the catalog by area Obras
- **THEN** only documents owned by Obras (plus explicit org-wide entries if included by the filter) are returned
- **Status:** PARTIAL. UI passes `p_area_id` and `includeOrgWide: true`. pgTAP list count is written for the obras fixtures and not executed (NO_DOCKER).

### Deactivate removes from retrieval

- **WHEN** a document is set inactive and a search runs for either audience
- **THEN** none of its chunks are returned
- **Status:** PARTIAL. Search SQL requires `is_active`. Pause control is admin-only in the page. Not executed (NO_DOCKER).

### Reindex rebuilds chunks

- **WHEN** reindex is requested for a document with body or storage content
- **THEN** prior chunks are replaced, embeddings are written when the embedding client is configured, and `index_status` becomes ready or failed with a recorded reason
- **Status:** PARTIAL. Unit tests on the memory store rebuild chunks, read `knowledge-docs`, and keep text when embeddings fail. Live job queue not run (NO_DOCKER).

## whatsapp-outbound

### Public form attach allowed

- **WHEN** send_mode permits delivery and an operator attaches a public_guidance document with `citizen_use=attach`
- **THEN** the media outbound proceeds under the existing send_mode guard
- **Status:** PARTIAL. Unit test: production mode sends the bytes downloaded from `knowledge-docs` for the document row, and ignores a mismatched `mediaPath`. Live Evolution was not called (NO_DOCKER).

### Internal knowledge attach blocked

- **WHEN** an operator or bot attempts to send an internal knowledge file to a citizen phone
- **THEN** the send is rejected with a validation/authorization error and Evolution is not called
- **Status:** PARTIAL. Unit tests block an internal document and an orphan storage key before Evolution. No live Evolution call (NO_DOCKER).
