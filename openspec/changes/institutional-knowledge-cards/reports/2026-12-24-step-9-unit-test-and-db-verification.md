# Unit tests and database verification — institutional-knowledge-cards

Date: 2026-12-24  
Branch: `cursor/institutional-knowledge-cards-7d1d`

## Pre-test database baseline

Not captured. Docker, Podman, and `.env.local` are absent, so the local Supabase stack cannot start. No knowledge rows were mutated.

## Targeted unit tests

```text
npm test -- packages/shared/src/contracts/knowledge-cards.test.ts \
  packages/shared/src/domain/knowledge-cards.test.ts \
  worker/src/infrastructure/llm/extract-text.test.ts \
  worker/src/jobs/index-document.test.ts \
  worker/src/jobs/bot-reply.test.ts \
  worker/src/jobs/assistant-ask.test.ts \
  apps/web/src/presentation/knowledge/knowledge-consult.test.tsx \
  apps/web/src/presentation/knowledge/knowledge-admin.test.tsx \
  apps/web/src/features/knowledge/cards-migration.test.ts
```

PASS. 9 files, 38 tests.

Covered:

- Card Zod contracts reject `index_status` values as publication states.
- Admin and owning area lead publication rules; operators, support, and other-area leads blocked.
- `pdftotext -layout` extraction; paste does not replace a stored PDF; broken PDF fails closed.
- Citizen `bot_reply` answers from published cards and ignores chunk-only hits.
- Operator assistant may draft from an operational card.
- Catalog consult UI shows original and extracted text with no card; publish stays hidden when the actor cannot publish.
- Static SQL checks for source columns, card tables, citizen search grants, and panel card search.

## Broader unit suite

```text
npm test
```

PASS. Vitest 3.2.4: **105 files, 758 tests**, exit code 0.

## Typecheck

```text
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 \
NEXT_PUBLIC_SUPABASE_ANON_KEY=typecheck-anon-key \
npm run typecheck
```

- `@epuyen/shared`: PASS
- `@epuyen/web`: PASS
- `@epuyen/worker`: PASS
- `tsc -p supabase --noEmit`: FAIL in `supabase/seed/seed.ts` (`webhook_secret_ciphertext` union). Pre-existing; this change did not edit the seed.

## Runtime extractor check

Poppler `pdftotext` 24.02.0 is installed. The worker extractor was run on the D4 files:

| File | Result |
|---|---|
| `1406 - 2026.pdf` | ready, 6 pages, `ARTICULO` present, paste ignored |
| `1417 - 2026 .pdf` | ready, 54 pages, paste ignored |
| `R 17 - 2026 .pdf` | ready, 2 pages, paste ignored |
| `1388 - 2026.pdf` | `PDF_TEXT_UNAVAILABLE`, original kept |

## Database after tests

No live database. `supabase/tests/014_institutional_knowledge_cards.test.sql` was added and not executed (`NO_DOCKER`).

## Restore

Nothing to restore.
