## MODIFIED Requirements

### Requirement: Retrieval uses only active in-date chunks
Chunk retrieval SHALL consider only chunks whose document is `is_active`, not past `valid_until`, and belongs to the caller's organization, **and** SHALL apply the audience policy predicate for the requested audience. Optional area filter MAY narrow results but SHALL NOT return another organization's chunks. Citizen WhatsApp v1 SHALL NOT use chunk retrieval as an answer source. Operator and staff chunk retrieval remains available under audience policy.

#### Scenario: Expired document excluded
- **WHEN** a document's `valid_until` is in the past
- **THEN** its chunks are not returned by retrieval

#### Scenario: Citizen WhatsApp does not retrieve chunks
- **WHEN** citizen `bot_reply` searches for an answer
- **THEN** it does not use `search_knowledge_chunks` as the citizen answer source

### Requirement: PDF and text ingest into knowledge Storage
Admins and owning area leads SHALL upload PDF or text bodies into the private `knowledge-docs` bucket and enqueue indexing. Support and operators SHALL NOT upload. The original object SHALL remain intact. Extracted text and manual text SHALL be stored as separate sources. A registered text body MUST NOT silently replace an uploaded original.

#### Scenario: PDF upload indexes
- **WHEN** an admin uploads an active public_guidance PDF and indexing succeeds
- **THEN** `storage_path` is set, the original object remains, extracted text is stored separately, chunks exist, and `index_status` is ready

#### Scenario: Pasted text is a separate source
- **WHEN** an area lead pastes a transcription for a document that already has an original file
- **THEN** the original storage path is unchanged and the paste is stored as manual text
