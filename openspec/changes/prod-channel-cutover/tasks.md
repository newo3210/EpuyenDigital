# Tasks: prod-channel-cutover

## 0. Setup and plan gate (MANDATORY - FIRST STEP)

- [ ] 0.1 Wait for human OK on this proposal, specs, design, and tasks before any implementation
- [ ] 0.2 Create branch `cursor/prod-channel-cutover-1876` from current `main`
- [ ] 0.3 Reconfirm production baseline: webhook `503 SECRET_NOT_CONFIGURED`, hash-only secret row, live registration signatures, line `disconnected`

## 1. Webhook hash compatibility (TDD)

- [ ] 1.1 Add failing tests: hash-only secret accepts the matching value; wrong secret is 401; missing hash/ciphertext/plaintext is 503; ciphertext still wins when decryptable; unexpired previous hash is accepted
- [ ] 1.2 Load hash columns in the inbound store and verify SHA-256 without requiring `CREDENTIALS_ENCRYPTION_KEY`
- [ ] 1.3 Keep ciphertext and legacy plaintext verification for rows that already use the `main` secret form

## 2. Registration overload

- [ ] 2.1 Add a forward migration that creates the `main` `complete_animal_registration` signature when `animals.area_id` exists, fills area from the session or the line, and leaves the `p_area_id` function in place
- [ ] 2.2 On a fresh `main` database without `animals.area_id`, keep the existing `main` function behavior
- [ ] 2.3 Add a SQL or unit assertion that both signatures remain callable after the migration

## 3. Review and update existing unit tests (MANDATORY)

- [ ] 3.1 Update webhook, inbound-store, and registration tests for hash verification and the new overload

## 4. Run unit tests and verify database state (MANDATORY)

- [ ] 4.1 Capture production read-only baseline: message, citizen, animal, job, and profile counts; line connection state
- [ ] 4.2 Run targeted unit tests for webhook verification and registration
- [ ] 4.3 Run the required broader unit test suite
- [ ] 4.4 Verify production counts are unchanged unless an approved migration ran
- [ ] 4.5 Create report `openspec/changes/prod-channel-cutover/reports/2026-12-25-step-4-unit-test-and-db-verification.md`

## 5. Manual endpoint testing with curl (MANDATORY - AGENT MUST EXECUTE)

- [ ] 5.1 `GET /login` on production returns 200
- [ ] 5.2 `POST /api/webhooks/evolution` with no secret stays rejected and creates no message
- [ ] 5.3 After deploy, a hash-only line no longer returns `SECRET_NOT_CONFIGURED` for a missing secret; it returns `401 UNAUTHORIZED`
- [ ] 5.4 Confirm both registration signatures exist on production after the approved migration
- [ ] 5.5 Write `openspec/changes/prod-channel-cutover/reports/2026-12-25-step-5-curl.md`

## 6. E2E testing (MANDATORY if applicable - AGENT MUST EXECUTE)

- [ ] 6.1 Open production `/login` and confirm the Mesa de Entrada form
- [ ] 6.2 Open `/settings/knowledge` anonymously and confirm the login redirect
- [ ] 6.3 Do not publish a card
- [ ] 6.4 Write `openspec/changes/prod-channel-cutover/reports/2026-12-25-step-6-e2e.md`

## 7. Human operations gate

- [ ] 7.1 Record whether `CREDENTIALS_ENCRYPTION_KEY` is present on Vercel Production, without printing the value
- [ ] 7.2 Record whether the VPS worker and Evolution host are reachable
- [ ] 7.3 Leave QR reconnect, Evolution webhook URL update, and `SEND_MODE=production` blocked until a human completes them

## 8. Docs (root + product)

- [ ] 8.1 Update `ARCHITECTURE_SDD.md` (EN)
- [ ] 8.2 Update `STUDENT_DECISION_LOG.md` (ES)
- [ ] 8.3 Update `docs/data-model.md` for hash verification and the registration overload

## 9. Out of scope guards

- [ ] 9.1 Do not publish knowledge cards or start mass drafting
- [ ] 9.2 Do not drop `webhook_secret_hash` or Inspectoría area triggers
- [ ] 9.3 Do not print webhook secrets, API keys, or encryption keys
