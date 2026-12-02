# knowledge-catalog Specification

## Purpose
Municipal official document catalog organized by area, with activation and reindex lifecycle for a large corpus.

## Requirements

### Requirement: Documents belong to an area catalog
The system SHALL store each knowledge document with an owning `area_id` (or an explicit org-wide catalog marker), title, source kind (`pdf` | `text` | `faq` | `url`), optional storage path, and indexing status. Admins SHALL manage any area. Area leads SHALL manage documents owned by areas they lead. Operators and support SHALL NOT create or mutate documents.

#### Scenario: Area lead uploads for own area
- **WHEN** an area lead registers an active PDF for an area they lead
- **THEN** a `knowledge_documents` row exists for that org/area and an index job is enqueued

#### Scenario: Operator cannot upload
- **WHEN** an operator calls the knowledge upsert RPC
- **THEN** the call is rejected with `FORBIDDEN`

### Requirement: Catalog is listable and filterable
Authenticated admins and area leads SHALL list documents filtered by area, visibility, active flag, and index status. Support MAY list metadata only. Operators SHALL NOT see `restricted` document bodies; they MAY see titles needed for assistant citations when policy allows.

#### Scenario: Filter by area
- **WHEN** an admin filters the catalog by area Obras
- **THEN** only documents owned by Obras (plus explicit org-wide entries if included by the filter) are returned

### Requirement: Activate, deactivate, and reindex
Admins and owning area leads SHALL activate or deactivate a document and SHALL trigger reindex. Deactivated or expired (`valid_until` in the past) documents SHALL NOT be retrieved for any audience.

#### Scenario: Deactivate removes from retrieval
- **WHEN** a document is set inactive and a search runs for either audience
- **THEN** none of its chunks are returned

#### Scenario: Reindex rebuilds chunks
- **WHEN** reindex is requested for a document with body or storage content
- **THEN** prior chunks are replaced, embeddings are written when the embedding client is configured, and `index_status` becomes ready or failed with a recorded reason
