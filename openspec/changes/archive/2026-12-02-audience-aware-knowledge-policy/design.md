## Context

Archived `chatbot-llm` delivered dual jobs (`process_inbound` + `bot_reply`), `knowledge_documents` / `knowledge_chunks`, admin text UI, and a pure `decideBotReply` tree. Retrieval is trigram/`ilike`; `embedding` is unused; model is labeled `rules+rag`. Product now requires a large municipal corpus by area, dual audiences, and policy-gated drafting/attachments—without fine-tuning.

Related docs: `docs/data-model.md` (knowledge tables), `docs/flows.md` (bot.reply), `docs/backend-standards.md` (RAG cite-or-handoff), `.planning/PROJECT.md` (fine-tune out of scope).

## Goals / Non-Goals

**Goals:**
- Single corpus, multiple audiences (`citizen` | `operator`).
- Catalog by area with visibility + use flags.
- Citizen WhatsApp: filtered retrieval → constrained draft → almost never attach.
- Operator panel: broader retrieval → looser draft → attach/share files across areas when allowed.
- Deterministic filters before LLM; LLM never is the sole ACL.
- Embeddings + chat LLM wired; honest fallback when keys missing.
- Auditability via `bot_runs` (audience, sources, decision).

**Non-Goals:**
- Fine-tuning / continuous weight training.
- Separate operator WhatsApp bot line (v1 = panel).
- Full GDE / expediente replacement.
- Citizen self-serve document library.
- Replacing inbox/task workflows (assistant only drafts/attaches into existing entities).

## Decisions

### D1 — Corpus + policy, not training
“Learn more” = more curated documents + better index + feedback FAQs. No model fine-tune. Aligns with PROJECT out-of-scope.

### D2 — Audience as first-class request context
Every bot invocation carries `audience: citizen | operator` (+ `actor_user_id`, `actor_area_ids` for operator). WhatsApp inbound always `citizen`. Panel assistant always `operator`.

### D3 — Three filter stages
1. **Retrieval ACL (SQL):** active, in-date, org, area/share rules, audience-use flags.
2. **Generation policy (application):** prompt/template strictness by audience; refuse invention; citizen banned topics from internal chunks (already excluded by stage 1).
3. **Delivery ACL:** attach/share only if flags allow; citizen WhatsApp blocked for `internal` / `restricted` files.

### D4 — Document policy fields (minimum)
On `knowledge_documents` (names illustrative; Zod + migration are source of truth):
- `visibility`: `public_guidance` | `internal` | `restricted`
- `citizen_use`: `none` | `summarize_only` | `cite_title` | `attach`
- `internal_use`: `summarize` | `cite` | `attach` | `share_cross_area`
- `area_id` (owner area; null = org-wide catalog entry)
- `share_with_area_ids` uuid[] or junction table (default empty = no cross-area)
- existing `is_active`, `valid_until`, `source_kind`, `storage_path`

Rules of thumb:
- `visibility=internal|restricted` ⇒ citizen retrieval denied regardless of `citizen_use`.
- `citizen_use=attach` only valid with `visibility=public_guidance`.
- Cross-area operator attach requires `internal_use` including share + target area in share list (or org-wide internal allow).

### D5 — Internal assistant surface
New panel capability (e.g. `/assistant` or thread/task side panel): question → draft markdown + source list + optional “attach to note/task/conversation”. Does not auto-send to WhatsApp.

### D6 — Leakage guard
Outbound composer and bot citizen path MUST reject attaching storage objects tagged internal-only. Prefer storing share artifacts on notes/tasks with `visibility` metadata rather than dropping files into citizen `messages` rows.

### D7 — LLM boundaries
- Embedding client + chat client in `worker/src/infrastructure/llm/` (extend beyond vision).
- Zod schemas for LLM structured output (answer, citations chunk ids, optional attach document ids).
- Citizen prompt: short orientation, public steps only, cite title only if `cite_title|attach`.
- Operator prompt: may quote excerpts from retrieved internal chunks; may propose attach ids.

### D8 — Indexing
`index_document`: extract text (PDF path when storage present), chunk, embed into `knowledge_chunks.embedding`, set `index_status`. Reindex RPC rebuilds chunks. Trigram/`content` search remains fallback when embedding null.

