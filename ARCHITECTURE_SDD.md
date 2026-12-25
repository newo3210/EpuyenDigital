# Architecture SDD

> **Language:** English (technical contract).
> **Location:** repository root `ARCHITECTURE_SDD.md`.
> Updated on every OpenSpec change that alters flow, schemas, routes, or models.

**Last updated:** 2026-12-25  
**Related OpenSpec change:** `openspec/changes/vercel-shared-build/` (panel compile on Vercel) and `openspec/changes/prod-schema-bridge/` (production catch-up). Prior knowledge changes `pdf-extraction-pipeline` and `institutional-knowledge-cards` remain unarchived pending human OK.

---

## 1. System overview

"Mesa de Entrada Digital" is a web messaging panel for the Municipality of Epuyén. Citizens write through WhatsApp (Evolution API). Operators claim, delegate, and resolve threads in `/inbox`. Verticals such as Inspectoría run area workflows on the **same** WhatsApp line initially (`+5492944216586`), with line `default_area_id` → Mesa de Entrada. A manual area change is a human label only: every non-fromMe inbound still enqueues `process_inbound`.

**Integrated baseline:**

- **Foundation** (archived): operator auth, org tenancy helpers, profiles, error tracking, panel shell.
- **Inspectoría pet registry** (main): Evolution webhook, worker jobs, registration state machine, animal tables.
- **Areas + operators admin** (archived): `areas` / `area_members`, profile email/deactivation, admin UI.
- **WhatsApp channel core** (archived): `conversations`, encrypted line secrets, inbound hardenings, delivery ACK persistence, admin `/settings/lines`, text composer with `send_mode` guard.
- **Mesa de entrada inbox**: claim/delegate/accept/reject/move/resolve/reopen, area-scoped reads, business-hours SLA, queue filters, ticks, OpenStreetMap links, quick replies.
- **Pobladores ficha** (archived): org-wide citizen search, profile edit, register, merge, and a manual-source guard.
- **Tasks, notes, and audit** (archived): task board and lifecycle, notes with seals, external WhatsApp contacts, case export, citizen timeline/merge extended for tasks and notes.
- **Chatbot LLM** (archived): knowledge corpus + chunks, `bot_reply` beside `process_inbound`, `bot_runs` decision log, admin knowledge UI, claim/resolve pause/resume `bot_state` (resolve respects org pause).
- **Audience-aware knowledge** (archived): one corpus, `citizen` vs `operator` retrieval, catalog flags, embeddings + OpenAI-compatible chat, panel assistant. No fine-tuning and no operator WhatsApp bot.
- **Institutional knowledge cards** (this change): reviewable extraction with Poppler `pdftotext -layout`, original / extracted / manual sources kept apart, staff consultation without a card, one card entity with SQL publication, citizen WhatsApp answers only from published citizen cards. Mass scanning, archive OCR, and faithful digital-copy certification stay out.

**Deferred follow-ups:**

- Panel media send (WA-08) and a `send_mode` admin chooser (WA-11).
- OPS metrics dashboards.
- Do **not** overload `citizens.latitude/longitude` (pet registration GPS) with mesa inquiry pins (inquiry coords live on `messages`).
- Do **not** gate `process_inbound` on the conversation area.

## 2. Layer mapping (this project)

