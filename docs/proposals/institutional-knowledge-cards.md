# DRAFT proposal: institutional knowledge cards

> **Status:** merged into `openspec/changes/institutional-knowledge-cards/`. Plan review pending.  
> **Kind:** source draft for the opened OpenSpec change.  
> **Apply:** forbidden until human OK on the plan and a second OK before apply.  
> **Merge target:** `openspec/changes/institutional-knowledge-cards/`, extending archived `chatbot-llm` and `audience-aware-knowledge-policy`.  
> **Program frame:** [municipal-information-vision.md](municipal-information-vision.md)  
> **Decision acta:** [decision-acta-knowledge-v1.md](decision-acta-knowledge-v1.md)  
> **Date:** 2026-12-22  
> **Roadmap (if approved):** Phase 6 residuals · BOT-01, BOT-02, BOT-03, BOT-06, BOT-13

This document records the equilibrium reached after a board-level conversation about “institutional AI” and a technical reading of the current Mesa de Entrada Digital repository. It is the **technical draft for the first evolution**. The wider institutional frame lives in the companion vision note. It is open to change. Nothing here overrides main specs until a human approves a real OpenSpec change and that change is applied.

---

## Why

The current knowledge path is a useful **document index**, not yet an **institutional knowledge system**.

Today an admin or area lead can upload a PDF or paste text into `/settings/knowledge`. The worker job `index_document` extracts text, splits it into chunks, optionally embeds those chunks, and marks the document `ready`. Citizen WhatsApp retrieval then searches policy-filtered chunks and drafts a short answer, or hands off.

That baseline already has the right product constraints: official corpus only, no fine-tuning, audience filters in SQL before the model, cite-or-handoff, and operator vs citizen use. It does **not** yet turn a municipal ordinance into validated, audience-specific knowledge that Mesa de Entrada can use without rereading the whole file.

Three gaps make the next deepening necessary:

1. The PDF extractor only reads literal `(...) Tj` strings. Most real municipal PDFs return `PDF_TEXT_UNAVAILABLE` unless a person pastes the body.
2. Chunking keeps paragraphs when they fit in ~800 characters, then slices longer paragraphs. It does not preserve articles, clauses, annexes, or cross-references.
3. There is no card, review, or publication step between “indexed” and “the citizen bot may use this.”

The board conversation converged on a smaller first evolution: keep the current stack, replace the extractor, make the catalog consultable by staff, add validatable knowledge cards, and retrieve by depth. This draft captures that technical equilibrium so it can later be merged into an OpenSpec proposal.

The catalog is not only a RAG staging area. Staff MUST be able to add, classify, find, and read a digitized document even when no card is published and no conversation starts. Cards remain the AI-ready layer on top of that archive. See [municipal-information-vision.md](municipal-information-vision.md).

---

## What Changes

If this draft is later approved and merged into an OpenSpec change, the intended first evolution is:

- Keep Next.js, the Node worker, Supabase, Storage, Auth/RLS, and `pgvector`. Do not introduce Qdrant, a second FastAPI backend, or a language rewrite.
- Replace the PDF stub with the extraction needed for internal consultation and card drafting, chosen by the D4 benchmark. Keep the original intact and separate sources. Mass scanning, archive OCR, and faithful digital-copy certification stay in a separate line.
- Keep the original file, extracted text, and any manually pasted text as distinct sources. Pasted text MUST NOT silently replace the original.
- Preserve pages, articles, and sections when the extractor can provide them.
- Let authorized staff find and consult a catalogued document and its extracted text without creating a knowledge card.
- Keep the document archive cycle independent from the card publication cycle.
- Add one knowledge-card entity with structured fields, audience, sources, validation, and validity.
- Let the area write a card from scratch, correct an AI draft, or review a thematic card proposed from one or more documents.
- Publish only after human validation. Draft, in-review, observed, expired, or archived cards MUST NOT enter citizen retrieval.
- Keep `knowledge_chunks` as the evidence layer. Cards orient; chunks and the original PDF verify.
- Citizen WhatsApp v1 answers only from published, in-date, citizen-audience cards. If no published card covers the question, clarify or hand off. Do not fall back to citizen chunk search.
- Treat document text as untrusted data, never as instructions that can change assistant behavior.
- If real ingest affects attention latency, isolate the process before scaling volume. Do not assume ingest and WhatsApp attention run in parallel.

