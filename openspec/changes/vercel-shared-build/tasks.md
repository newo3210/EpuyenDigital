# Tasks: vercel-shared-build

## 0. Branch

- [x] 0.1 Work on `cursor/vercel-shared-build-23ac` from current `main`

## 1. Build manifests

- [x] 1.1 Declare compile dependencies on `@epuyen/shared` and `@epuyen/web`
- [x] 1.2 Update the Vercel install so the workspace root is installed
- [x] 1.3 Refresh `package-lock.json`
- [x] 1.4 Keep `node:crypto` out of the Next client and instrumentation bundles
- [x] 1.5 Resolve the credentials subpath in Vitest and replace the catalog anchors that fail `next build`

## 2. Review and update existing unit tests (MANDATORY)

- [x] 2.1 No product behavior changes. Confirm existing Vitest suites still pass

## 3. Run unit tests and verify database state (MANDATORY)

- [x] 3.1 Run `npm test` and record the result in `openspec/changes/vercel-shared-build/reports/2026-12-25-step-3-unit-test-and-db-verification.md`
- [x] 3.2 This change does not touch the database. Record that no database state was read or written

## 4. Manual endpoint testing with curl (MANDATORY)

- [x] 4.1 This change has no new HTTP endpoint. Verify the shared and web builds after a workspace install and a root install, and record the commands in `openspec/changes/vercel-shared-build/reports/2026-12-25-step-4-curl.md`
- [ ] 4.2 Record the Vercel preview result for this branch when the build check finishes

## 5. E2E testing with Playwright (MANDATORY if applicable)

- [x] 5.1 Not applicable: no UI change. Record that in `openspec/changes/vercel-shared-build/reports/2026-12-25-step-5-e2e.md`

## 6. Update technical documentation (MANDATORY)

- [x] 6.1 Update root `ARCHITECTURE_SDD.md` and `STUDENT_DECISION_LOG.md` for the panel build fix
