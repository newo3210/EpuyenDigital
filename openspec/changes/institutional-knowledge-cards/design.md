## Context

Archived `chatbot-llm` and `audience-aware-knowledge-policy` delivered `/settings/knowledge`, `knowledge_documents`, `knowledge_chunks`, audience SQL filters, `index_document`, citizen `bot_reply`, and the operator assistant. PDF extraction still lives in `worker/src/infrastructure/llm/extract-text.ts` and only reads literal `(...) Tj` streams. `index_document` currently lets `body_text` win over the original file. Citizen answers today come from `search_knowledge_chunks`.

This change implements the first evolution under the accepted vision ceiling and signed D1–D4. It does not implement mass scanning, archive OCR, or faithful digital-copy certification.

Related docs: `docs/proposals/municipal-information-vision.md`, `docs/proposals/decision-acta-knowledge-v1.md`, `docs/data-model.md`, `docs/flows.md`.

## Goals / Non-Goals

**Goals:**
- Reviewable extraction for internal consultation and card drafting.
- Original, extracted text, and manual text as separate sources.
- Staff consultation of a catalogued document without a card.
- One card entity with human publication, SQL ACL, and independent lifecycle.
- Citizen WhatsApp answers only from published citizen cards.
- Operator assistant keeps broader, ACL’d depth.
- Isolate ingest before scaling volume if attention latency suffers.

**Non-Goals:**
- Mass scanning, archive OCR, faithful digital-copy certification.
- Appointments, GDE/expedientes, area citizen-bots.
- Fine-tuning, Qdrant, a second backend.
- Citizen self-serve raw document library.
- Treating `index_status` as publication.

## Decisions

### D1 — Keep the current stack
Next.js, Node worker, Supabase, `pgvector`. Alternative considered: Python/FastAPI/Qdrant. Rejected: the corpus, ACL, and WhatsApp path already live here.

### D2 — Extraction is a benchmark, not a product name
Replace the PDF stub after a D4 benchmark on real Epuyén digital files. Alternative considered: pick Docling or `docling.rs` first. Rejected: quality is preserved administrative meaning, not a library name. The extractor stays behind the existing worker extraction boundary.

### D3 — Source separation
Stop letting pasted `body_text` silently replace the original. Persist original storage path, extracted text, and manual text as distinct sources. Alternative considered: keep paste-as-override. Rejected: reviewers cannot compare OCR/extraction with the original.

### D4 — Cards are one entity
One `knowledge_cards` store (name illustrative until migration) with sources, audience, status, validator, and validity. Alternative considered: eight knowledge tables. Rejected: first evolution needs one reviewable entity.

### D5 — Publication ACL
Admin publishes any card. Owning area lead publishes cards for areas they lead. Operators and support cannot publish. Matches signed D1 and current catalog write rules.

### D6 — Citizen WhatsApp is cards-only
Citizen `bot_reply` retrieves published, in-date, citizen-audience cards through SQL before the LLM. No chunk fallback. Alternative considered: cards first, then today’s chunk search. Rejected by signed D2.

### D7 — Operator depth stays
Operator assistant MAY use operational cards and allowed fragments. Staff catalog consultation reads originals and extracted text. Those paths stay off citizen WhatsApp.

### D8 — `index_status` is not publication
Keep `pending` / `indexing` / `ready` / `failed` as worker processing. Card status is a separate ladder. Document archive/catalog state is a third ladder.

### D9 — SQL owns card transitions
Publish, observe, expire, and archive run in SQL functions: expected state + `FOR UPDATE` + history row. RLS isolates by org/area. Application code does not write status columns.

### D10 — Worker isolation is conditional
If real ingest affects attention latency, isolate the process before scaling volume. Do not start with seven workers. Mass scan ingest is out of this change.

### D11 — Walkthrough gates before mass cards
Implementation MUST pass the extractor benchmark and both walkthroughs before generating cards in bulk: staff archive consultation without a card, and ordinance to WhatsApp with draft cards blocked.

## Clean Architecture mapping

| Layer | Responsibility | Concrete paths |
|---|---|---|
| Presentation | Catalog consultation, extraction review, card forms | `apps/web/src/app/(panel)/settings/knowledge/page.tsx`, `apps/web/src/presentation/knowledge/**` |
| Application / services | Card publication rules, retrieval order, extraction orchestration | `apps/web/src/features/knowledge/**`, `worker/src/jobs/{index-document,bot-reply,assistant-ask}.ts`, `packages/shared/src/**` |
| Infrastructure / repositories | Storage, RPCs, extractor adapter, SQL | `apps/web/src/infrastructure/repositories/knowledge.ts`, `worker/src/infrastructure/llm/**`, `worker/src/infrastructure/supabase-store.ts`, `supabase/migrations/**` |
| Contracts | Card, source, extraction, retrieval Zod schemas | `packages/shared/src/contracts/**` |

## Data model (illustrative)

`knowledge_documents` keeps the original. Add separate extracted/manual source fields or a source table as the migration decides. `index_status` stays processing-only.

`knowledge_cards` minimum fields: id, org, area, title, topic, audience, summary, structured JSON, validity, status, validated_by, validated_at.

`knowledge_card_sources`: card_id, document_id, page, section. Many-to-many.

Card statuses: `draft`, `in_review`, `observed`, `published`, `expired`, `archived`.

SQL functions (illustrative names): `publish_knowledge_card`, `set_knowledge_card_status`, `search_published_citizen_cards`. Citizen search MUST apply publication, validity, audience, and document policy in SQL.

RLS: same org; area leads limited to areas they lead for writes; citizen card search is service-role / definer as today’s chunk search.

## Zod / LLM contracts

- `knowledgeCardSchema`, `knowledgeCardStatusSchema`, `knowledgeCardAudienceSchema`
- `knowledgeSourceSchema` for original / extracted / manual
- `citizenCardSearchResultSchema`
- LLM output remains grounded: answer + cited card ids; reject unpublished ids

## Retrieval

1. Citizen WhatsApp: published citizen cards only → draft or clarify/handoff.
2. Operator assistant: operational cards, then allowed fragments.
3. Staff catalog: original + extracted text, no card required.

## Risks / Trade-offs

- [Citizen answers go quiet until cards exist] → signed D2; publish a first set of cards before relying on WhatsApp orientation.
- [Extractor still fails some digital PDFs] → fail closed; manual text stays a separate source.
- [Ingest delays `bot_reply`] → measure; isolate process before scaling volume.
- [Operators confuse `index_status=ready` with published] → UI and specs keep the states separate.

## Migration Plan

1. Add source-separation columns/tables without dropping originals.
2. Add card tables, RLS, and SQL transitions.
3. Switch citizen retrieval after published-card search exists.
4. Rollback: keep chunk search code path unused by citizen WhatsApp until cards-only is verified; do not delete originals.

## Open Questions

None for D1–D4. Deferred: area citizen-bots, appointments, mass scanning / archive OCR / faithful copy.
