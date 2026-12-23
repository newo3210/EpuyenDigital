## ADDED Requirements

### Requirement: Extraction serves consultation and cards
The system SHALL extract reviewable text from in-scope municipal documents so authorized staff can consult the catalog and so an area can draft knowledge cards. Extraction SHALL keep the original file intact. Mass scanning, archive OCR, and faithful digital-copy certification SHALL stay out of this change.

#### Scenario: Digital ordinance extracts for review
- **WHEN** an owning area lead uploads an in-scope digital ordinance PDF
- **THEN** the original remains in `knowledge-docs` and extracted text is stored as a separate source that a reviewer can compare with the original page

#### Scenario: Mass scan pipeline is out of scope
- **WHEN** a change request asks this evolution to certify a faithful digital copy of a scan or to run archive-scale OCR
- **THEN** that work is rejected as out of scope for this change

### Requirement: Sources stay separate
The system SHALL keep the original file, extracted text, and any manual transcription as distinct sources. Manual or pasted text MUST NOT silently replace the original file or overwrite extracted text.

#### Scenario: Manual text does not replace the original
- **WHEN** extraction fails and an authorized user pastes a transcription
- **THEN** the original storage object remains, the transcription is stored as a separate source, and the document is not treated as if the paste were the original

### Requirement: Extractor is chosen by municipal benchmark
The extractor used by this change SHALL be chosen by a benchmark on real Epuyén digital files: ordinance, resolution, form with tables, and document with annexes. The winning extractor MUST produce reviewable text, preserve article or section numbering when present, keep table columns distinguishable, and keep page references usable as card sources.

#### Scenario: Flattened table fails the benchmark
- **WHEN** a candidate extractor returns a table as a flat word stream
- **THEN** that candidate does not pass the D4 benchmark

### Requirement: Failed extraction fails closed
If extraction fails, the system SHALL keep the original file, mark extraction failed with a reason, and allow a manual transcription as a separate source. The system MUST NOT invent missing text. A card whose required source cannot be reviewed MUST NOT be published.

#### Scenario: Unreadable PDF stays unpublished as a card source
- **WHEN** extraction of a required source fails and no reviewed manual transcription exists
- **THEN** a card that depends on that source cannot be published
