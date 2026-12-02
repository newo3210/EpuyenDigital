# curl / RPC — audience-aware-knowledge-policy

Date: 2026-12-02

## Status: NO_DOCKER

No API process and no Supabase URL were available in this worktree (no `.env.local`, no Docker, no Supabase CLI). No curl calls were made against `upsert_knowledge_document`, `search_knowledge_chunks`, `operator_search_knowledge`, or `/assistant`.

A later session with a running stack should:

1. As admin, POST an internal document with `citizen_use=attach` and expect `INVALID_FIELD`.
2. As operator, call upsert and expect `FORBIDDEN`.
3. As service role, `search_knowledge_chunks(..., 'citizen')` and confirm internal titles are absent.
4. As an operator JWT, `operator_search_knowledge` and confirm only owned or shared chunks return.
5. Confirm `attach_shared_knowledge` does not create a WhatsApp job.
