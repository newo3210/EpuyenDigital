## Why

The municipality’s official knowledge is not a handful of text FAQs: it is a large document repository organized by municipal areas. The citizen WhatsApp bot must draft helpful answers **without oversharing** (no raw internal manuals, rare attachments). Operators and areas need a **looser internal assistant** that can draft fuller answers and **share files across areas**. Today’s flat `/settings/knowledge` text upload and trigram-only `rules+rag` path cannot express catalog, audience policies, or that dual behavior. Fine-tuning is rejected; “learning” means a curated corpus + policy-aware RAG.

Roadmap: **Phase 6 residuals / knowledge deepening** · Requirements: **BOT-01, BOT-02, BOT-10, BOT-13** (extends archived `chatbot-llm` MVP gaps: embeddings, PDF, audience policy).

## What Changes

- Promote knowledge into an **area-cataloged document repository** with visibility and audience-use flags.
- Introduce **audience-aware policy** (`citizen` vs `operator`): separate retrieval predicates, generation strictness, and attach/share rules.
- Wire **embeddings + chat LLM** for drafting from filtered chunks (trigram fallback when embeddings unavailable).
- Add **internal bot assistant** in the panel (ask → draft → optional attach to note/task/handoff), with broader permissions than WhatsApp.
- Prevent leakage: composer/outbound MUST NOT send `internal_only` files to citizen WhatsApp.
- Extend `bot_runs` with audience and richer source metadata for operator visibility.
- Update root docs (`ARCHITECTURE_SDD.md`, `STUDENT_DECISION_LOG.md`) and product docs (`data-model`, `flows`).

## Capabilities

### New Capabilities
- `knowledge-catalog`: area-scoped municipal document catalog, metadata, activation, reindex, PDF/text ingest.
- `audience-knowledge-policy`: flags and enforcement for citizen vs operator retrieval, drafting, and file delivery.
- `internal-bot-assistant`: panel ask-bot for operators/area leads with looser drafting and cross-area file share.

### Modified Capabilities
- `knowledge-base`: extend admin upload beyond text MVP; area + policy fields; embeddings on index.
- `bot-decision`: citizen path uses constrained generation; never invent; respect audience filters before answer/handoff.
- `whatsapp-outbound`: official file send only when citizen attach policy allows; block internal-only media to citizens.

## Impact

- DB: extend `knowledge_documents` (+ policy columns), `knowledge_chunks.embedding` usage, `bot_runs.audience`; Storage `knowledge-docs`.
- Worker: `index_document` embeds; `bot_reply` takes audience; new internal ask job or shared decision service; LLM chat + embedding clients.
- Web: knowledge catalog UI (designers); internal ask panel; composer guard for internal attachments.
- Env: `LLM_CHAT_*`, `LLM_EMBEDDING_*` (placeholders already in shared env) become required for full quality.
- Out of scope: fine-tuning, operator WhatsApp bot, full DMS mass-import UI (unless approved), Phase 7 metrics.
