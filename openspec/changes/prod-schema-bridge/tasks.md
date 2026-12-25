# Tasks: prod-schema-bridge

## 0. Branch

- [x] 0.1 Work on `cursor/prod-schema-bridge-23ac` (cloud branch policy; OpenSpec default would be `feature/prod-schema-bridge`)

## 1. Bridge migration

- [x] 1.1 Write `supabase/migrations/20261105120000_prod_inspectoria_schema_bridge.sql` before any production apply
- [x] 1.2 Dry-run the Inspectoría-shaped database and the fresh `main` chain on local Postgres
- [x] 1.3 Apply the bridge and pending `main` migrations to production, then repair history

## 2. Review and update existing unit tests (MANDATORY)

- [x] 2.1 No application unit tests change. Confirm the bridge file is the only schema addition and existing Vitest suites still pass

## 3. Run unit tests and verify database state (MANDATORY)

- [x] 3.1 Run `npm test` and record the result in `openspec/changes/prod-schema-bridge/reports/2026-12-24-step-3-unit-test-and-db-verification.md`
- [x] 3.2 Record production row counts before apply and after apply in the same report

## 4. Manual endpoint testing with curl (MANDATORY)

- [x] 4.1 This change has no new HTTP endpoint. Verify schema with SQL checks equivalent to the catch-up, and record them in `openspec/changes/prod-schema-bridge/reports/2026-12-24-step-4-curl.md`
- [x] 4.2 If the production panel URL responds, record the HTTP status. Do not treat a Vercel build failure as a schema failure

## 5. E2E testing with Playwright (MANDATORY if applicable)

- [x] 5.1 Not applicable: no UI change, and the current production deploy is the October Inspectoría panel. Record that in `openspec/changes/prod-schema-bridge/reports/2026-12-24-step-5-e2e.md`

## 6. Update technical documentation (MANDATORY)

- [x] 6.1 Update root `ARCHITECTURE_SDD.md` and `STUDENT_DECISION_LOG.md` for the bridge and the production catch-up