This draft does **not** authorize implementation.

---

## Capabilities

These names are provisional. A later OpenSpec change MAY rename them or fold them into existing specs.

### New Capabilities

- `knowledge-extraction`: real PDF/text extraction with reviewable output, source separation, and a municipal benchmark.
- `knowledge-cards`: structured institutional cards with audience, sources, validation, validity, and publication.
- `knowledge-retrieval-depth`: intent-dependent retrieval over directory, cards, chunks, and original documents.

Staff consultation of the archive MAY land as a modification of `knowledge-catalog` rather than a fourth new capability.

### Modified Capabilities

- `knowledge-base`: ingest keeps original, extracted, and manual sources; indexing no longer treats pasted text as a silent override.
- `knowledge-catalog`: catalog lifecycle stays independent of card publication; staff can consult extracted documents; review/publication states stay distinct from `index_status`.
- `audience-knowledge-policy`: citizen and operator retrieval MUST apply the same SQL-before-LLM rule to cards.
- `bot-decision`: citizen answers MAY use published citizen cards; missing or unpublished knowledge still clarifies or hands off.
- `internal-bot-assistant`: operator drafts MAY use operational cards and deeper fragments the actor is allowed to see.

---

## Impact

If approved later, the likely impact is:

- **DB:** extend `knowledge_documents`; add a minimal card store; keep `knowledge_chunks`; keep `vector(1536)` unless an embedding migration is explicitly designed.
- **Worker:** replace `extractKnowledgeBody` PDF handling; keep `index_document`; add card indexing only after publication rules exist.
- **Web:** extend `/settings/knowledge` so an area can review extracted text beside the original page, consult a catalogued document without a card, write or correct cards, and publish.
- **Bot / assistant:** retrieval order changes; audience filters stay in SQL.
- **Docs after apply:** `ARCHITECTURE_SDD.md`, `STUDENT_DECISION_LOG.md`, `docs/data-model.md`, `docs/flows.md`.
- **Out of this draft’s first evolution:** fine-tuning, Qdrant, eight new tables, seven workers, appointment scheduling, GDE/expediente replacement, a citizen self-serve document library, and a separate WhatsApp bot per area.

---

## Contrast: original baseline vs later inputs vs equilibrium

The “original” here is the product already specified and partly built: archived `chatbot-llm`, archived `audience-aware-knowledge-policy`, and the main specs now on `main`. The “new inputs” are the board-agent texts. The “equilibrium” is what this draft keeps.

