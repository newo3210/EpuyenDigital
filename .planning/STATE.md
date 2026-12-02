# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-09-30)

**Core value:** Ningún mensaje de un vecino queda sin respuesta ni sin dueño: bot con info oficial o cola visible con trazabilidad.
**Current focus:** `audience-aware-knowledge-policy` archived 2026-12-02 — next slice awaits direction (OPS / D6 / STT / WA residuals)

## Current Position

Phase: 6 knowledge deepening archived on branch `cursor/audience-aware-knowledge-policy-472e` (PR #12)  
Plan: OpenSpec archived as `openspec/changes/archive/2026-12-02-audience-aware-knowledge-policy`  
Status: Apply + adversarial PASS WITH GAPS + **human OK** (NO_DOCKER accepted) + archive OK  
Last activity: 2026-12-02 — archive audience-aware-knowledge-policy

Progress: [██████████] Phase 6 MVP + audience-aware knowledge archived

## Performance Metrics

**Velocity:**
- Total plans completed: 8 (… + chatbot-llm + audience-aware-knowledge-policy)
- Average duration: -
- Total execution time: -

*Updated after each plan completion*

## Accumulated Context

### Decisions

- [2026-11-08 merges]: PR #9/#8/#10/#11 into main.
- [2026-11-08 Phase 6]: Dual jobs pet+mesa; trigram MVP; archive PASS WITH GAPS.
- [2026-12-01]: Dual audience knowledge proposed (no fine-tuning).
- [2026-12-02]: Apply + adversarial PASS WITH GAPS; human accepted NO_DOCKER; archived `2026-12-02-audience-aware-knowledge-policy`.
- LLM voice: institutional Argentine Spanish via system prompt (not coloquial).
- LLM provider: OpenAI-compatible / LM Studio via `LLM_CHAT_BASE_URL`.

### Pending Todos

- Merge PR #12 when CI/review ready
- Optional live `npm run test:db` / LM Studio smoke when Docker + Tailscale available
- Residuals: D6 confirm→write, real STT/media summary, richer PDF extract
- WA-08 media outbound and WA-11 send_mode chooser
- Phase 7 OPS metrics (when directed)
- Archive hygiene for `inspectoria-pet-registry-ux-v2`

### Blockers

None for archive. Live DB residual accepted by human 2026-12-02.
