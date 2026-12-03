# Step 8 — Unit tests and database verification

Date: 2026-10-22. Branch: `feature/inspectoria-pet-enforcement`.

## 8.1 Pre-test baseline

Local Supabase was started from backup, then `npm run db:reset` applied:

- `20261022010000_animal_enforcement.sql`
- `20261022010100_inspectoria_files_storage.sql`

After reset, enforcement event tables are empty except what pgTAP inserts inside a transaction and rolls back.

## 8.2 Targeted tests

- Vitest web (enforcement, registrations, contracts, storage): **116 passed** (20 files).
- Vitest shared `sniff-document`: **8 passed**.

## 8.3 Full unit / typecheck / lint

```
npx vitest run --passWithNoTests
  Test Files  125 passed (125)
  Tests       1132 passed (1132)

npm run typecheck  → exit 0 (after `npm run db:types`)
npm run lint       → exit 0
```

`database.types.ts` regenerated with `npm run db:types` (no hand merge).

## 8.4 pgTAP

```
npm run test:db
  Files=15, Tests=424
  Result: PASS
```

Includes `016_animal_enforcement.test.sql` (42) and `017_inspectoria_files_storage.test.sql` (8).

Fixes during this run:

- Cross-org record expects `ANIMAL_NOT_FOUND` (animal filtered by caller org; does not leak existence).
- Direct `DELETE` on `storage.objects` is blocked by Storage `protect_delete` (`42501`), not a silent 0-row RLS miss.

## 8.5 Post-test DB

pgTAP files `begin`/`rollback`. Reset seed (`supabase/seed.sql`) restored org + Inspectoría area + line. No leftover enforcement rows from tests.

## 8.6 Complete

Unit + typecheck + lint + pgTAP green on this branch.
