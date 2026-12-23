## 0. Setup and plan gate (MANDATORY - FIRST STEP)

- [x] 0.1 Wait for human OK on this proposal, specs, design, and tasks before any implementation
  - Evidence: product owner approved the plan on 2026-12-22 and explicitly deferred apply
- [ ] 0.2 Create feature branch `feature/institutional-knowledge-cards` from the approved plan branch
- [ ] 0.3 Confirm baseline: `extract-text.ts` PDF stub, `index_document`, `search_knowledge_chunks`, `/settings/knowledge`

## 1. Extractor benchmark gate (before cards)

- [ ] 1.1 Assemble the in-scope Epuyén digital set: ordinance, resolution, form with tables, document with annexes
- [ ] 1.2 Run candidate extractors and record D4 criteria: reviewable text, numbering, distinguishable tables, usable page references
- [ ] 1.3 Choose the extractor only after the benchmark report exists under `openspec/changes/institutional-knowledge-cards/reports/`
- [ ] 1.4 Do not start mass card generation until this gate passes

## 2. Contracts and extraction (TDD)

- [ ] 2.1 Add Zod schemas for sources, cards, card status, and citizen card search; failing tests first
- [ ] 2.2 Replace PDF stub behind `extractKnowledgeBody` without letting paste overwrite the original
- [ ] 2.3 Persist original, extracted text, and manual text as separate sources
- [ ] 2.4 Fail closed on extraction errors; keep the original; record the reason

## 3. Database, RLS, and SQL ACL

- [ ] 3.1 Migration for source separation and `knowledge_cards` plus card sources
- [ ] 3.2 SQL functions for card status transitions with expected state, `FOR UPDATE`, and history
- [ ] 3.3 `search_published_citizen_cards` (or equivalent) enforces published, in-date, citizen audience, and document policy in SQL
- [ ] 3.4 RLS and pgTAP: operator cannot publish; area lead publishes own area; draft cards excluded from citizen search
- [ ] 3.5 Keep `index_status` as processing only

## 4. Worker

- [ ] 4.1 `index_document` uses the new extractor and separate sources
- [ ] 4.2 Citizen `bot_reply` retrieves published cards only; no chunk fallback
- [ ] 4.3 Operator `assistant_ask` MAY use operational cards and allowed fragments
- [ ] 4.4 Measure ingest vs attention latency; isolate the process before scaling volume if needed

## 5. Web catalog and cards

- [ ] 5.1 `/settings/knowledge`: consult original + extracted text without creating a card
- [ ] 5.2 Review extracted text beside the original page
- [ ] 5.3 Create, correct, review, and publish cards; hide publish from operators and support
- [ ] 5.4 Show card status separately from `index_status`

## 6. Walkthrough gates (before mass cards)

- [ ] 6.1 Staff archive walkthrough: add, classify, find, and read a document with no card and no citizen conversation
- [ ] 6.2 Ordinance-to-attention walkthrough: extract, draft cards, publish, WhatsApp answers from the published card; draft cards stay blocked
- [ ] 6.3 Only after 6.1 and 6.2, allow additional card drafting for more documents

## 7. Docs (root + product)

- [ ] 7.1 Update `ARCHITECTURE_SDD.md` (EN)
- [ ] 7.2 Update `STUDENT_DECISION_LOG.md` (ES)
- [ ] 7.3 Update `docs/data-model.md` and `docs/flows.md`

## 8. Review and update existing unit tests (MANDATORY)

- [ ] 8.1 Update tests for extraction, catalog, bot-decision, assistant, and audience policy

## 9. Run unit tests and verify database state (MANDATORY)

- [ ] 9.1 Capture pre-test database baseline for knowledge documents, chunks, and cards
- [ ] 9.2 Run targeted unit tests for changed modules
- [ ] 9.3 Run required broader unit test suite
- [ ] 9.4 Verify post-test database state and restore if needed
- [ ] 9.5 Create report `openspec/changes/institutional-knowledge-cards/reports/YYYY-MM-DD-step-9-unit-test-and-db-verification.md`

## 10. Manual endpoint testing with curl (MANDATORY - AGENT MUST EXECUTE)

- [ ] 10.1 Ensure the app/API is running
- [ ] 10.2 Exercise catalog, card publish, and citizen retrieval RPCs or routes with curl
- [ ] 10.3 Test forbidden publish and draft-card exclusion
- [ ] 10.4 Restore database state after mutating tests
- [ ] 10.5 Write the curl report under `openspec/changes/institutional-knowledge-cards/reports/`

## 11. E2E testing (MANDATORY if applicable - AGENT MUST EXECUTE)

- [ ] 11.1 Run the staff archive walkthrough in the browser
- [ ] 11.2 Run the ordinance-to-attention walkthrough, including draft-card isolation
- [ ] 11.3 Restore test data and write the E2E report

## 12. Out of scope guards

- [ ] 12.1 Do not implement mass scanning, archive OCR, or faithful digital-copy certification
- [ ] 12.2 Do not add appointments, GDE/expedientes, or area citizen-bots
- [ ] 12.3 Do not fall back citizen WhatsApp to chunk search
- [ ] 12.4 Do not treat `index_status` as publication