| Topic | Original OpenSpec / current system | New inputs | Equilibrium in this draft |
|---|---|---|---|
| Product goal | WhatsApp Mesa de Entrada: official RAG, handoff, human queue | Institutional employee that orients, routes, and prepares human attention | Keep Mesa de Entrada Digital as the delivery product. The archive has its own administrative value; cards and AI consume it. Do not build a full DMS in the first change. |
| Knowledge model | Documents + chunks + audience flags | Cards / summaries as institutional knowledge; chunks as evidence | Cards and chunks coexist. A card is derived knowledge, never a substitute for the official source. |
| Authorship | Admin or area lead uploads a document | Area owns knowledge; AI may draft | Area may write, correct, or accept a draft. The model is not the authority. |
| Stack | Next.js, Node worker, Supabase, `pgvector`, OpenAI-compatible LLM | First: Python, FastAPI, Qdrant, Ollama, Docling. Later: keep current stack; consider Rust/`docling.rs` | Keep the current stack. Choose an extractor by benchmark. Language does not improve answer quality. |
| Vector store | `pgvector` in Postgres | Qdrant collections per area | One corpus with SQL policy. Area isolation is permission, not a second database. |
| PDF ingest | Spec expects PDF index; code stub reads only `(...) Tj` | Docling / `docling.rs` / OCR; quality means preserved administrative meaning | This change extracts what consultation and cards need. Quality is D4. Mass scanning, archive OCR, and faithful-copy certification stay in a separate line. Review extracted text beside the original page. |
| Chunking | Paragraph-aware split around 800 characters | Semantic/hierarchical chunks, parent-child retrieval | Keep chunks. Improve structure after extraction works. Do not replace chunks with summaries. |
| Summaries | `citizen_use=summarize_only` is a use flag, not a stored card | Three or four knowledge levels; several cards per ordinance | One card entity first, with audience and structured fields. Multiple thematic cards per document are allowed. |
| Publication | `is_active`, `index_status`, `valid_until` | Separate processed / classified / validated / published | Indexing success is not publication. Document archive state and card publication state stay independent. Citizen retrieval sees only published, in-date, public cards and documents. Staff MAY consult a catalogued document that has no card. |
| Audience | SQL filter before the model; citizen vs operator | Public vs internal vs sensitive; Mesa should not read every area corpus | Keep the existing audience policy and extend it to cards. Prompt instructions are not the ACL. |
| Area model | One catalog, `area_id`, share lists | Separate repositories and virtual specialists per area | One corpus. Mesa uses the area directory and published citizen cards. Area depth stays behind audience and share rules. |
| Conversation | `bot_reply`: answer, clarify once, handoff, silent when owned | Reception → area AI → resolution or appointment | First evolution keeps the current WhatsApp thread and human handoff. A citizen-facing area bot is a later product decision. |
| Learning | No fine-tuning; curated corpus | Session memory, gap log, human-approved update | Keep no weight training. Unanswered questions MAY later feed card improvement after human review. |
| Worker | One Node process, FIFO `claim_next_job`, one job at a time | Seven queues and separate workers | Do not start with seven workers. If real ingest affects attention latency, isolate the process before scaling volume. |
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
- Cards as the citizen retrieval layer in v1. Chunks and the PDF remain evidence for staff review and later depth, not a WhatsApp fallback.
- Area staff as authors, not only reviewers of model output.
- Intent-dependent retrieval depth.
- Extractor quality defined as preserved legal/administrative meaning, not “text came out.”
- Source separation: original PDF, extracted text, manual transcription.
- Worker contention: queue priority does not interrupt a job already running.
- The municipal archive is an institutional capability, not only a chatbot pipeline.
- Two proofs: staff can consult a digitized document without a card; a published card can orient a citizen question.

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
6. **Citizen WhatsApp v1 uses published cards only.**
   - “Where do I ask about a commercial license?” → area directory + published citizen card.
   - “What papers do I need to renew?” → published operational card, if the audience allows.
   - A precise clause that is not on a published card → clarify or hand off. Citizen WhatsApp MUST NOT fall back to chunk search in v1.
   - No published card, or a fact that cannot be verified → clarify or hand off.
   - Staff and operator tools MAY still consult catalogued documents and fragments under area and visibility rules.
7. **Chunks remain.** After extraction works, chunking SHOULD follow articles and sections. Parent-child retrieval MAY come after that.
8. **Stack stays.** Next.js, Node, Supabase, `pgvector`, OpenAI-compatible models. Extractor choice is a benchmark, not a rewrite.
9. **Mass scanning is a separate line.** This change extracts only what consultation and cards need. If real ingest affects attention latency, isolate the process before scaling volume.
10. **Next deliverable before code:** two walkthroughs. First, staff add, classify, find, and read a digitized document without creating a card. Second, one real ordinance goes from upload to a citizen question, with sources, permissions, validation, and retrieval. Both are merge checks for a future OpenSpec proposal.
11. **Archive is not subordinate to cards.** A document MAY be catalogued and consulted by authorized staff with no card. A card MAY cite several documents.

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

Document archive states and card states are independent. Illustrative document cycle: received → digitized → extracted → classified → catalogued → archived. A catalogued document MAY have no card. Full inventory, duplicate detection, and conflict checks stay later archive work unless a human pulls them into the first change.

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
5. Put the in-scope PDF benchmark, the staff archive walkthrough, and the ordinance walkthrough in `tasks.md` before card generation tasks. Mass scanning, archive OCR, and faithful-copy certification stay out.
6. Do not treat this file as approval. Human OK is still required after `ff` and again before archive.

