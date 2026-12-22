# DRAFT proposal: institutional knowledge cards

> **Status:** draft, not approved.  
> **Kind:** standalone design input, written in OpenSpec proposal shape.  
> **Not an active change:** this file does **not** live under `openspec/changes/` and MUST NOT be applied, verified, or archived.  
> **Merge target:** a future OpenSpec change that extends the archived `chatbot-llm` and `audience-aware-knowledge-policy` baselines, after human OK.  
> **Date:** 2026-12-22  
> **Roadmap (if approved):** Phase 6 residuals · BOT-01, BOT-02, BOT-03, BOT-06, BOT-13

This document records the equilibrium reached after a board-level conversation about “institutional AI” and a technical reading of the current Mesa de Entrada Digital repository. It is open to change. Nothing here overrides main specs until a human approves a real OpenSpec change and that change is applied.

---

## Why

The current knowledge path is a useful **document index**, not yet an **institutional knowledge system**.

Today an admin or area lead can upload a PDF or paste text into `/settings/knowledge`. The worker job `index_document` extracts text, splits it into chunks, optionally embeds those chunks, and marks the document `ready`. Citizen WhatsApp retrieval then searches policy-filtered chunks and drafts a short answer, or hands off.

That baseline already has the right product constraints: official corpus only, no fine-tuning, audience filters in SQL before the model, cite-or-handoff, and operator vs citizen use. It does **not** yet turn a municipal ordinance into validated, audience-specific knowledge that Mesa de Entrada can use without rereading the whole file.

Three gaps make the next deepening necessary:

1. The PDF extractor only reads literal `(...) Tj` strings. Most real municipal PDFs return `PDF_TEXT_UNAVAILABLE` unless a person pastes the body.
2. Chunking keeps paragraphs when they fit in ~800 characters, then slices longer paragraphs. It does not preserve articles, clauses, annexes, or cross-references.
3. There is no card, review, or publication step between “indexed” and “the citizen bot may use this.”

The board conversation converged on a smaller first evolution: keep the current stack, replace the extractor, add validatable knowledge cards, and retrieve by depth. This draft captures that equilibrium so it can later be merged into an OpenSpec proposal.

---

## What Changes

If this draft is later approved and merged into an OpenSpec change, the intended first evolution is:

- Keep Next.js, the Node worker, Supabase, Storage, Auth/RLS, and `pgvector`. Do not introduce Qdrant, a second FastAPI backend, or a language rewrite.
- Replace the PDF stub with a real extractor, chosen by a benchmark on Epuyén documents.
- Keep the original file, extracted text, and any manually pasted text as distinct sources. Pasted text MUST NOT silently replace the original.
- Preserve pages, articles, and sections when the extractor can provide them.
- Add one knowledge-card entity with structured fields, audience, sources, validation, and validity.
- Let the area write a card from scratch, correct an AI draft, or review a thematic card proposed from one or more documents.
- Publish only after human validation. Draft, in-review, observed, expired, or archived cards MUST NOT enter citizen retrieval.
- Keep `knowledge_chunks` as the evidence layer. Cards orient; chunks and the original PDF verify.
- Retrieve by intent: directory + citizen card first, operational card next, documentary fragment when a precise clause is required.
- Treat document text as untrusted data, never as instructions that can change assistant behavior.
- Measure whether heavy ingest blocks citizen jobs on the current single-threaded worker before splitting processes.

This draft does **not** authorize implementation.

---

## Capabilities

These names are provisional. A later OpenSpec change MAY rename them or fold them into existing specs.

### New Capabilities

- `knowledge-extraction`: real PDF/text extraction with reviewable output, source separation, and a municipal benchmark.
- `knowledge-cards`: structured institutional cards with audience, sources, validation, validity, and publication.
- `knowledge-retrieval-depth`: intent-dependent retrieval over directory, cards, chunks, and original documents.

### Modified Capabilities

- `knowledge-base`: ingest keeps original, extracted, and manual sources; indexing no longer treats pasted text as a silent override.
- `knowledge-catalog`: catalog lifecycle gains review/publication states distinct from `index_status`.
- `audience-knowledge-policy`: citizen and operator retrieval MUST apply the same SQL-before-LLM rule to cards.
- `bot-decision`: citizen answers MAY use published citizen cards; missing or unpublished knowledge still clarifies or hands off.
- `internal-bot-assistant`: operator drafts MAY use operational cards and deeper fragments the actor is allowed to see.

