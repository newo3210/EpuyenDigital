# Vision: municipal information and attention

> **Status:** accepted as program ceiling. Not an OpenSpec change.  
> **Kind:** strategic frame for the program.  
> **Companion technical draft:** [institutional-knowledge-cards.md](institutional-knowledge-cards.md)  
> **Decision acta:** [decision-acta-knowledge-v1.md](decision-acta-knowledge-v1.md)  
> **Not an active change:** this file does **not** live under `openspec/changes/` and MUST NOT be applied, verified, or archived.  
> **Date:** 2026-12-22

This note records the institutional scope that sits above the first technical evolution of Mesa de Entrada Digital. It does not enlarge the next OpenSpec change by itself. It prevents the document archive from being treated as a mere feeder for the chatbot.

---

## Why this frame exists

The municipality needs two outcomes that reinforce each other:

1. **Internal order.** Staff can digitize, classify, find, and read municipal documents, including scans that are not yet ready for citizen AI.
2. **Clearer public attention.** Neighbors get orientation from validated knowledge, or a human handoff with context.

Mesa de Entrada Digital is the product already under construction. Its WhatsApp channel, inbox, audience policy, and knowledge catalog remain the delivery surface. The archive and the knowledge layer are capabilities of the same program, not a second product that must be built first as a full document-management suite.

The earlier technical sentence — knowledge exists to improve attention — remains true for the chatbot. It is incomplete as a program goal. Digitization and cataloguing have administrative value even when no card is published and no conversation starts.

---

## Three capabilities, one infrastructure

These are functional layers. They MAY share Next.js, the Node worker, Supabase, Storage, Auth, and `pgvector`. They MUST NOT be read as three applications, three databases, or three teams.

### A. Municipal archive and information

The documentary infrastructure.

- Digitization and OCR / text extraction
- Later, as a separate line: mass scanning, archive OCR, and faithful digital-copy certification
- Catalog and classification by area
- Search and consultation of documents
- Originals, extracted text, manual text, and metadata
- Access and permissions
- Later: inventory of what is digitized vs missing, duplicates, conflicting versions, possibly expired norms

This layer is useful even when no AI card exists.

Current baseline already started here: `/settings/knowledge` stores originals in `knowledge-docs`, lists and filters by area, visibility, index status, and active flag. It does **not** yet extract most real PDFs, search inside extracted text, or let staff review a page beside the OCR.

### B. AI-ready institutional knowledge

The layer that turns documents into usable, authorized knowledge.

- Structural extraction
- Thematic and operational cards
- Citizen summaries
- Later: relations between norms
- Human validation and publication
- Semantic retrieval

This layer consumes documents from A and produces authorized knowledge. A card is derived knowledge. The original document remains the authority.

### C. Digital services and attention

The interface with internal and external users.

- Mesa de Entrada inbox and WhatsApp
- Central citizen bot
- Operator assistant
- Classification and handoff
- Later: appointments, follow-up, and digital procedures

This layer consumes published knowledge from B and, for staff, consultable documents from A. It does not own the archive.

---

## Two independent lifecycles

A document and a knowledge card do not share one status ladder.

| Document cycle | Knowledge cycle |
|---|---|
| Received | No card |
| Digitized | Card proposed |
| Extracted | In review |
| Classified | Validated |
| Catalogued | Published |
| Archived | Withdrawn |

These states are not required to move in lockstep.

- A document MAY be extracted, classified, and catalogued, and never need a card.
- A card MAY cite several documents.
- A document MAY feed several cards.
- Publication of a card does not replace cataloguing of the original.
- Citizen AI MUST use only published, in-date, citizen-audience knowledge.
- Staff consultation of a catalogued document follows area and visibility rules, even when no card is published.

`index_status` remains a processing state. It is neither the document archive state nor the card publication state.

---

## What stays true from the current product

- Official sources only; never invent procedures, costs, hours, or rules.
- No fine-tuning. Learning means a curated corpus plus human review.
- One corpus, two audiences: `citizen` and `operator`.
- Retrieval permissions are enforced in SQL before the model.
- WhatsApp remains the citizen channel; the panel remains the operator product.
- GDE / expediente replacement stays out of scope.
- A citizen self-serve library of raw internal documents stays out of scope.

---

## Staging

The program MAY advance in stages. Later stages MUST NOT be smuggled into the first approved change.

| Stage | Intent | Typical proof |
|---|---|---|
| 1. Readable archive | Extraction needed for internal consultation and cards; staff can add, classify, find, and read a document without creating a card | Staff walkthrough |
| 2. Validated knowledge | Cards, sources, review, publication, retrieval by depth | Ordinance-to-citizen walkthrough |
| 3. Richer attention | Prepared handoff context; later appointments or area assistants if approved | Product decision, separate change |
| 4. Archive maturity | Inventory, duplicates, conflicting or expired norms; mass scanning, archive OCR, and faithful digital-copy certification as a separate line | Later archive change |

Stage 1 and stage 2 MAY share the extractor work. Card publication MUST NOT be a prerequisite for staff consultation of a catalogued document.

The first technical draft stays scoped to the smallest evolution that can prove both walkthroughs. Inventory, duplicate detection, and normative graphs belong to later stages unless a human explicitly pulls them forward.

---

## Required proofs before a merged OpenSpec change

1. **Staff archive walkthrough.** A municipal employee adds a municipal document, classifies it, finds it, and reads the original plus extracted text. The original stays intact. No knowledge card is required. No citizen conversation is required. Mass scanning, archive OCR, and faithful digital-copy certification stay in a separate line.
2. **Ordinance-to-attention walkthrough.** An ordinance is uploaded, extracted, reviewed, turned into citizen and operational cards, published, and then used or cited when a neighbor asks on WhatsApp. Draft cards stay out of citizen retrieval. The operator can see sources and publication state.

If either walkthrough cannot be specified without inventing a missing product decision, that decision stays open and the change stays unapproved.

---

## Relation to the technical draft

| Document | Role |
|---|---|
| This vision | Program frame: three capabilities, two lifecycles, two proofs |
| [institutional-knowledge-cards.md](institutional-knowledge-cards.md) | First technical evolution of the current catalog, cards, and retrieval |
| Future OpenSpec change | Only what a human approves, implements, and verifies |

This vision does not authorize code, schema changes, or edits to main specs.

---

## Out of scope for this vision note

- Approving implementation
- Opening `openspec/changes/<name>/`
- Building a full DMS, mass-import suite, or citizen document portal in the first change
- Mass scanning, archive OCR, and faithful digital-copy certification in the first change
- Replacing Mesa de Entrada Digital with a new stack
- Appointments, expedientes, or a citizen administrative profile

---

## Approval

| Gate | State |
|---|---|
| Board / product reading | Frame recorded, still editable |
| D1–D4 signed in the decision acta | Signed |
| Human OK to treat this as program scope | Signed: 2026-12-22, product owner |
| Human OK to open an OpenSpec change | Signed: 2026-12-22, product owner |
| OpenSpec change | `openspec/changes/institutional-knowledge-cards/` |
| Plan review after ff | Signed: 2026-12-22, product owner |
| Apply | Forbidden until a second human OK |
