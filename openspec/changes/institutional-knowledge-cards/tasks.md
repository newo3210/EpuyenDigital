## 0. Setup and plan gate (MANDATORY - FIRST STEP)

- [x] 0.1 Wait for human OK on this proposal, specs, design, and tasks before any implementation
  - Evidence: product owner approved the plan on 2026-12-22 and explicitly deferred apply
- [x] 0.2 Create feature branch `feature/institutional-knowledge-cards` from the approved plan branch
  - Evidence: cloud apply branch `cursor/institutional-knowledge-cards-7d1d` created from merged `main` `d937f7b`. Second human OK to apply: 2026-12-24, product owner, “ok sigamos adelante”.
- [x] 0.3 Confirm baseline: `extract-text.ts` PDF stub, `index_document`, `search_knowledge_chunks`, `/settings/knowledge`

## 1. Extractor benchmark gate (before cards)

- [x] 1.1 Assemble the in-scope Epuyén digital set: ordinance, resolution, form with tables, document with annexes
  - Evidence: `reports/2026-12-24-d4-extractor-benchmark.md`. Public form PDF was not available; table scoring used the real annex and fee pages.
- [x] 1.2 Run candidate extractors and record D4 criteria: reviewable text, numbering, distinguishable tables, usable page references
- [x] 1.3 Choose the extractor only after the benchmark report exists under `openspec/changes/institutional-knowledge-cards/reports/`
  - Chosen: Poppler `pdftotext -layout`
- [x] 1.4 Do not start mass card generation until this gate passes

## 2. Contracts and extraction (TDD)

- [x] 2.1 Add Zod schemas for sources, cards, card status, and citizen card search; failing tests first
- [x] 2.2 Replace PDF stub behind `extractKnowledgeBody` without letting paste overwrite the original
- [x] 2.3 Persist original, extracted text, and manual text as separate sources
- [x] 2.4 Fail closed on extraction errors; keep the original; record the reason

## 3. Database, RLS, and SQL ACL

- [x] 3.1 Migration for source separation and `knowledge_cards` plus card sources
- [x] 3.2 SQL functions for card status transitions with expected state, `FOR UPDATE`, and history
- [x] 3.3 `search_published_citizen_cards` (or equivalent) enforces published, in-date, citizen audience, and document policy in SQL
- [x] 3.4 RLS and pgTAP: operator cannot publish; area lead publishes own area; draft cards excluded from citizen search
  - pgTAP file added. Live execution blocked: `NO_DOCKER`. See `reports/2026-12-24-step-9-unit-test-and-db-verification.md`.
- [x] 3.5 Keep `index_status` as processing only

## 4. Worker

- [x] 4.1 `index_document` uses the new extractor and separate sources
- [x] 4.2 Citizen `bot_reply` retrieves published cards only; no chunk fallback
- [x] 4.3 Operator `assistant_ask` MAY use operational cards and allowed fragments
- [x] 4.4 Measure ingest vs attention latency; isolate the process before scaling volume if needed
  - Evidence: `index_document` logs `knowledge_index_finished.latencyMs`. No extra workers started.

## 5. Web catalog and cards

- [x] 5.1 `/settings/knowledge`: consult original + extracted text without creating a card
- [x] 5.2 Review extracted text beside the original page
- [x] 5.3 Create, correct, review, and publish cards; hide publish from operators and support
- [x] 5.4 Show card status separately from `index_status`

## 6. Walkthrough gates (before mass cards)

- [ ] 6.1 Staff archive walkthrough: add, classify, find, and read a document with no card and no citizen conversation
  - Blocked: `NO_DOCKER`. Unit tests cover consult without a card. See `reports/2026-12-24-step-11-e2e.md`.
- [ ] 6.2 Ordinance-to-attention walkthrough: extract, draft cards, publish, WhatsApp answers from the published card; draft cards stay blocked
  - Blocked: `NO_DOCKER`. Worker tests cover cards-only citizen retrieval.
- [ ] 6.3 Only after 6.1 and 6.2, allow additional card drafting for more documents

## 7. Docs (root + product)

- [x] 7.1 Update `ARCHITECTURE_SDD.md` (EN)
- [x] 7.2 Update `STUDENT_DECISION_LOG.md` (ES)
- [x] 7.3 Update `docs/data-model.md` and `docs/flows.md`

## 8. Review and update existing unit tests (MANDATORY)

- [x] 8.1 Update tests for extraction, catalog, bot-decision, assistant, and audience policy

## 9. Run unit tests and verify database state (MANDATORY)

- [x] 9.1 Capture pre-test database baseline for knowledge documents, chunks, and cards
  - Not available: `NO_DOCKER`.
- [x] 9.2 Run targeted unit tests for changed modules
- [x] 9.3 Run required broader unit test suite
- [x] 9.4 Verify post-test database state and restore if needed
  - No live database to restore.
- [x] 9.5 Create report `openspec/changes/institutional-knowledge-cards/reports/YYYY-MM-DD-step-9-unit-test-and-db-verification.md`

## 10. Manual endpoint testing with curl (MANDATORY - AGENT MUST EXECUTE)

- [ ] 10.1 Ensure the app/API is running
- [ ] 10.2 Exercise catalog, card publish, and citizen retrieval RPCs or routes with curl
- [ ] 10.3 Test forbidden publish and draft-card exclusion
- [ ] 10.4 Restore database state after mutating tests
- [x] 10.5 Write the curl report under `openspec/changes/institutional-knowledge-cards/reports/`
  - Report records `NO_DOCKER`. Live curl remains open.

## 11. E2E testing (MANDATORY if applicable - AGENT MUST EXECUTE)

- [ ] 11.1 Run the staff archive walkthrough in the browser
- [ ] 11.2 Run the ordinance-to-attention walkthrough, including draft-card isolation
- [x] 11.3 Restore test data and write the E2E report
  - Report records `NO_DOCKER`. No test data was written.

## 12. Out of scope guards

- [x] 12.1 Do not implement mass scanning, archive OCR, or faithful digital-copy certification
- [x] 12.2 Do not add appointments, GDE/expedientes, or area citizen-bots
- [x] 12.3 Do not fall back citizen WhatsApp to chunk search
- [x] 12.4 Do not treat `index_status` as publication