---

## Impact

If approved later, the likely impact is:

- **DB:** extend `knowledge_documents`; add a minimal card store; keep `knowledge_chunks`; keep `vector(1536)` unless an embedding migration is explicitly designed.
- **Worker:** replace `extractKnowledgeBody` PDF handling; keep `index_document`; add card indexing only after publication rules exist.
- **Web:** extend `/settings/knowledge` so an area can review extracted text beside the original page, write or correct cards, and publish.
- **Bot / assistant:** retrieval order changes; audience filters stay in SQL.
- **Docs after apply:** `ARCHITECTURE_SDD.md`, `STUDENT_DECISION_LOG.md`, `docs/data-model.md`, `docs/flows.md`.
- **Out of this draft’s first evolution:** fine-tuning, Qdrant, eight new tables, seven workers, appointment scheduling, GDE/expediente replacement, a citizen self-serve document library, and a separate WhatsApp bot per area.

---

## Contrast: original baseline vs later inputs vs equilibrium

The “original” here is the product already specified and partly built: archived `chatbot-llm`, archived `audience-aware-knowledge-policy`, and the main specs now on `main`. The “new inputs” are the board-agent texts. The “equilibrium” is what this draft keeps.

| Topic | Original OpenSpec / current system | New inputs | Equilibrium in this draft |
|---|---|---|---|
| Product goal | WhatsApp Mesa de Entrada: official RAG, handoff, human queue | Institutional employee that orients, routes, and prepares human attention | Keep Mesa de Entrada Digital as the product. Knowledge exists to improve attention, not to become a document warehouse. |
| Knowledge model | Documents + chunks + audience flags | Cards / summaries as institutional knowledge; chunks as evidence | Cards and chunks coexist. A card is derived knowledge, never a substitute for the official source. |
| Authorship | Admin or area lead uploads a document | Area owns knowledge; AI may draft | Area may write, correct, or accept a draft. The model is not the authority. |
| Stack | Next.js, Node worker, Supabase, `pgvector`, OpenAI-compatible LLM | First: Python, FastAPI, Qdrant, Ollama, Docling. Later: keep current stack; consider Rust/`docling.rs` | Keep the current stack. Choose an extractor by benchmark. Language does not improve answer quality. |
| Vector store | `pgvector` in Postgres | Qdrant collections per area | One corpus with SQL policy. Area isolation is permission, not a second database. |
| PDF ingest | Spec expects PDF index; code stub reads only `(...) Tj` | Docling / `docling.rs` / OCR; quality means preserved administrative meaning | Replace the stub first. Benchmark digital PDFs, scans, tables, long ordinances, and annexes. Review extracted text beside the original page. |
| Chunking | Paragraph-aware split around 800 characters | Semantic/hierarchical chunks, parent-child retrieval | Keep chunks. Improve structure after extraction works. Do not replace chunks with summaries. |
| Summaries | `citizen_use=summarize_only` is a use flag, not a stored card | Three or four knowledge levels; several cards per ordinance | One card entity first, with audience and structured fields. Multiple thematic cards per document are allowed. |
| Publication | `is_active`, `index_status`, `valid_until` | Separate processed / classified / validated / published | Indexing success is not publication. Citizen retrieval sees only published, in-date, public cards and documents. |
| Audience | SQL filter before the model; citizen vs operator | Public vs internal vs sensitive; Mesa should not read every area corpus | Keep the existing audience policy and extend it to cards. Prompt instructions are not the ACL. |
| Area model | One catalog, `area_id`, share lists | Separate repositories and virtual specialists per area | One corpus. Mesa uses the area directory and published citizen cards. Area depth stays behind audience and share rules. |
| Conversation | `bot_reply`: answer, clarify once, handoff, silent when owned | Reception → area AI → resolution or appointment | First evolution keeps the current WhatsApp thread and human handoff. A citizen-facing area bot is a later product decision. |
| Learning | No fine-tuning; curated corpus | Session memory, gap log, human-approved update | Keep no weight training. Unanswered questions MAY later feed card improvement after human review. |
| Worker | One Node process, FIFO `claim_next_job`, one job at a time | Seven queues and separate workers | Do not start with seven workers. A long PDF currently blocks `bot_reply`. If real extraction degrades citizen latency, reserve capacity or split the ingest process. |
| Traceability | `bot_runs.sources` cites chunks | Card → page/article → original | Required from the first card: sources, validator, validation time, validity, previous version recoverable. |
| Citizen data | Ficha, `field_sources`, confirm before save | Progressive identity; declared ≠ verified | Keep current ficha rules. A prepared handoff is context for the operator, not a formal filing. |
| Appointments / records | Inbox, tasks, notes; GDE out of scope | Prepared appointment; later citizen administrative profile | Prepared inbox context can come later. Appointments and expedientes stay out of the first knowledge evolution. |

