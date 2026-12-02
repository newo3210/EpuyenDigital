# Database verification — audience-aware-knowledge-policy

Date: 2026-12-02

## Status: NO_DOCKER

`docker` is not on PATH (`CommandNotFoundException`). `supabase` CLI is not installed (`NO_SUPABASE_CLI`). No local Postgres was started. pgTAP was not executed.

## Artifacts present (not applied)

- Migration: `supabase/migrations/20261202120000_audience_aware_knowledge.sql`
- pgTAP: `supabase/tests/011_audience_knowledge.test.sql` (`plan(16)`)
- Static assertions: `apps/web/src/features/knowledge/audience-migration.test.ts` (4 tests, PASS under `npm test`)

## What a live run still has to prove

1. Check `knowledge_documents_citizen_attach_public` rejects `citizen_use=attach` on internal/restricted rows (`23514`).
2. `upsert_knowledge_document` returns `INVALID_FIELD` for that combo and `FORBIDDEN` for operator, support, and an area lead writing another area.
3. `search_knowledge_chunks` with `audience=citizen` returns 0 chunks for the internal fixture and at least 1 for the public fixture.
4. Operator search returns the shared Obras document to Acción Social and 0 to an unrelated area.
5. Inactive documents return 0. List filter for Obras returns the two Obras fixtures when org-wide is excluded.
6. `attach_shared_knowledge` inserts a link and does not insert `send_outbound`. Support attach is `FORBIDDEN`.
7. `insert_bot_run` stores `audience=citizen`. Cosine path uses `extensions.<=>` when a 1536-dimension embedding is passed.
8. Archived `010_chatbot_llm.test.sql` still calls the 8-argument upsert and 3-argument search (defaults keep citizen behavior).

Do not treat this file as a passing database gate.
