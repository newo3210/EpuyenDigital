<!--
Status: APPROVED 2026-10-22 (amendments: freeze after death; persisted list counters; rabies card).
Base branch: feature/inspectoria-production-panel (registrations panel must exist).
Reports: openspec/changes/inspectoria-pet-enforcement/reports/
Every implementation task: TDD first; mark [x] only with evidence.
-->

## 0. Setup: Feature Branch (MANDATORY - FIRST STEP)

- [x] 0.1 Create and switch to `feature/inspectoria-pet-enforcement` from `feature/inspectoria-production-panel` (worktree if the production-panel apply is still dirty). Confirm registrations animal detail exists.
  - Evidence: `git branch --show-current` → `feature/inspectoria-pet-enforcement`; path `apps/web/src/app/(panel)/areas/[areaSlug]/registrations/[animalId]/page.tsx`
- [ ] 0.2 Commit approved OpenSpec artifacts only: `docs(openspec): plan inspectoria-pet-enforcement`
  - Evidence: commit SHA (waits for an explicit commit request)

## 1. Planning IDs

- [x] 1.1 Add INSP-PET-09…16 to `.planning/REQUIREMENTS.md`, Phase 2.2 INSERTED on `.planning/ROADMAP.md`, and a line on `.planning/STATE.md` (this change in progress). Do not rewrite production-panel status.
  - Evidence: those three files on this branch (2026-10-22)

## 2. Database: failing pgTAP then migration (TDD)

- [x] 2.1 Write `supabase/tests/016_animal_enforcement.test.sql`: tables, persisted counters, `deceased` status, RLS isolation (two orgs, two areas), `record_animal_attention_call` / `void_animal_attention_call` / `record_animal_infraction` / `record_animal_rabies` / `mark_animal_deceased` success and error codes including `ANIMAL_DECEASED`, trigger blocking client update/delete on event tables. Tests MUST fail before the migration.
  - Evidence: `016_animal_enforcement.test.sql` plan 42
- [x] 2.2 Migration: `animal_attention_calls`, `animal_infractions`, `animal_rabies_records`, `animals` death + counter + `last_rabies_on` columns, functions (design D2–D4b, D7–D8), grants, RLS, append-only trigger. Idempotent comments only; never edit applied 2026-10-13 migrations.
  - Evidence: `supabase/migrations/20261022010000_animal_enforcement.sql`; 016 pass
- [x] 2.3 Write `supabase/tests/017_inspectoria_files_storage.test.sql` (fail first) then migration for bucket `inspectoria-files` (private, 10 MB, JPEG/PNG/WebP/PDF, select+insert `{org}/{area}`, no update/delete).
  - Evidence: 017 pass (`reports/2026-10-22-step-8-unit-test-and-db-verification.md`)
- [x] 2.4 `npm run db:types` regenerates `packages/shared/src/contracts/database.types.ts` (no hand merge).
  - Evidence: regenerated 2026-10-22

## 3. Contracts and sniff (TDD)

- [x] 3.1 Failing tests then implementation: `apps/web/src/contracts/enforcement.ts` (attention, void, infraction, rabies, deceased schemas) and extend `registrationSearchSchema.tab` with `map`.
- [x] 3.2 Failing tests then PDF magic-byte + size cap in `packages/shared/src/media` (reuse image sniff; do not weaken it). Reject non-image/non-PDF.

## 4. Application services and repositories (TDD)

- [x] 4.1 Failing tests then `features/enforcement` use cases: record/void call, upload+record infraction and rabies (sniff → storage → RPC; compensate object on RPC failure), mark deceased. Inject repository ports; no Supabase in the feature module.
- [x] 4.2 Repositories `enforcement.ts` + `storage/inspectoria-files.ts`; extend `registrations` repository with persisted counters, last rabies date, infraction/rabies lists, map points (animal coords else owner), deceased fields.
- [x] 4.3 Thin `features/enforcement/actions.ts`: Zod at the boundary, `getCurrentOperator`, one use case, map error codes to es-AR, `revalidatePath` on the animal detail and registrations map tab.

## 5. Presentation: animal detail actions (TDD)

- [x] 5.1 Component tests then UI: action cluster beside the field list — attention (confirm), infraction file, rabies file + vaccination date, death dialog (date + confirm naming municipal ID), disabled Transferir + Próximamente. Persisted counts and last rabies date. Actions disabled when deceased. i18n only.
- [x] 5.2 Infraction and rabies grids (image thumbnails / PDF tiles) + owner-related placeholder (no navigation). Signed URLs 300 s.
- [x] 5.3 Wire `[animalId]/page.tsx` (server component) to load counts, last rabies date, calls (for admin void), infractions, rabies cards, and pass actions. Keep owner card as-is.
- [x] 5.4 Registrations table columns: llamadas, infracciones, última antirrábica.

