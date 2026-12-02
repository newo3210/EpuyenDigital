# knowledge-base Specification

## Purpose
Organization knowledge corpus with area catalog fields, audience policy, PDF/text ingest into private Storage, and embedding-backed retrieval with trigram fallback. Synced from archive `2026-12-02-audience-aware-knowledge-policy`.

## Requirements

### Requirement: Admin manages knowledge documents
An admin SHALL upload or register official documents (PDF, text, FAQ) for the organization, set `area_id`, audience policy fields, optional `valid_until`, activate or deactivate them, and trigger reindex. Area leads SHALL do the same for areas they lead. Support and operators SHALL NOT mutate the knowledge base. Support MAY read document metadata.

#### Scenario: Admin uploads and indexes
- **WHEN** an admin uploads an active PDF and reindex completes
- **THEN** `knowledge_chunks` exist for that document and `index_status` is ready

#### Scenario: Operator cannot upload
- **WHEN** an operator calls the knowledge upsert RPC
- **THEN** the call is rejected with `FORBIDDEN`

### Requirement: Retrieval uses only active in-date chunks
RAG retrieval SHALL consider only chunks whose document is `is_active`, not past `valid_until`, and belongs to the caller's organization, **and** SHALL apply the audience policy predicate for the requested audience. Optional area filter MAY narrow results but SHALL NOT return another organization's chunks.

#### Scenario: Expired document excluded
- **WHEN** a document's `valid_until` is in the past
- **THEN** its chunks are not returned by retrieval

### Requirement: PDF and text ingest into knowledge Storage
Admins and owning area leads SHALL upload PDF or text bodies into the private `knowledge-docs` bucket (or register text body) and enqueue indexing. Support and operators SHALL NOT upload.

#### Scenario: PDF upload indexes
- **WHEN** an admin uploads an active public_guidance PDF and indexing succeeds
- **THEN** `storage_path` is set, chunks exist, and `index_status` is ready

### Requirement: Embeddings preferred for retrieval
When an embedding client is configured, `index_document` SHALL persist chunk embeddings and retrieval SHALL prefer cosine similarity over active eligible chunks. When embeddings are unavailable, the system SHALL fall back to text/trigram search and SHALL still exclude ineligible documents by policy.

#### Scenario: Embedding search used when present
- **WHEN** chunks have embeddings and an audience search runs
- **THEN** results are ordered by similarity score and only policy-eligible documents appear
