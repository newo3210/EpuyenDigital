# Unit tests — audience-aware-knowledge-policy

Date: 2026-12-02  
Branch: `cursor/audience-aware-knowledge-policy-472e`

## Command

```text
npm test
```

`pretest` builds `@epuyen/shared` (`tsc -p tsconfig.json`) before Vitest.

## Result

PASS. Vitest 3.2.4: **97 files, 717 tests**, exit code 0. Duration about 114s.

Relevant new or updated suites:

| Suite | Tests | What it covers |
|---|---|---|
| `packages/shared/src/domain/audience-policy.test.ts` | 14 | Eligibility, citizen attach, cross-area share, prompts, grounded reply |
| `packages/shared/src/domain/bot-decision.test.ts` | 8 | Citizen never answers from internal hits; summarize has no file; operator proposes ids |
| `packages/shared/src/infrastructure/env.test.ts` | 4 | LM Studio URL `http://100.64.0.2:1234/v1` parses |
| `worker/src/jobs/bot-reply.test.ts` | 3 | `audience=citizen`; internal hit does not enqueue a knowledge file |
| `worker/src/jobs/index-document.test.ts` | 3 | Embed 1536, dimension failure, simple PDF extract |
| `worker/src/jobs/assistant-ask.test.ts` | 2 | Operator draft; no `send_outbound` |
| `worker/src/jobs/citizen-attach.test.ts` | 2 | Internal blocked before Evolution; public attach calls send |
| `worker/src/infrastructure/llm/chat-client.test.ts` | 2 | Missing config error; OpenAI-compatible POST paths |
| `apps/web/src/features/knowledge/audience-migration.test.ts` | 4 | Static SQL: area lead, no client writes, no WhatsApp enqueue in attach RPC |
| `apps/web/src/features/assistant/ask.test.ts` | 2 | Operator decision helper |
| `apps/web/src/features/outbound/citizen-knowledge-send.test.ts` | 2 | Composer guard refuses internal files |
| `apps/web/src/presentation/assistant/assistant-panel.test.tsx` | 1 | Support sees the form and no attach control |
| `apps/web/src/presentation/layout/nav-items.test.ts` | 4 | `/assistant` and knowledge roles |

## Typecheck

```text
$env:NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321"
$env:NEXT_PUBLIC_SUPABASE_ANON_KEY = "typecheck-anon-key"
npm run typecheck
```

- `@epuyen/shared`: PASS
- `@epuyen/web` (`next typegen && tsc --noEmit`): PASS (public Supabase vars are required by `next.config.ts` at load time; this worktree has no `.env.local`)
- `@epuyen/worker`: PASS
- `tsc -p supabase --noEmit`: FAIL in `supabase/seed/seed.ts` (pre-existing). `whatsapp_line_secrets` upsert union omits `webhook_secret_ciphertext` on the plaintext branch. That table type was not changed in this change (`git diff` on `database.types.ts` only adds knowledge RPC signatures).

## Not covered here

Live Postgres, pgTAP `011_audience_knowledge.test.sql`, HTTP, and the browser. See the sibling reports.
