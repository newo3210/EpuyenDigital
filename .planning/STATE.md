# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-09-30)

**Core value:** Ningún mensaje de un vecino queda sin respuesta ni sin dueño: bot con info oficial o cola visible con trazabilidad.
**Current focus:** OpenSpec `audience-aware-knowledge-policy` — apply + adversarial **PASS WITH GAPS**; awaiting human OK to push/archive

## Current Position

Phase: 6 residuals / knowledge deepening (post chatbot-llm archive on main via PR #11)  
Plan: OpenSpec `audience-aware-knowledge-policy` on branch `cursor/audience-aware-knowledge-policy-472e`  
Status: Phase 4–6 complete for this change — apply done; adversarial **PASS WITH GAPS**; archive blocked on human OK (+ optional live pgTAP)  
Last activity: 2026-12-02 — apply resumed, fix loops, re-audit PASS WITH GAPS

Progress: [██████████] Phase 6 MVP archived · [████████░░] knowledge policy apply (awaiting human archive OK)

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
- [2026-12-02]: Apply + adversarial round 1 FAIL → fixes → re-audit PASS WITH GAPS (NO_DOCKER live residual). LLM voice: institutional Argentine Spanish via system prompt.

### Pending Todos

- Human OK to push branch / update PR #12
- Human OK (or live `npm run test:db`) before `/opsx:archive`
- Optional: wire panel history to `list_operator_assistant_runs`; decide support read of operator drafts (m-R9)
- Residuals still open: D6 confirm→write, real STT/media summary, better PDF extract
- WA-08 media outbound and WA-11 send_mode chooser
- Phase 7 OPS metrics (when directed)
- Archive hygiene for `inspectoria-pet-registry-ux-v2`

### Blockers

None for code merge readiness on paper. Archive: need human OK on NO_DOCKER gap (or run pgTAP 010–013 locally).