## 6. Presentation: maps (TDD)

- [x] 6.1 Detail `MapPreview`: Leaflet dynamic import, marker at resolved point, OSM attribution, existing OSM link kept. No map when no point. Component test with a stubbed map (do not hit the network).
- [x] 6.2 Registrations toolbar tab Mapa; page renders census map of area points; caption N on map / M without location; deceased distinguished by text and color; marker links to animal detail.

## 7. Review and Update Existing Unit Tests (MANDATORY)

- [x] 7.1 Update `animal-detail.test.tsx`, `registration-toolbar.test.tsx` (if present), `view-model.test.ts`, `contracts` registration search tests, any status enum tests (`active`/`inactive` only).
- [x] 7.2 Confirm no test still asserts OSM-link-only location without allowing the embedded map.

## 8. Run Unit Tests and Verify Database State (MANDATORY)

- [x] 8.1 Capture pre-test DB baseline (counts of animals, new tables empty or fixture-only).
- [x] 8.2 Run targeted tests (`enforcement`, `registrations`, shared media, pgTAP 016/017).
- [x] 8.3 Run `npm run test` (web, shared, worker) and `npm run typecheck` / `npm run lint`.
- [x] 8.4 Verify post-test DB state; restore if mutated.
- [x] 8.5 Create `reports/YYYY-MM-DD-step-8-unit-test-and-db-verification.md`
- [x] 8.6 Mark complete only after pass + report
  - Evidence: `reports/2026-10-22-step-8-unit-test-and-db-verification.md` — 1132 Vitest, 424 pgTAP, typecheck/lint green

## 9. Manual Endpoint Testing with curl (MANDATORY - AGENT MUST EXECUTE)

Agent executes; never delegate to the user. Restore DB after writes.

- [ ] 9.1 Start the web app and authenticate as Inspectoría operator (cookie from login POST).
- [ ] 9.2 GET animal detail HTML: actions, counts 0, no infraction grid / sin ubicación handling.
- [ ] 9.3 POST attention action (valid) → 1; POST as other-area user → FORBIDDEN mapped.
- [ ] 9.4 POST infraction multipart (JPEG fixture) → 1; POST invalid bytes → no row; GET signed preview path is not a public URL. POST rabies with date → `last_rabies_on` set.
- [ ] 9.5 POST deceased with future date → INVALID_DATE; with today → Fallecido; retry → ALREADY_DECEASED; POST attention/infraction/rabies after death → ANIMAL_DECEASED.
- [ ] 9.6 GET registrations `?tab=map` contains map region and caption.
- [ ] 9.7 Report `reports/YYYY-MM-DD-step-9-curl.md` including cleanup.

## 10. E2E Testing with browser MCP (MANDATORY - AGENT MUST EXECUTE)

- [ ] 10.1 Login as Inspectoría operator; open an animal with GPS; confirm map marker; record attention; upload infraction image; upload rabies card + date; confirm grids and list columns; death dialog cancel leaves active; disabled Transferir; owner-related shows Próximamente.
- [ ] 10.2 Open Registros → Mapa; two fixtures appear; marker navigates to detail; animal without GPS counted as sin ubicación.
- [ ] 10.3 Login as admin; void one attention call; count drops. Login as operator; void rejected.
- [ ] 10.4 Restore fixtures; report `reports/YYYY-MM-DD-step-10-e2e.md` with screenshots under `reports/assets/`.

## 11. Update Technical Documentation (MANDATORY)

- [x] 11.1 `ARCHITECTURE_SDD.md` (English): enforcement RPCs, bucket, routes, map, error codes, layer mapping. Template: `ai-specs/skills/project-director/references/architecture-sdd-template.md`.
- [x] 11.2 `STUDENT_DECISION_LOG.md` (Spanish): data-flow (file upload, SQL transitions), why counters are persisted from event tables, glossary (llamada a atención vs infracción vs ficha antirrábica vs fallecido).
- [x] 11.3 `docs/data-model.md`: new tables, counters, status, bucket.
- [x] 11.4 `.planning/REQUIREMENTS.md` traceability INSP-PET-09…16 = this change (in progress until archive).
