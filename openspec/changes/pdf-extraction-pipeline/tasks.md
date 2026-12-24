## 0. Setup and plan gate (MANDATORY - FIRST STEP)

- [x] 0.1 Record the product-owner “continuar” on 2026-12-24 as the apply go-ahead for this hardening
- [x] 0.2 Create branch `cursor/pdf-extraction-pipeline-23ac` from `cursor/institutional-knowledge-cards-7d1d`
- [x] 0.3 Confirm baseline: Poppler `-layout` drops empty pages in `splitPdfPages`

## 1. Contracts and extraction (TDD)

- [x] 1.1 Add failing tests: mixed PDF keeps the empty page; trailing form feed does not add a page; all-empty extract fails closed
  - Evidence: targeted tests failed before the split/UI change, then passed.
- [x] 1.2 Keep every page in `splitPdfPages` and fail closed only when joined text is empty
- [x] 1.3 Persist `extracted_pages` on failed extraction
  - Evidence: `supabase/migrations/20261224160000_pdf_extraction_pages.sql`
- [x] 1.4 Show empty pages in the consult UI with Spanish copy

## 2. Review and update existing unit tests (MANDATORY)

- [x] 2.1 Update extraction, index-document, and consult tests for empty pages

## 3. Run unit tests and verify database state (MANDATORY)

- [x] 3.1 Capture pre-test database baseline when a live database exists
  - Not available: `NO_DOCKER`.
- [x] 3.2 Run targeted unit tests for extraction and consult
- [x] 3.3 Run required broader unit test suite
  - Evidence: `npm test` → 106 files, 765 tests, pass
- [x] 3.4 Verify post-test database state and restore if needed
  - No live database to restore.
- [x] 3.5 Create report `openspec/changes/pdf-extraction-pipeline/reports/2026-12-24-step-3-unit-test-and-db-verification.md`

## 4. Manual endpoint testing with curl (MANDATORY - AGENT MUST EXECUTE)

- [ ] 4.1 Ensure the app/API is running when a live stack exists
- [ ] 4.2 Exercise document consult for a mixed or failed extraction when a live stack exists
- [ ] 4.3 Restore database state after mutating tests
- [x] 4.4 Write the curl report under `openspec/changes/pdf-extraction-pipeline/reports/`
  - Report records `NO_DOCKER`. Live curl remains open.

## 5. E2E testing (MANDATORY if applicable - AGENT MUST EXECUTE)

- [ ] 5.1 Open `/settings/knowledge/[documentId]` and confirm an empty page is visible when a live stack exists
- [x] 5.2 Restore test data and write the E2E report
  - Report records `NO_DOCKER`. Consult coverage is the unit test. No test data was written.

## 6. Docs (root + product)

- [x] 6.1 Update `ARCHITECTURE_SDD.md` (EN)
- [x] 6.2 Update `STUDENT_DECISION_LOG.md` (ES)
- [x] 6.3 Update `docs/data-model.md` and `docs/flows.md`

## 7. Out of scope guards

- [x] 7.1 Do not add OCR, OCRmyPDF, PyMuPDF, or geometric storage
- [x] 7.2 Do not treat `extraction_status=ready` as publication
- [x] 7.3 Do not invent text for empty pages
