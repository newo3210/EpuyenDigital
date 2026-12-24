## Context

`institutional-knowledge-cards` replaced the `(...) Tj` stub with Poppler `pdftotext -layout`. D4 passed on Epuyén files that already carry a text layer. Image-only `1388 - 2026.pdf` failed closed. `splitPdfPages` currently drops empty pages, so a mixed file can hide a scan.

Signed D3 still keeps archive OCR out. This change does not add OCRmyPDF or PyMuPDF.

## Goals / Non-Goals

**Goals:**
- Keep Poppler `-layout`.
- Record every page, including empty ones.
- Show empty pages to staff.
- Persist pages on failed extraction.
- Fail closed only when no page has reviewable text.

**Non-Goals:**
- OCR fallback, derived OCR PDFs, `ocr_status`.
- Geometric `-tsv` / `-bbox-layout` storage.
- PyMuPDF.
- Table or article parsers.
- Treating extraction ready as publication.

## Decisions

### D1 — Keep Poppler
Alternative considered: switch to PyMuPDF for coordinates. Rejected: D4 already chose `-layout` on municipal annex pages, and PyMuPDF is AGPL or commercial. Geometry can wait.

### D2 — Page completeness over silent omission
`splitPdfPages` keeps empty pages and drops only the phantom page after a trailing form feed. Alternative considered: keep dropping blanks to shorten the consult view. Rejected: staff cannot review a page they cannot see.

### D3 — Ready means some reviewable text
A mixed PDF stays `ready` if any page has text. Empty pages remain visible. A fully empty extract stays `failed`. Alternative considered: fail the whole document if any page is empty. Rejected: later 2026 ordinances are usable even when a cover page is image-only, and staff still see the gap.

### D4 — Persist pages on failure
`set_knowledge_extraction` writes `extracted_pages` for both `ready` and `failed`. `extracted_text` still updates only on `ready`. Alternative considered: keep pages only on success. Rejected: an image-only scan should still show page slots beside the original.

## Clean Architecture mapping

| Layer | Responsibility | Concrete paths |
|---|---|---|
| Presentation | Empty-page consult copy | `apps/web/src/presentation/knowledge/knowledge-consult.tsx`, `apps/web/src/i18n/es-AR.ts` |
| Application / services | Indexing uses page-complete extract | `worker/src/jobs/index-document.ts` |
| Infrastructure / repositories | Poppler adapter, SQL page persist | `worker/src/infrastructure/llm/extract-text.ts`, `supabase/migrations/**` |
| Contracts | Page `{ page, text }` unchanged | existing extracted page shape |

## Data model

No new columns. `extracted_pages` JSON keeps `{ page, text }`. Empty `text` means the page had no extractable characters.

`set_knowledge_extraction(p_document_id, p_extracted_text, p_extracted_pages, p_status, p_error, p_extractor)` stores pages on `ready` and `failed`. Invalid status still raises `INVALID_FIELD`. Missing document still raises `NOT_FOUND`.

## Risks / Trade-offs

- [A mixed PDF looks ready while one page is blank] → consult lists the empty page; cards still need human review.
- [OCR remains unavailable] → signed D3; manual transcription stays a separate source.
- [`-layout` can still misalign a dense table] → staff compare with the original page; geometry is a later change.

## Migration Plan

1. Replace `set_knowledge_extraction` so failed extracts keep page rows.
2. Deploy worker page split and consult copy together.
3. Rollback: restore the previous function body; old extracts without empty pages remain readable.

## Open Questions

None. OCR and geometry stay deferred.
