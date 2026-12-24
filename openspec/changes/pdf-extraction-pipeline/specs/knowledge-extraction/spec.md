## MODIFIED Requirements

### Requirement: Extraction serves consultation and cards
The system SHALL extract reviewable text from in-scope municipal documents so authorized staff can consult the catalog and so an area can draft knowledge cards. Extraction SHALL keep the original file intact. The extractor SHALL remain Poppler `pdftotext -layout` unless a later benchmark replaces it. Mass scanning, archive OCR, and faithful digital-copy certification SHALL stay out of this change.

#### Scenario: Digital ordinance extracts for review
- **WHEN** an owning area lead uploads an in-scope digital ordinance PDF
- **THEN** the original remains in `knowledge-docs` and extracted text is stored as a separate source that a reviewer can compare with the original page

#### Scenario: Mass scan pipeline is out of scope
- **WHEN** a change request asks this evolution to certify a faithful digital copy of a scan or to run archive-scale OCR
- **THEN** that work is rejected as out of scope for this change

### Requirement: Failed extraction fails closed
If extraction fails, the system SHALL keep the original file, mark extraction failed with a reason, and allow a manual transcription as a separate source. The system MUST NOT invent missing text. A card whose required source cannot be reviewed MUST NOT be published.

#### Scenario: Unreadable PDF stays unpublished as a card source
- **WHEN** extraction of a required source fails and no reviewed manual transcription exists
- **THEN** a card that depends on that source cannot be published

## ADDED Requirements

### Requirement: Extraction records every page
The system SHALL store one `extracted_pages` entry per PDF page, in page order, including pages whose extracted text is empty. A trailing form feed MUST NOT create an extra empty page. Empty page text MUST stay empty.

#### Scenario: Mixed PDF keeps the blank page
- **WHEN** a PDF has a text page followed by a page with no text layer
- **THEN** `extracted_pages` contains both pages, the blank page keeps its page number, and extraction is `ready` because reviewable text exists

#### Scenario: Image-only PDF fails closed and still lists pages
- **WHEN** every page of a stored PDF lacks a text layer
- **THEN** extraction is `failed` with `PDF_TEXT_UNAVAILABLE`, the original remains, no text is invented, and stored pages stay available for staff review when the extractor returned them

### Requirement: Staff can see pages without text
Authorized staff consulting a catalogued document SHALL see each stored page, including a page with no extracted text. The UI SHALL say that the page has no reviewable text. `extraction_status=ready` SHALL NOT be treated as publication or as proof that every page was read.

#### Scenario: Consult shows a page with no text
- **WHEN** staff open `/settings/knowledge/[documentId]` for a mixed PDF whose second page has empty extracted text
- **THEN** the consult view lists page 2 and states that the page has no reviewable text
