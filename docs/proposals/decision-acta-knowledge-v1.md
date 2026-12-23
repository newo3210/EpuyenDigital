# DRAFT acta: minimum decisions before formal approval

> **Status:** draft, awaiting human signature.  
> **Kind:** product decision record. Not an OpenSpec change.  
> **Does not authorize:** opening `openspec/changes/`, editing main specs, or writing application code.  
> **Companions:** [municipal-information-vision.md](municipal-information-vision.md) · [institutional-knowledge-cards.md](institutional-knowledge-cards.md)  
> **Date:** 2026-12-22

A draft with open product questions is not approved and MUST NOT be implemented. This acta records the four decisions that must be signed before anyone asks for formal approval of the vision or opens an OpenSpec change.

The recommendations below are proposals. They become binding only when a human marks them accepted or replaces them.

---

## Why these four

The technical draft still lists six open questions. Two of them can wait for a later change:

- Whether a citizen later continues with an area bot.
- Whether prepared handoff becomes an appointment module.

The four below change the first evolution. They must be closed first.

---

## D1. Who may publish a card

**Question.** Who has permission to publish a knowledge card: the owning area lead, an admin, or both?

**Recommended decision.** Both. An admin MAY publish any card. The owning area lead MAY publish a card for an area they lead. Operators and support MUST NOT publish.

**Why.** This matches the current catalog rule: admins manage any area; area leads manage documents they own.

| Field | Value |
|---|---|
| Recommended | Both admin and owning area lead |
| Human decision | _pending_ |
| Signed by | _pending_ |
| Date | _pending_ |

---

## D2. What citizen WhatsApp may use in v1

**Question.** In v1, does WhatsApp answer only from published cards, or may it fall back to the current citizen-eligible chunk search?

**Recommended decision.** Prefer published citizen cards. If no published card covers the question, fall back to the current citizen-eligible chunk search. Draft, in-review, observed, expired, or archived cards MUST NOT enter citizen retrieval. If neither cards nor eligible chunks support an answer, clarify or hand off. Never invent.

**Why.** Cards-only v1 would silence useful public documents until a card catalog exists. Fallback keeps today’s official-chunk path, without letting unpublished cards leak.

| Field | Value |
|---|---|
| Recommended | Published cards first; fallback to current citizen chunk search |
| Human decision | _pending_ |
| Signed by | _pending_ |
| Date | _pending_ |

---

## D3. Worker isolation when a heavy scan arrives

**Question.** When a heavy scan enters ingest, which isolation rule applies on day 1: a reserved citizen slot, or a second process?

**Recommended decision.** Day 1 uses a reserved citizen slot: ingest MUST NOT occupy the only worker capacity while a citizen job is waiting or running. A second process is required only if the extractor benchmark shows that reserved-slot ingest still degrades WhatsApp attention.

**Why.** The current worker runs one job at a time, FIFO. Priority alone does not interrupt a scan already running. A second process from day 1 is heavier than the first evolution needs, unless measurement demands it.

| Field | Value |
|---|---|
| Recommended | Reserved citizen slot on day 1; second process only if the benchmark requires it |
| Human decision | _pending_ |
| Signed by | _pending_ |
| Date | _pending_ |

---

## D4. Minimum extractor quality and OCR fallback

**Question.** What minimum quality must the extractor pass on real Epuyén PDFs, and what happens if OCR fails?

**Recommended decision.** The winning extractor is chosen by benchmark, not by name. On the municipal set — digital ordinance, resolution, form with tables, scan, and document with annexes — it MUST:

1. Produce reviewable text a staff member can compare with the original page.
2. Preserve article or section numbering when the original has it.
3. Keep table columns distinguishable, not a flat word stream.
4. Keep page references usable as card sources.

If OCR or extraction fails: keep the original file, mark extraction failed with a reason, and allow a manual transcription as a **separate** source. Do not invent missing text. Do not publish a card whose required source cannot be reviewed.

**Why.** “Text came out” is not enough. A flattened table or a scan with no text can look indexed and still be unusable.

| Field | Value |
|---|---|
| Recommended | Benchmark on real Epuyén PDFs; fail closed; manual text stays a separate source |
| Human decision | _pending_ |
| Signed by | _pending_ |
| Date | _pending_ |

---

## Deferred questions

These stay open and MUST NOT block this acta:

| Question | Why it can wait |
|---|---|
| After classification, does the citizen later continue with an area bot? | First evolution keeps the current WhatsApp thread and human handoff. |
| Is prepared handoff only inbox context, or a later appointment module? | Appointments are out of the first change. |

---

## Formal path after signature

Institutional formality and technical formality stay separate.

1. **Ceiling approval.** A human accepts [municipal-information-vision.md](municipal-information-vision.md) as the program frame: archive + cards + attention. Main specs stay untouched.
2. **Scoped proposal.** Only then open `openspec/changes/<name>/`. Copy the Why. Restrict What Changes to the first evolution: real extractor, source separation, archive consultation without a card, cards with states and SQL ACL. Leave out appointments, GDE/expedientes, and area bots.
3. **Delta specs and `design.md`.** Map to what already exists: `knowledge-docs`, worker `index_document` / `bot_reply` / `assistant_ask`, SQL search functions, `/settings/knowledge`. State explicitly that `index_status` is not a publication state.
4. **Gate in `tasks.md`.** Put first the PDF benchmark and the two mandatory walkthroughs: staff archive without a card, and ordinance to WhatsApp with draft cards blocked. Mass card generation comes after those gates.
5. **Double human OK.** Review after `ff` (proposal / specs / design / tasks). Second OK before apply / archive.

Until D1–D4 are signed and the vision ceiling is accepted, step 2 MUST NOT start.

---

## Signature

| Gate | State |
|---|---|
| D1 card publisher | Pending |
| D2 WhatsApp v1 retrieval | Pending |
| D3 worker isolation | Pending |
| D4 extractor quality and OCR fallback | Pending |
| Vision ceiling accepted | Pending |
| OpenSpec change opened | Forbidden until the rows above are signed |
