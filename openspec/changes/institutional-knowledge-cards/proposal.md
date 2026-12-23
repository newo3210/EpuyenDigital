## Why

The current knowledge path indexes documents. It does not yet turn an official municipal file into validated, audience-specific knowledge that Mesa de Entrada can use, and it does not let staff consult a catalogued document without treating the file as chatbot fuel. The PDF extractor still reads only literal `(...) Tj` strings, so most real PDFs fail unless a person pastes the body. There is no card, review, or publication step between “indexed” and “the citizen bot may use this.”

This change is the first technical evolution under the accepted program ceiling in `docs/proposals/municipal-information-vision.md`, with product decisions D1–D4 signed in `docs/proposals/decision-acta-knowledge-v1.md`.

Roadmap: **Phase 6 residuals / knowledge deepening** · Requirements: **BOT-01, BOT-02, BOT-03, BOT-06, BOT-13**. Extends archived `chatbot-llm` and `audience-aware-knowledge-policy`.

## What Changes

- Keep Next.js, the Node worker, Supabase, Storage, Auth/RLS, and `pgvector`.
- Replace the PDF stub with the extraction needed for internal consultation and card drafting, chosen by the D4 benchmark on real Epuyén digital files.
- Keep the original file intact. Store original, extracted text, and manual text as separate sources. Pasted text MUST NOT silently replace the original.
- Preserve pages, articles, and sections when the extractor can provide them.
- Let authorized staff find and consult a catalogued document and its extracted text without creating a knowledge card.
- Keep the document archive cycle independent from the card publication cycle. `index_status` remains a processing state, not a publication state.
- Add one knowledge-card entity with structured fields, audience, sources, validation, validity, and publication.
- Publish only after human validation. Admin MAY publish any card. The owning area lead MAY publish a card for an area they lead. Operators and support MUST NOT publish.
- Citizen WhatsApp v1 answers only from published, in-date, citizen-audience cards. If no published card covers the question, clarify or hand off. Do **not** fall back to citizen chunk search.
- Keep `knowledge_chunks` as evidence for staff review and operator depth. Cards orient; chunks and the original PDF verify for authorized staff.
- If real ingest affects attention latency, isolate the process before scaling volume.
- **BREAKING** for citizen WhatsApp: today’s citizen-eligible chunk answers stop. Until a published card exists for a topic, the bot clarifies or hands off.

Out of this change: mass scanning, archive OCR, faithful digital-copy certification, appointments, GDE/expedientes, area citizen-bots, fine-tuning, Qdrant, a second backend, and a citizen self-serve document library.

## Capabilities

### New Capabilities

- `knowledge-extraction`: reviewable extraction for consultation and cards, source separation, D4 benchmark, fail-closed fallback to separate manual text.
- `knowledge-cards`: structured institutional cards with audience, sources, validation, validity, publication ACL, and independent lifecycle from documents.
- `knowledge-retrieval-depth`: citizen WhatsApp uses published cards only; operator and staff tools MAY go deeper under existing audience and visibility rules.

### Modified Capabilities

- `knowledge-base`: ingest keeps original, extracted, and manual sources; indexing no longer treats pasted text as a silent override of the original.
- `knowledge-catalog`: staff can consult a catalogued document without a card; archive state stays independent of card publication; `index_status` is not publication.
- `audience-knowledge-policy`: citizen retrieval applies SQL-before-LLM filters to published cards; citizen WhatsApp does not retrieve chunks in v1.
- `bot-decision`: citizen answers use published citizen cards; missing or unpublished knowledge clarifies or hands off.
- `internal-bot-assistant`: operator drafts MAY use operational cards and deeper fragments the actor is allowed to see.
- `bot-runs`: citizen sources MAY cite published cards; they MUST NOT cite draft cards or citizen chunk fallback.

## Impact

- **DB:** extend `knowledge_documents` for source separation and archive consultation fields as designed; add a minimal card store; keep `knowledge_chunks`; keep `vector(1536)` unless an embedding migration is explicitly designed. Card publication transitions run in SQL.
- **Worker:** replace `extractKnowledgeBody` PDF handling; keep `index_document`; citizen `bot_reply` retrieves published cards; isolate ingest before scaling volume if attention latency suffers.
- **Web:** extend `/settings/knowledge` so staff can review extracted text beside the original, consult a catalogued document without a card, write or correct cards, and publish.
- **Docs after apply:** `ARCHITECTURE_SDD.md`, `STUDENT_DECISION_LOG.md`, `docs/data-model.md`, `docs/flows.md`.
- **Apply gate:** the plan was approved on 2026-12-22. Implementation still requires a second human OK before apply. Archive still requires a later human OK.
