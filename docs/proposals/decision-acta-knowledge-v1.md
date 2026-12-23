# DRAFT acta: minimum decisions before formal approval

> **Status:** D1–D4 signed. Vision ceiling accepted. OpenSpec change still not opened.  
> **Kind:** product decision record. Not an OpenSpec change.  
> **Does not authorize:** opening `openspec/changes/`, editing main specs, or writing application code.  
> **Companions:** [municipal-information-vision.md](municipal-information-vision.md) · [institutional-knowledge-cards.md](institutional-knowledge-cards.md)  
> **Date:** 2026-12-22

This acta records the four product decisions and the vision-ceiling acceptance. It MUST NOT be implemented. Opening an OpenSpec change still needs a separate human OK.

---

## Why these four

The technical draft still lists six open questions. Two of them can wait for a later change:

- Whether a citizen later continues with an area bot.
- Whether prepared handoff becomes an appointment module.

The four below change the first evolution. All four are now signed.

---

## D1. Who may publish a card

**Question.** Who has permission to publish a knowledge card: the owning area lead, an admin, or both?

**Signed decision.** Both. An admin MAY publish any card. The owning area lead MAY publish a card for an area they lead. Operators and support MUST NOT publish.

**Why.** This matches the current catalog rule: admins manage any area; area leads manage documents they own.

| Field | Value |
|---|---|
| Recommended | Both admin and owning area lead |
| Human decision | Both admin and owning area lead |
| Signed by | Product owner, review form |
| Date | 2026-12-22 |

---

## D2. What citizen WhatsApp may use in v1

**Question.** In v1, does WhatsApp answer only from published cards, or may it fall back to the current citizen-eligible chunk search?

**Signed decision.** Citizen WhatsApp v1 answers only from published, in-date, citizen-audience cards. If no published card covers the question, Mesa clarifies or hands off. Draft, in-review, observed, expired, or archived cards MUST NOT enter citizen retrieval. Current citizen chunk search MUST NOT be used as a WhatsApp fallback in v1.

**Consequence.** Until a published card exists for a topic, the citizen bot will not answer that topic from indexed fragments. Staff consultation of catalogued documents and operator tools stay outside this citizen rule.

**Why recorded.** The product owner chose cards-only over the recommended fragment fallback.

| Field | Value |
|---|---|
| Recommended | Published cards first; fallback to current citizen chunk search |
| Human decision | Published cards only; otherwise clarify or hand off |
| Signed by | Product owner, review form |
| Date | 2026-12-22 |

---

## D3. Scanning, OCR, faithful copy, and worker isolation

**Question.** When a heavy scan enters ingest, which isolation rule applies on day 1: a reserved citizen slot, or a second process?

**Signed decision.** Mass scanning, archive OCR, and faithful digital-copy certification stay out of this change. They are a separate line or project, with their own administrative and technical circuit.

This evolution includes only the extraction needed for internal consultation and card drafting. The original file stays intact. Original, extracted text, and manual text stay separate sources.

If real ingest affects attention latency, isolate the process before scaling volume. Do not start with seven workers, and do not assume ingest and WhatsApp attention run in parallel.

| Field | Value |
|---|---|
| Recommended | Reserved citizen slot on day 1; second process only if the benchmark requires it |
| Human decision | Mass scan, archive OCR, and faithful copy are a separate project. This change extracts only what consultation and cards need. Isolate ingest before scaling volume if attention latency suffers. |
| Signed by | Product owner, review form |
| Date | 2026-12-22 |

---

## D4. Minimum extractor quality and OCR fallback

**Question.** What minimum quality must the extractor pass on real Epuyén PDFs, and what happens if OCR fails?

**Signed decision.** The winning extractor is chosen by benchmark, not by name. On the municipal set that is in scope for this change — digital ordinance, resolution, form with tables, and document with annexes — it MUST:

1. Produce reviewable text a staff member can compare with the original page.
2. Preserve article or section numbering when the original has it.
3. Keep table columns distinguishable, not a flat word stream.
4. Keep page references usable as card sources.

If extraction fails: keep the original file, mark extraction failed with a reason, and allow a manual transcription as a **separate** source. Do not invent missing text. Do not publish a card whose required source cannot be reviewed.

Mass scanning, archive OCR, and faithful digital-copy certification stay out of this change, per signed D3.

**Why.** “Text came out” is not enough. A flattened table or a file with no reviewable text can look indexed and still be unusable.

| Field | Value |
|---|---|
| Recommended | Benchmark on real Epuyén PDFs; fail closed; manual text stays a separate source |
| Human decision | Accept the benchmark criterion and the separate manual-text fallback |
| Signed by | Product owner, review form |
| Date | 2026-12-22 |

---

## Deferred questions

These stay open and MUST NOT block D1–D4:

| Question | Why it can wait |
|---|---|
| After classification, does the citizen later continue with an area bot? | First evolution keeps the current WhatsApp thread and human handoff. |
| Is prepared handoff only inbox context, or a later appointment module? | Appointments are out of the first change. |
| Mass scanning, archive OCR, and faithful digital-copy certification | Separate line or project, per signed D3. |

---

## Formal path after signature

Institutional formality and technical formality stay separate.

1. **Ceiling approval.** Done on 2026-12-22: [municipal-information-vision.md](municipal-information-vision.md) is accepted as the program frame: archive + cards + attention. Main specs stay untouched.
2. **Scoped proposal.** Only then open `openspec/changes/<name>/`. Copy the Why. Restrict What Changes to the first evolution that D1–D4 allow: extraction for internal consultation and cards, source separation, archive consultation without a card, cards with states and SQL ACL, citizen WhatsApp from published cards only. Leave out appointments, GDE/expedientes, area bots, mass scanning, archive OCR, and faithful-copy certification.
3. **Delta specs and `design.md`.** Map to what already exists: `knowledge-docs`, worker `index_document` / `bot_reply` / `assistant_ask`, SQL search functions, `/settings/knowledge`. State explicitly that `index_status` is not a publication state.
4. **Gate in `tasks.md`.** Put first the in-scope PDF benchmark and the two mandatory walkthroughs: staff archive without a card, and ordinance to WhatsApp with draft cards blocked. Mass card generation comes after those gates.
5. **Double human OK.** Review after `ff` (proposal / specs / design / tasks). Second OK before apply / archive.

Until a human OK to open an OpenSpec change, step 2 MUST NOT start.

---

## Signature

| Gate | State |
|---|---|
| D1 card publisher | Signed: admin and owning area lead |
| D2 WhatsApp v1 retrieval | Signed: published cards only |
| D3 scanning, OCR, faithful copy, worker isolation | Signed: mass scan / archive OCR / faithful copy out of this change; isolate ingest before scaling volume if attention latency suffers |
| D4 extractor quality and extraction fallback | Signed: benchmark + separate manual text |
| Vision ceiling accepted | Signed: 2026-12-22, product owner |
| OpenSpec change opened | Forbidden until a human OK to open the change |
