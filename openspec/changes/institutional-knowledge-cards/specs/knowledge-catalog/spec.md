## ADDED Requirements

### Requirement: Staff can consult a catalogued document without a card
Authorized admins and owning area leads SHALL find a catalogued document and read the original plus extracted text without creating a knowledge card. Catalog consultation SHALL follow area and visibility rules. Card publication MUST NOT be a prerequisite for that consultation.

#### Scenario: Area lead reads extracted text without a card
- **WHEN** an area lead opens a catalogued document for an area they lead and no card exists
- **THEN** the original and extracted text are available for consultation

### Requirement: Archive state is independent of card publication
Document archive or catalog state SHALL move independently of card status. A catalogued document MAY have no card. Publishing a card MUST NOT replace cataloguing of the original. `index_status` SHALL remain a processing state and MUST NOT be displayed or stored as publication state.

#### Scenario: Catalogued document needs no card
- **WHEN** a document is classified and catalogued and no card is created
- **THEN** authorized staff can still list and open it

#### Scenario: Ready index is not publication
- **WHEN** `index_status` becomes `ready`
- **THEN** no card is published by that status change alone

## MODIFIED Requirements

### Requirement: Catalog is listable and filterable
Authenticated admins and area leads SHALL list documents filtered by area, visibility, active flag, and index status. Support MAY list metadata only. Operators SHALL NOT see `restricted` document bodies; they MAY see titles needed for assistant citations when policy allows. The list SHALL NOT treat `index_status` as a publication or card state. Authorized staff SHALL open a listed document for consultation without creating a card.

#### Scenario: Filter by area
- **WHEN** an admin filters the catalog by area Obras
- **THEN** only documents owned by Obras (plus explicit org-wide entries if included by the filter) are returned