| Conceptual layer | Paths in this repo | Notes |
|---|---|---|
| Presentation / HTTP thin | `(panel)/inbox/**`, `(panel)/assistant`, `(panel)/citizens/**`, `(panel)/tasks/**`, `(panel)/settings/{lines,quick-replies,hours,external-contacts,knowledge,knowledge/[documentId]}`, `presentation/{inbox,assistant,citizens,tasks,notes,knowledge,whatsapp}/**` | No Supabase imports in presentation. Support renders no mutating controls and cannot attach assistant files. |
| Application / services | `features/{inbox,citizens,tasks,notes,outbound,knowledge,assistant}/**`, `packages/shared` audience policy and card publication rules, worker jobs (`bot_reply`, `index_document`, `assistant_ask`) | Retrieval ACL is SQL. Citizen WhatsApp uses published cards only. Generation uses the policy-filtered hits. Delivery rejects internal files before Evolution. |
| Infrastructure / repositories | `infrastructure/repositories/knowledge.ts`, `worker/src/infrastructure/llm/{chat,embedding,extract-text}-client` / `extract-text.ts`, migrations `20261202120000_audience_aware_knowledge.sql`, `20261202143000_knowledge_rls_storage_guards.sql`, `20261202160000_bot_runs_select_guard.sql`, `20261224120000_institutional_knowledge_cards.sql` | `search_knowledge_chunks` and `search_published_citizen_cards` are service-role. Operators call `operator_search_knowledge` and `operator_search_knowledge_cards`. Authenticated cannot `SELECT` `knowledge_chunks` or `bot_runs`. Card writes go through SECURITY DEFINER RPCs. |
| Contracts / schemas | `packages/shared/src/contracts/knowledge-policy.ts`, `knowledge-cards.ts`, `domain/audience-policy.ts`, `domain/bot-decision.ts`, `domain/knowledge-cards.ts` | Zod rejects `citizen_use=attach` unless visibility is `public_guidance`. Card status is independent of `index_status`. LLM drafts are JSON (`answerText`, citations, proposed attaches, confidence). |

## 3. Data & control flow

### 3.1 Inbound WhatsApp

```text
Citizen (WhatsApp) → Evolution → POST /api/webhooks/evolution
  → normalize (ignore group/broadcast/newsletter; resolve @lid; fromMe; media/location)
  → verify line webhook secret (fail closed if missing)
  → if phone matches an active external_contact: apply_external_task_command; optional send_outbound help/ack; stop (no citizen stub, no process_inbound)
  → upsert citizen stub + conversation (default_area_id)
  → idempotent message upsert (line_id, external_id)
  → if the thread was resolved and the message is from the citizen, service-role reopen_conversation (idempotent per message id)
  → enqueue process_inbound + bot_reply (+ download_media / transcribe_audio / summarize_media as needed)
Worker → pet state machine unchanged; download_media idempotent on storage_path
Worker → bot_reply always `audience=citizen`: silent when kill switch / org pause / human owner / bot_state paused|handoff / open pet session; else privacy → hours → policy search (public guidance only) → chat LLM or extractive fallback → clarify once → handoff once; `bot_runs.audience=citizen`; attach a file only when `citizen_use=attach`
Worker → external_notify → send_outbound protocol text; idle tick may call abandon_stale_tasks
messages.update → delivery_ack → update outbound delivery_status
```

### 3.1b Audience-aware knowledge and internal assistant

```text
Admin or area lead → /settings/knowledge
  → upsert_knowledge_document (visibility, citizen_use, internal_use, share_with_area_ids)
  → a paste beside a stored file is written to manual_text, never over the original
  → invalid citizen attach on internal/restricted is rejected
  → job index_document reads bucket knowledge-docs (not animal-media)
     → pdftotext -layout on the original PDF; fail closed with PDF_TEXT_UNAVAILABLE or EXTRACTOR_UNAVAILABLE
     → persist every page in extracted_pages, including pages with empty text
     → persist extracted_text / extracted_pages separately from manual_text
     → chunk extracted text first, then a separate manual transcription
     → embed when the vector is 1536
     → on embedding failure or another dimension: store text chunks, index_status ready, index_error notes the reason
     → replace_knowledge_chunks
  → /settings/knowledge/[documentId] consults original + extracted text with no card required; empty pages stay listed
  → cards stay draft until SQL review/publish; admin publishes any card; owning area lead publishes only led areas

Citizen WhatsApp → bot_reply audience=citizen
  → search_published_citizen_cards only (published, in-date, citizen audience, public_guidance, citizen_use <> none)
  → no chunk fallback; missing cards clarify or hand off
  → chat completion (response_format defaults to text) when LLM_CHAT_* is set, else extractive text
  → send_outbound text
  → a knowledge file requires knowledgeDocumentId; the worker downloads knowledge-docs bytes and sends that buffer

Operator → /assistant
  → operator_search_knowledge_cards then operator_search_knowledge (audience=operator, caller areas, optional query embedding)
  → runOperatorAsk → record_operator_assistant_run
  → enqueue assistant_ask with recordedRunId (worker does not draft twice)
  → thread UI calls list_bot_runs (citizen rows only)
  → operator drafts are read with list_operator_assistant_runs (author, or admin and support)
  → optional attach_shared_knowledge to a note or task
  → no WhatsApp job

Inbox composer → optional public document id
  → enqueue_citizen_knowledge_send (policy + storage path from the row, no client mediaPath)
```