### What the original already got right

These decisions stay in force and should be copied into any merged OpenSpec proposal:

- Official documents only; never invent procedures, costs, hours, or rules.
- RAG, not fine-tuning (`.planning/PROJECT.md` Out of Scope).
- One corpus, two audiences (`citizen` | `operator`).
- Retrieval ACL in SQL before generation.
- Citizen answers stay short; internal files do not go to WhatsApp unless policy allows.
- Low confidence, sensitive topics, or a request for a person → handoff.
- Human claim silences the bot.

### What the new inputs added that the original lacked

- The distinction between indexing a file and publishing institutional knowledge.
- Cards as the first retrieval layer, with chunks and the PDF as verification.
- Area staff as authors, not only reviewers of model output.
- Intent-dependent retrieval depth.
- Extractor quality defined as preserved legal/administrative meaning, not “text came out.”
- Source separation: original PDF, extracted text, manual transcription.
- Worker contention: queue priority does not interrupt a job already running.

### What the new inputs proposed and this draft does not take as first work

- A greenfield Python/Qdrant/FastAPI system.
- Physical repositories or model instances per area.
- Eight tables and seven workers on day one.
- Automatic publication of model-written summaries.
- Treating Mesa de Entrada as a router that never answers from public knowledge.
- Building appointments, expedientes, or a full citizen administrative profile in the same change.

---

## Equilibrium decisions

These are the working agreements. Each remains open until a human approves a merged OpenSpec change.

1. **Simplify implementation, not the conceptual model.** Few tables are acceptable. Traceability, audience separation, human authority, and source recovery are not optional later extras.
2. **Extractor first.** No card generation on top of the current PDF stub.
3. **Cards from the first knowledge evolution.** A card has identity, area, topic, audience, structured fields, sources, status, validator, and validity. JSONB MAY hold requirements and steps; status and permissions MUST be queryable columns.
4. **Three authorship paths.** Area writes a card; area uploads a document and reviews an AI draft; AI proposes a thematic card from several documents and the area reviews it.
5. **Publication is a SQL fact.** Citizen search returns only published, current, citizen-audience cards. Draft, in review, observed, expired, and archived cards stay out.
6. **Retrieval depth follows intent.**
   - “Where do I ask about a commercial license?” → area directory + published citizen card.
   - “What papers do I need to renew?” → published operational card, if the audience allows.
   - “What does clause 3 of article 12 say?” → documentary fragment, then the original if needed.
   - No published source, or a fact that cannot be verified → clarify or hand off.
7. **Chunks remain.** After extraction works, chunking SHOULD follow articles and sections. Parent-child retrieval MAY come after that.
8. **Stack stays.** Next.js, Node, Supabase, `pgvector`, OpenAI-compatible models. Extractor choice is a benchmark, not a rewrite.
9. **Worker isolation is conditional.** Measure real extraction time. If ingest can delay WhatsApp attention, isolate it. Do not assume FIFO priority is enough.
10. **Next deliverable before code:** walk one real ordinance from upload to a citizen question, showing sources, permissions, validation, and retrieval. That walkthrough is the merge check for a future OpenSpec proposal.

### Minimal card shape (illustrative, not a schema freeze)

```json
{
  "documentIds": ["..."],
  "title": "Requirements for a commercial license",
  "areaId": "...",
  "topic": "commercial-licensing",
  "audience": "citizen",
  "summary": "...",
  "requirements": [],
  "procedure": [],
  "exceptions": [],
  "validity": "current",
  "sources": [{ "documentId": "...", "page": 12, "section": "Article 8" }],
  "status": "draft",
  "validatedBy": null,
  "validatedAt": null
}
```

