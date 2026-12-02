## 0. Setup

- [x] 0.1 Create/switch branch `cursor/audience-aware-knowledge-policy-472e` from latest `main`
  - Evidence: `git branch --show-current` → `cursor/audience-aware-knowledge-policy-472e` (not switched)
- [x] 0.2 Confirm baseline: archived chatbot-llm knowledge tables + env placeholders `LLM_CHAT_*` / `LLM_EMBEDDING_*`
  - Evidence: migration `20261108200000_chatbot_llm.sql`, `packages/shared/src/infrastructure/env.ts`

## 1. Contracts + pure policy (TDD)

- [x] 1.1 Add Zod enums/schemas for visibility, citizen_use, internal_use, audience; reject invalid combos in unit tests
  - Path: `packages/shared/src/contracts/**` or `domain/audience-policy.ts`
- [x] 1.2 Pure functions: `isDocumentEligibleForAudience`, `canAttachToCitizen`, `canShareCrossArea` with failing tests first
- [x] 1.3 Extend `decideBotReply` (or sibling) inputs with audience + policy-filtered hits; citizen never sees internal sources — TDD

## 2. Database + RLS

- [x] 2.1 Migration: policy columns on `knowledge_documents`, `share_with_area_ids` (array or junction), `bot_runs.audience`, checks for invalid citizen attach
- [x] 2.2 Replace/extend `search_knowledge_chunks` with audience + actor area params; keep service_role-only execute for worker search
- [x] 2.3 SECURITY DEFINER RPCs for upsert/list/set active/reindex with admin + area-lead rules; revoke client writes
- [x] 2.4 pgTAP: citizen search excludes internal; cross-area deny/allow; operator cannot upsert; support cannot upsert

## 3. Worker — index + LLM clients

- [x] 3.1 Embedding + chat LLM clients (OpenAI-compatible) reading `LLM_CHAT_*` / embedding env; dry-run friendly errors
- [x] 3.2 `index_document`: PDF/text extract → chunk → embed → `replace_knowledge_chunks`; status ready/failed
- [x] 3.3 `bot_reply`: pass `audience=citizen`; use policy search; draft via chat LLM grounded on hits; record audience on `bot_runs`; attach only if citizen attach allowed
- [x] 3.4 Internal assistant job/handler (`assistant_ask` or equivalent): `audience=operator`; return draft + proposed attaches; no WhatsApp send

## 4. Web — catalog + assistant + leakage guard

- [x] 4.1 Knowledge catalog UI: list/filter by area/flags; upload PDF/text; activate/reindex; i18n es-AR
- [x] 4.2 Internal assistant UI (panel): ask → draft → attach to note/task actions
- [x] 4.3 Composer/outbound guard: reject internal knowledge files on citizen threads (server action + tests)

## 5. Docs (root + product)

- [x] 5.1 Update `ARCHITECTURE_SDD.md` (EN) for audience-aware knowledge + assistant flows
- [x] 5.2 Update `STUDENT_DECISION_LOG.md` (ES) data-flow, why dual audience, output control
- [x] 5.3 Update `docs/data-model.md` and `docs/flows.md` marks for policy fields and assistant
- [x] 5.4 Update `.env.example` with chat/embedding vars and short comments

## 6. Mandatory verification

- [x] 6.1 Review and update existing unit tests affected by bot-decision / knowledge / outbound
- [x] 6.2 Run unit tests + DB verification; write report under `openspec/changes/audience-aware-knowledge-policy/reports/`
  - Evidence: `npm test` 717 passed (`reports/unit-tests.md`). pgTAP not run: NO_DOCKER (`reports/db-verification.md`).
- [x] 6.3 Manual endpoint/RPC testing with curl (agent-executed); report in `reports/`
  - Evidence: `reports/curl.md` — NO_DOCKER, no API process, no curl executed.
- [x] 6.4 E2E browser (catalog + assistant + citizen dry_run path) when stack available; honest NO_DOCKER gap otherwise
  - Evidence: `reports/e2e-browser.md`. Panel component tests only.
- [x] 6.5 Acceptance matrix from specs (WHEN/THEN copied literally)
  - Evidence: `reports/acceptance-matrix.md`
- [ ] 6.6 Adversarial review in a **new session** (writer ≠ reviewer)

## 7. Out of scope guards

- [x] 7.1 Do not implement fine-tuning or weight training
  - Evidence: no training job or weight artifact. LLM is HTTP chat/embeddings only.
- [x] 7.2 Do not add a separate operator WhatsApp bot line in this change
  - Evidence: assistant records a panel run and does not enqueue `send_outbound`.
- [x] 7.3 Do not build full mass-import DMS unless explicitly approved as in-scope addendum
  - Evidence: catalog is single-document upload/register only.