LLM base URLs are OpenAI-compatible (LM Studio, Tailscale, or cloud). Missing keys fall back to extractive drafts. There is no fine-tuning.

### 3.2 Operator outbound

```text
Inbox thread → sendComposerTextAction
  → ensure_owner_for_reply (claim, accept, or NOT_OWNER with the other name)
  → normalize phone → decideSend(org send_mode)
  → dry_run/allowlist-block: persist simulated/blocked, no Evolution
  → production/allowlisted: Evolution sendText + persist outbound
```

### 3.3 Line admin

```text
Admin → /settings/lines → create/update (RLS) + upsert ciphertext secrets (service role)
  → Probar conexión → Evolution connectionState → status/last_status_at
```

## 4. Routes

### 4.1 Pages

| Path | Notes |
|---|---|
| `/login` | Email/password operator sign-in |
| `/inbox` | Queue from `list_inbox_queue` (unowned FIFO, then owned by latest inbound). Filters. |
| `/inbox/[conversationId]` | Thread, ticks, OSM links, events, claim/delegate/move/resolve, text composer, ficha, create task, notes, bot_runs, case export |
| `/settings/quick-replies` | Admin quick replies |
| `/settings/hours` | Admin business hours and holidays |
| `/settings/external-contacts` | Admin external WhatsApp contacts for task delegation |
| `/settings/knowledge` | Catalog for admin and area lead: area, visibility, use flags, PDF/text, activate, reindex, consult. `index_status` is processing only. Bot pause stays admin-only. |
| `/settings/knowledge/[documentId]` | Consult original and extracted text without a card. Draft, review, and publish cards. Publish hidden unless admin or owning area lead. |
| `/assistant` | Internal assistant for admin, area lead, operator, and support. Support can ask and cannot attach. |
| `/citizens` | Search by name, DNI (`document_id`), or phone. Empty query lists nothing. |
| `/citizens/[id]` | Ficha, missing fields, register, timeline (messages/events/animals/notes/tasks), merge into this record. A merged row redirects to the keeper. |
| `/tasks` | Board with status/area filters; overdue first |
| `/tasks/[taskId]` | Detail, transitions, history, notes |
| `/settings/profile` | Name + avatar |
| `/settings/areas` | Admin areas |
| `/settings/operators` | Admin operators |
| `/settings/lines` | Admin WhatsApp lines + connection test |
| `/support/errors` | Support/admin error list |

### 4.2 API

| Method | Path | Auth |
|---|---|---|
| GET | `/api/health` | none |
| POST | `/api/webhooks/evolution` | per-line webhook secret |
| POST | `/api/errors/report` | session |

## 5. Data schemas & models

Production catch-up (`20261105120000_prod_inspectoria_schema_bridge.sql`): the live database had the Inspectoría `areas` shape (`slug`, no `is_default`) and migration history that `main` no longer contains. The bridge adds `is_default` and SLA columns, makes `slug` optional, restores nullable `whatsapp_line_secrets.webhook_secret`, drops the Inspectoría `jobs_job_type_check`, and inserts Mesa de Entrada as the default area without changing the Inspectoría id. Inspectoría-only columns and `complete_animal_registration` with `p_area_id` stay. After the pending `main` migrations, `schema_migrations` matches the `main` files. The seven historical Inspectoría versions are no longer listed; the objects they created remain.