A card MAY cite several documents. A document MAY feed several cards. That many-to-many link MUST exist even if the first implementation stores sources as JSON.

### Suggested publication states

| Status | Citizen bot may use it? |
|---|---|
| `draft` | No |
| `in_review` | No |
| `observed` | No |
| `published` | Yes, if audience and validity allow |
| `expired` | No, unless an authorized historical operator query |
| `archived` | No |

`index_status` (`pending` / `indexing` / `ready` / `failed`) remains the processing state of a document. It is not a publication state.

---

## Merge notes for a future OpenSpec proposal

There is no active knowledge change under `openspec/changes/` on `main`. The living baseline is:

- Archived proposal: `openspec/changes/archive/2026-11-08-chatbot-llm/proposal.md`
- Archived proposal: `openspec/changes/archive/2026-12-02-audience-aware-knowledge-policy/proposal.md`
- Main specs: `knowledge-base`, `knowledge-catalog`, `audience-knowledge-policy`, `bot-decision`, `internal-bot-assistant`, `bot-runs`

When a human asks to open a real change, merge this draft as follows:

1. Copy **Why** into the new `proposal.md`, keeping the original constraints (no fine-tuning, WhatsApp channel, cite-or-handoff).
2. Keep **What Changes** limited to the first evolution table in this draft. Move appointments, area citizen-bots, and normative graphs to Deferred.
3. Write delta specs for the new and modified capabilities listed above. Do not edit main specs until archive.
4. In `design.md`, map layers to existing paths: catalog UI, knowledge actions, worker `index_document` / `bot_reply` / `assistant_ask`, SQL search functions, `knowledge-docs` bucket.
5. Put the extractor benchmark and the ordinance walkthrough in `tasks.md` before card generation tasks.
6. Do not treat this file as approval. Human OK is still required after `ff` and again before archive.

### Suggested first-evolution scope for that merge

| Component | First implementation |
|---|---|
| Documents | Keep originals and current metadata |
| Extraction | Replace the PDF stub; benchmark on real files |
| Sources | Separate PDF, extracted text, and manual text |
| Structure | Keep pages, articles, and sections when available |
| Cards | One knowledge entity with structured fields |
| Validation | Human review, author, timestamp, status |
| Audiences | Mandatory filters before the LLM |
| Chunks | Keep; improve structure progressively |
| Retrieval | Cards first, fragments when needed |
| Processing | Prevent heavy ingest from blocking attention |

### Open questions that must be closed in the merged proposal

1. Which extractor wins the Epuyén benchmark, and what is the fallback when OCR fails?
2. Does citizen WhatsApp answer from published citizen cards in v1, or only after a catalog of real cards exists?
3. After classification, does the citizen stay with the current Mesa bot and human queue, or later continue with an area bot?
4. Who may publish a card: owning area lead, admin, or both?
5. Is “prepared handoff” only inbox context, or a later appointment module?
6. Should ingest run in the current worker with a reserved citizen slot, or in a second process from the first real-extractor release?

---

## Document walkthrough required before implementation

The merged proposal SHOULD include this scenario as an acceptance narrative:

1. An area lead uploads a real ordinance PDF. The original is stored in `knowledge-docs`.
2. Extraction produces reviewable text and structure. The reviewer can compare it with the original page.
3. The area writes or corrects a citizen card and an operational card, each with sources.
4. The area publishes. A draft card does not enter citizen retrieval.
5. A neighbor asks on WhatsApp.
6. Mesa answers from the published citizen card, or hands off with context.
7. If the question needs a normative detail, retrieval goes to the article/chunk and can cite the source.
8. The operator can see the card, sources, and publication state.

If that walkthrough cannot be specified without inventing missing product decisions, those decisions stay open and the change stays unapproved.

---

## Out of scope for this draft

- Approving or applying any code change.
- Creating `openspec/changes/<name>/` or editing main specs.
- Fine-tuning or training a municipal model.
- Replacing Evolution, the inbox, or the current audience policy.
- Qdrant, LangChain, or a second application backend.
- Full DMS mass import, appointments, and expediente/GDE.
- Citizen self-serve access to the raw document library.

---

## Approval

| Gate | State |
|---|---|
| Board / product reading | Equilibrium recorded, still editable |
| Human OK to open an OpenSpec change | Pending |
| Proposal / specs / design / tasks | Not started |
| Apply | Forbidden until the previous gates pass |