## Clean Architecture mapping

| Layer | Responsibility | Concrete paths |
|---|---|---|
| Presentation | Catalog UI, flags forms, assistant UI, composer error | `apps/web/src/presentation/knowledge/**`, `presentation/assistant/**`, inbox composer |
| Application / services | Audience policy, draft orchestration, attach decisions | `apps/web/src/features/knowledge/**`, `features/assistant/**`, `packages/shared/src/domain/bot-decision*.ts`, `audience-policy.ts` |
| Infrastructure / repositories | RPCs, Storage, LLM HTTP, jobs | `apps/web/src/infrastructure/repositories/knowledge.ts`, `worker/src/jobs/{index-document,bot-reply,assistant-ask}.ts`, `worker/src/infrastructure/llm/**`, `supabase/migrations/**` |
| Contracts | Zod env, policy enums, LLM output, RPC payloads | `packages/shared/src/contracts/**`, `packages/shared/src/infrastructure/env.ts` |

## Zod / LLM contracts

- `audienceSchema`: `citizen | operator`
- `knowledgeVisibilitySchema`, `citizenUseSchema`, `internalUseSchema`
- `assistantAskInputSchema` / `assistantAskResultSchema`
- `botDraftLlmOutputSchema`: `{ answerText, citationChunkIds, proposedAttachDocumentIds, confidence }`
- Env: existing `LLM_CHAT_*`, `LLM_EMBEDDING_MODEL` (+ base URL/key); fail soft to handoff/fallback with logged reason

## SQL / RLS notes

- Keep authenticated **no direct INSERT/UPDATE/DELETE** on knowledge tables; admin/lead via SECURITY DEFINER RPCs with `search_path ''` + `auth.uid()` role/area checks.
- `search_knowledge_chunks(p_org_id, p_query, p_audience, p_actor_area_ids, p_limit)` enforces D3 stage 1.
- pgTAP: citizen search never returns internal doc; operator cross-area denied without share; support cannot upsert.

## Risks / Trade-offs

| Risk | Mitigation |
|---|---|
| Operators paste internal drafts into WhatsApp | Composer block on internal attachments; UX copy; optional watermark on internal drafts |
| Over-filtering → chronic citizen handoff | Public_guidance corpus + FAQ distillation follow-up; tune threshold per audience |
| Embedding cost/latency | Cap chunk count; batch index; cache; dry_run still records runs |
| Large PDF ingest complexity | Start with text+PDF text extract; OCR deferred |
| Scope creep into full DMS | Catalog list+filters MVP; mass import follow-up |

## Round 1 corrections (adversarial FAIL)

- Direct `SELECT` on `knowledge_chunks` is revoked for `authenticated`. Document rows use the operator audience predicate. Catalog list and search stay on SECURITY DEFINER RPCs.
- Uploads and indexing use the private bucket `knowledge-docs`. Citizen file delivery downloads bytes and sends a buffer. The job does not accept an orphan storage key.
- Embedding dimension stays `vector(1536)`. A failure or a different length still indexes the text and leaves `index_status = ready` with the reason on `index_error`, so trigram search works.
- Chat `response_format` defaults to plain text so LM Studio is not required to accept `json_object`. The caller parses JSON from the message content.
- The panel assistant is the interactive path (timeout, env contract, optional query embedding). It enqueues `assistant_ask` with `recordedRunId`. The worker runs the full handler only when that id is absent.
- Literal PDF `(...) Tj` extraction is a limited fallback. Operators paste `body_text` for real municipal PDFs until a PDF library is added.

## Round 2 corrections (M-R1)

- Direct `SELECT` on `bot_runs` is revoked for `authenticated`. The conversation-visible policy is dropped.
- `list_bot_runs` returns `audience = citizen` runs for the thread UI.
- `list_operator_assistant_runs` returns operator drafts to the asking actor, and to admin and support in the same org. Another operator who can open the conversation does not receive those drafts.

## Rollback

Feature-flag `MESA_BOT_ENABLED` / org `mesa_bot_enabled`; disable assistant route; documents remain stored; prior trigram path can remain callable if embedding search empty.