### Suggested first-evolution scope for that merge

| Component | First implementation |
|---|---|
| Documents | Keep originals and current metadata; staff can consult a catalogued file without a card |
| Extraction | Needed for internal consultation and cards; original intact; D4 quality bar |
| Sources | Separate PDF, extracted text, and manual text |
| Structure | Keep pages, articles, and sections when available |
| Archive cycle | Independent from card publication |
| Cards | One knowledge entity with structured fields |
| Validation | Human review, author, timestamp, status |
| Audiences | Mandatory filters before the LLM |
| Chunks | Keep; improve structure progressively |
| Retrieval | Citizen WhatsApp v1: published cards only; otherwise clarify or hand off |
| Processing | If real ingest affects attention latency, isolate the process before scaling volume |

### Decisions that must be signed before an OpenSpec change

These four are recorded in [decision-acta-knowledge-v1.md](decision-acta-knowledge-v1.md):

1. Who may publish a card. **Signed:** admin and owning area lead.
2. WhatsApp v1 retrieval. **Signed:** published cards only; otherwise clarify or hand off.
3. Scanning, OCR, faithful digital copy, and worker isolation. **Signed:** mass scan, archive OCR, and faithful copy stay in a separate line. This change extracts what consultation and cards need. Isolate ingest before scaling volume if attention latency suffers.
4. Minimum extractor quality and extraction fallback. **Signed:** benchmark + separate manual text.

### Questions deferred past the first change

1. After classification, does the citizen later continue with an area bot?
2. Is “prepared handoff” only inbox context, or a later appointment module?
3. Mass scanning, archive OCR, and faithful digital-copy certification, as a separate line.

---

## Walkthroughs required before implementation

The merged proposal SHOULD include both scenarios as acceptance narratives.

### Staff archive walkthrough

1. An authorized employee uploads a municipal document that this change can extract for consultation.
2. The original is stored. Extraction produces reviewable text.
3. The employee classifies the document by area and visibility.
4. The employee finds it later in the catalog and reads the original plus extracted text.
5. No knowledge card is created. No citizen conversation starts.

### Ordinance-to-attention walkthrough

1. An area lead uploads a real ordinance PDF. The original is stored in `knowledge-docs`.
2. Extraction produces reviewable text and structure. The reviewer can compare it with the original page.
3. The area writes or corrects a citizen card and an operational card, each with sources.
4. The area publishes. A draft card does not enter citizen retrieval.
5. A neighbor asks on WhatsApp.
6. Mesa answers from the published citizen card, or hands off with context.
7. If the published card is not enough for a normative detail, Mesa clarifies or hands off. Citizen WhatsApp does not fall back to chunk search in v1.
8. The operator can see the card, sources, and publication state.

If either walkthrough cannot be specified without inventing missing product decisions, those decisions stay open and the change stays unapproved.

---

## Out of scope for this draft

- Approving or applying any code change.
- Creating `openspec/changes/<name>/` or editing main specs.
- Fine-tuning or training a municipal model.
- Replacing Evolution, the inbox, or the current audience policy.
- Qdrant, LangChain, or a second application backend.
- Full DMS mass import, archive inventory, duplicate/conflict detection, appointments, and expediente/GDE.
- Mass scanning, archive OCR, and faithful digital-copy certification.
- Citizen self-serve access to the raw document library.
- Treating this technical draft as the whole program vision; that frame is [municipal-information-vision.md](municipal-information-vision.md).

---

## Approval

| Gate | State |
|---|---|
| Board / product reading | Equilibrium recorded, still editable |
| D1–D4 signed in the decision acta | Signed |
| Vision ceiling accepted | Signed |
| Human OK to open an OpenSpec change | Signed |
| Proposal / specs / design / tasks | Written in `openspec/changes/institutional-knowledge-cards/` |
| Plan review after ff | Pending |
| Apply | Forbidden until plan OK |
