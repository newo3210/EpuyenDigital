## Why

`institutional-knowledge-cards` chose Poppler `pdftotext -layout` after the D4 benchmark. That extractor reads an existing text layer and keeps annex columns reviewable. It still drops pages that have no text. A mixed PDF can then look fully extracted while a scanned page is missing from `extracted_pages`. Staff cannot see which page needs a manual transcription.

This follow-up keeps Poppler as the extractor. It records every page, including pages with no text layer. Archive OCR, OCRmyPDF, PyMuPDF, and geometric `-tsv` storage stay out until a later product decision.

Roadmap: **Phase 6 residuals / knowledge deepening** · Requirements: **BOT-01, BOT-02, BOT-13**.

## What Changes

- Keep Poppler `pdftotext -layout` as the production extractor.
- Persist every PDF page in `extracted_pages`, including pages whose text is empty.
- Mark extraction `ready` only when at least one page has reviewable text. Keep the original file.
- Fail closed when every page lacks text. Do not invent missing text.
- Show empty pages in `/settings/knowledge/[documentId]` so staff can compare them with the original.
- Persist page rows even when extraction fails, so a scan still shows its page count.
- Leave `index_status` as processing only. Extraction ready is not publication.

## Capabilities

### New Capabilities

- None.

### Modified Capabilities

- `knowledge-extraction`: page-complete extraction records, mixed-PDF visibility, fail-closed only when no page has text. Capability lives in the unarchived `institutional-knowledge-cards` delta until that change is archived.

## Impact

- Worker: `worker/src/infrastructure/llm/extract-text.ts`, `index-document`.
- SQL: `set_knowledge_extraction` stores pages on both `ready` and `failed`.
- Web: consult UI for empty pages.
- Out of scope: OCR fallback, PyMuPDF, `-tsv` / `-bbox-layout` persistence, table parsers, mass scanning, faithful copy.