Migration `20261107010000_whatsapp_channel_core.sql`:

- `whatsapp_lines`: `default_area_id`, `last_status_at`, status ∈ `connected|disconnected|error`
- `whatsapp_line_secrets`: `webhook_secret_ciphertext` (+ existing `api_key_ciphertext`); revoke authenticated; legacy `webhook_secret` for local seed
- `conversations`: unique `(org_id, line_id, phone_normalized)`; preview columns; `sla_due_at` from a BEFORE trigger using area critical minutes and `org_settings` business hours
- `conversation_events`, `conversation_reads`, `quick_replies`
- Transitions are `SECURITY DEFINER`, `search_path = ''`, `auth.uid()` checks. Authenticated clients cannot write conversations, messages, or events directly
- Reads: admin and support see the org; area roles see `area_id` or `pending_area_id` in `current_area_ids()`, or they are owner or delegator
- `messages.conversation_id`, delivery timestamps; location stays on message
- `citizens`: `registration_status`, `whatsapp_push_name` / avatar fields (POB-01 stub). Ficha migration adds `email`, `tags`, `observations`, `field_sources`, `merged_into_id`, `registered_at`, `registered_by`. DNI stays in `document_id`.
- Citizen mutations are `update_citizen_profile`, `register_citizen`, `search_citizens`, and `merge_citizens` (`SECURITY DEFINER`, `search_path = ''`). Authenticated can SELECT the caller's organization and cannot UPDATE `citizens`. A BEFORE UPDATE trigger restores any column whose `field_sources` value is `manual` unless the session flag `app.citizen_field_write` is `operator`.
- Search is the RPC (limit 20, skips merged rows). The page does not download the citizen table.
- `list_citizen_timeline` is `SECURITY DEFINER` and returns that citizen's messages, events, animals, notes, and tasks for any operator in the same organization. Inbox message policies stay area-scoped. Merge stores the note on `merge_note`, locks both rows, and reassigns `tasks.citizen_id` / `notes.citizen_id`.
- Migration `20261108180000_tareas_notas_trazabilidad.sql`: `external_contacts`, `tasks`, `task_history`, `task_files`, `notes`, `note_reads`, `entity_mentions`, `org_settings.task_abandon_days`. Task/note transitions are `SECURITY DEFINER`. Authenticated cannot write those tables. Sealed notes reject UPDATE/DELETE. `export_case` returns JSON for a visible conversation.
- Seed: Inspectoría line `default_area_id` → Mesa de Entrada
- Bucket `whatsapp-media` (private)

Encryption: AES-256-GCM via `CREDENTIALS_ENCRYPTION_KEY` (no service-role fallback).

## 6. AI / LLM boundaries

- Pet vision stays in the worker.
- Knowledge chat and embeddings are OpenAI-compatible HTTP clients (`LLM_CHAT_*`, `LLM_EMBEDDING_*`). LM Studio example: `http://<tailscale-host>:1234/v1`.
- The model is not the ACL. SQL filters cards and chunks before the prompt. Citizen WhatsApp is cards-only. Citizen prompts use institutional Argentine Spanish and must not invent policy.
- PDF extraction requires Poppler `pdftotext` on the worker host. Missing extractor or a document with no text on any page fails closed and keeps the original file. A mixed PDF stays extractable when at least one page has text; blank pages remain in `extracted_pages`.
- Embeddings are `vector(1536)`. A different dimension or a failed embedding call still indexes the text and records the reason. Chat calls default to plain text and parse JSON from the message content so LM Studio is not required to accept `json_object`.
- `knowledge_chunks` has no authenticated `SELECT`. `knowledge_documents` SELECT follows the operator audience predicate. Catalog list and search stay on SECURITY DEFINER RPCs.
- `bot_runs` has no authenticated `SELECT`. `list_bot_runs` returns citizen runs for the thread. `list_operator_assistant_runs` returns operator drafts to the asking actor, and to admin and support. Another operator who can open the conversation does not receive those drafts.
- No weight training or fine-tuning.

