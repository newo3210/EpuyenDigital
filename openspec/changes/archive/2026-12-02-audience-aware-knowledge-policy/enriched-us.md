# Enriched US — Audience-aware municipal knowledge policy

**Change name:** `audience-aware-knowledge-policy`  
**Date:** 2026-12-01  
**Source:** Product conversation (knowledge corpus scale, dual audience, no fine-tuning)  
**Roadmap:** Phase 6 residuals / knowledge of BOT knowledge (BOT-01, BOT-02, BOT-10, BOT-13) + internal ops assist

## Problem

The current knowledge UI is a flat text upload. The municipality needs a large official document repository cataloged by area, with access flags. The citizen-facing bot must draft answers without oversharing or handing over documents. Operators and areas need a looser assistant that can draft fuller answers and share files across areas.

Fine-tuning / “training weights” is explicitly rejected: learning means a growing curated corpus + retrieval + policy, not model retraining.

## Actors

| Actor | Channel | Goal |
|---|---|---|
| Citizen (poblador) | WhatsApp | Get orientation (steps, public requirements) without raw internal docs |
| Operator / area lead | Panel | Ask the bot, get richer drafts, attach/share official files to notes/tasks/handoffs |
| Admin | Panel | Catalog, set policies, activate/reindex, global pause |
| Support | Panel | Read metadata / bot_runs; no knowledge mutation |

## Happy path

1. Admin (or area lead for their area) registers a municipal PDF/text under an area with visibility and audience-use flags.
2. Index job chunks + embeds; document becomes retrievable per policy.
3. Citizen asks on WhatsApp → retrieval uses **citizen** predicate → LLM drafts a **constrained** reply → no attachment unless `citizen_use=attach` (rare) → `bot_runs` stores sources + audience.
4. Operator asks in panel (internal assistant) → retrieval uses **operator** predicate (broader) → looser draft + optional file share to note/task/cross-area handoff when `internal_use` allows.
5. Composer blocks re-sending `internal_only` attachments to the citizen WhatsApp thread.

## Error / edge cases

- Expired / inactive docs excluded from all retrieval.
- `restricted` / `internal` docs never enter citizen retrieval even if embedding matches.
- Low confidence on citizen path → clarify once or handoff (existing BOT rules).
- Cross-area share without `share_cross_area` / `share_with_areas` → denied.
- Operator tries to attach internal file to citizen composer → blocked with clear error.
- Missing LLM/embedding keys → index may stay text-only fallback; citizen answers must still refuse invention (handoff if empty).

## Assumptions (need human OK)

1. **Internal channel v1 = panel only** (ask-bot + attach to notes/tasks/drafts). No separate operator WhatsApp bot in this change.
2. **Who uploads:** admin for any area; area leads for documents owned by their areas; operators cannot mutate; support cannot mutate.
3. **Cross-area:** default deny; allow via `share_with_areas` or org-wide internal flag on the document.
4. **This change wires real embeddings + chat LLM** (`LLM_CHAT_*`, `LLM_EMBEDDING_*`) for drafting; trigram remains fallback when embeddings unavailable.
5. **No fine-tuning / continuous weight training.**
6. **Bulk DMS UX** (full tree, mass import) may be MVP-catalog (list + filters by area/flags) first; mass import can be follow-up if scoped out in approval.

## Out of scope

- Fine-tuning / private model hosting
- Meta Cloud API
- Full GDE / expediente digital
- Citizen self-serve document portal
- Automatic nightly “retrain”
- WA-08 general media composer (except knowledge-driven official file send under policy)
- Phase 7 OPS dashboards

## Success criteria (testable)

1. Same corpus serves citizen and operator with different retrieval/generation/attach outcomes for the same question.
2. Internal document never appears in citizen WhatsApp answer or as citizen attachment.
3. Operator can receive a draft that cites internal sources and attach a shareable file to a task/note for another area when flags allow.
4. Every bot attempt records `audience`, sources, and decision in `bot_runs`.
5. Designers can read proposal/design/specs and implement UI for catalog + flags without reading code.
