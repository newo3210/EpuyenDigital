# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-09-30)

**Core value:** Ningún mensaje de un vecino queda sin respuesta ni sin dueño: bot con info oficial o cola visible con trazabilidad.
**Current focus:** OpenSpec apply `audience-aware-knowledge-policy` — human approved; implementer resumed 2026-12-02

## Current Position

Phase: 6 residuals / knowledge deepening (post chatbot-llm archive on main via PR #11)  
Plan: OpenSpec `audience-aware-knowledge-policy` on branch `cursor/audience-aware-knowledge-policy-472e`  
Status: Phase 4 apply **in progress** (approved; prior apply aborted with no code on this worktree)  
Last activity: 2026-12-02 — director resumed apply after human "segui el apply"

Progress: [██████████] Phase 6 MVP archived · [████░░░░░░] knowledge policy apply

## Performance Metrics

**Velocity:**
- Total plans completed: 7 (reconcile-foundation-to-main, areas-operators-admin, whatsapp-channel-core, mesa-entrada-inbox, pobladores-ficha, tareas-notas-trazabilidad, chatbot-llm)
- Average duration: -
- Total execution time: -

*Updated after each plan completion*

## Accumulated Context

### Decisions

- [2026-11-08 merges]: PR #9 then PR #8 into main as `6c45c82`; PR #10 (tareas) merged to main; PR #11 chatbot merged.
- [2026-11-08 Phase 5]: Task transitions SECURITY DEFINER; external contacts bypass citizen stub; sealed notes immutable.
- [2026-11-08 archive]: Phase 5 archived PASS WITH GAPS (mentions/task_files + NO_DOCKER).
- [2026-11-08 Phase 6]: Dual jobs pet+mesa; trigram retrieval MVP; resolve respects `bot_paused`.
- [2026-11-08 archive]: Phase 6 archived PASS WITH GAPS (embeddings, D6 write, PDF/STT, NO_DOCKER).
- [2026-12-01]: Dual audience knowledge (citizen strict vs operator loose + cross-area share); no fine-tuning — proposed in `audience-aware-knowledge-policy`.

### Pending Todos

- Finish apply + verify + acceptance matrix for `audience-aware-knowledge-policy`
- Adversarial review in a **new session** after apply (writer ≠ reviewer)
- Live `supabase db reset` / curl / browser when containers are available
- Residuals still open if not absorbed by this change: D6 confirm→write, real STT/media summary
- WA-08 media outbound and WA-11 send_mode chooser
- Phase 7 OPS metrics (when directed)
- Archive hygiene for `inspectoria-pet-registry-ux-v2` (human testing; adversarial waived by product)

### Blockers

None for apply start. LLM voice: institutional Argentine Spanish (not coloquial); wire via system prompt, not soul.md.