## 7. Error handling

- Webhook: 503 if secret not configured; 401 on mismatch; ignore groups without persistence.
- Composer: ownership failure returns before Evolution; validation + send_mode outcomes; Evolution failures persist `failed` without leaking secrets.
- Transition functions raise `P0001` with a hint code (`CLAIM_CONFLICT`, `NOT_OWNER`, `FORBIDDEN`, `NOTE_REQUIRED`, and the rest in the design).
- Connection test: non-secret status detail only.

## 8. Panel build

- Vercel compiles `@epuyen/shared` with `tsc`, then `@epuyen/web` with `next build`.
- The shared barrel stays free of `node:crypto`. Server code imports credential helpers from `@epuyen/shared/credentials`.
- The error digest reference uses Web Crypto and keeps the same letters-only SHA-256 prefix.
- The panel install must leave `typescript`, `@types/node`, React types, `vitest`, and `@vitejs/plugin-react` available, including when npm scopes the install to `apps/web`.
- `next build` requires `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in the Vercel environment that is building, including Preview.

## 9. Local environment

- `.env.example` documents Evolution URL/instance/key, webhook secret, `CREDENTIALS_ENCRYPTION_KEY`, `SEND_MODE=dry_run`.
- Seed remains runnable in dry_run without live Evolution.
- Agent/CI without Docker: Vitest + static SQL tests; live `db reset` / curl / E2E documented as gaps.

## 10. Non-goals / out of scope (this change)

Panel media upload (WA-08), `send_mode` settings screen (WA-11), Meta Cloud API, pet-area gating, bot-authored tasks, OPS dashboards. Realtime refreshes the router; it does not patch the client cache in place. Home coordinates edited on the ficha are `citizens.latitude` / `longitude`. Message pins stay on `messages`.

## 11. Change log (architecture)

| Date | Change | OpenSpec change |
|---|---|---|
| 2026-09-30 | Design baseline at SDD bootstrap | — |
| 2026-10-05 | Foundation auth/tenancy/profile/errors archived | `foundation-workspace-auth` |
| 2026-10-12 | Inspectoría pet registry MVP + UX v2 | `inspectoria-pet-registry-bot`, `inspectoria-pet-registry-ux-v2` |
| 2026-11-04 | Reconcile foundation into main + organizations superset | `reconcile-foundation-to-main` |
| 2026-11-06 | Areas, operators admin, `current_area_ids()`, last-admin | `areas-operators-admin` |
| 2026-11-06 | Conversations, line admin, inbound/outbound channel core | `whatsapp-channel-core` |
| 2026-11-08 | Inbox triage, business-hours SLA, area reads, reopen | `mesa-entrada-inbox` |
| 2026-11-08 | Citizen ficha, manual-source guard, search, merge | `pobladores-ficha` |
| 2026-11-08 | Tasks, notes, seals, external contacts, case export | `tareas-notas-trazabilidad` |
| 2026-12-02 | Audience-aware catalog, citizen vs operator retrieval, assistant panel, embeddings | `audience-aware-knowledge-policy` |
| 2026-12-02 | Revoke direct chunk SELECT, knowledge-docs reads, citizen attach from the document row | `audience-aware-knowledge-policy` |
| 2026-12-24 | Institutional cards, source separation, pdftotext extraction, citizen cards-only retrieval | `institutional-knowledge-cards` |
| 2026-12-24 | Page-complete PDF extraction; empty pages stay visible; OCR still out of scope | `pdf-extraction-pipeline` |
| 2026-12-24 | Production Inspectoría schema bridged onto the main migration chain | `prod-schema-bridge` |
| 2026-12-25 | Panel build installs Node types and keeps `node:crypto` out of client bundles | `vercel-shared-build` |
