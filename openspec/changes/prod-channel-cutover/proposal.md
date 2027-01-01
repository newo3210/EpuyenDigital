## Why

The `main` panel is live on `https://epuyendigital.vercel.app`, and production schema history matches `main`. The municipal WhatsApp line is still `disconnected`, the last accepted webhook was 2026-12-03, and a probe of `POST /api/webhooks/evolution` now returns `503 SECRET_NOT_CONFIGURED`. The deployed `main` reader looks for ciphertext or legacy plaintext. The live row still stores the Inspectoría SHA-256 hash, and `api_key_ciphertext` is empty. Production `CREDENTIALS_ENCRYPTION_KEY` is also absent from the Vercel project.

Roadmap: **Phase 2 — Canal WhatsApp**, plus the live Inspectoría registration path. Requirements: **WA-01, WA-02, WA-03, INSP-PET-04, OPS-05**.

## What Changes

- Teach the webhook to accept the live Inspectoría secret hash, including the previous-hash grace window, while keeping ciphertext and legacy plaintext verification.
- Keep hash columns. Do not reverse a hash. Do not print secrets.
- Add the `main` `complete_animal_registration` signature as an overload that writes the required live `animals.area_id`. Keep the existing `p_area_id` signature used by live `finalize_registration_completion`.
- Leave the live Inspectoría triggers in place: they fill `messages.area_id`, `messages.origin`, and `registration_sessions.area_id`.
- After the code is deployed, smoke the production panel, webhook rejection paths, catalog login redirect, and registration function signatures.
- Record the human-only steps that this agent cannot finish alone: set `CREDENTIALS_ENCRYPTION_KEY`, re-enter the Evolution URL and API key in `/settings/lines`, point Evolution at the production webhook, scan the WhatsApp QR, and confirm the VPS worker is running `main`.

Out of this change: publishing knowledge cards, mass card drafting, OCR, switching `SEND_MODE` to `production`, Phase 7 metrics, and archiving `institutional-knowledge-cards`.

## Capabilities

### New Capabilities

- `prod-channel-cutover`: production WhatsApp inbound and pet registration keep working after the `main` panel deploy, including hash-only line secrets and the live area-scoped registration function.

### Modified Capabilities

- `whatsapp-inbound`: a line whose only stored webhook secret is a SHA-256 hash SHALL authenticate the same way the Inspectoría webhook did.
- `animal-registry`: completing a registration on a database that requires `animals.area_id` SHALL succeed for both the live area signature and the `main` signature.

## Impact

- `apps/web/src/infrastructure/webhook-secret.ts`, `supabase-inbound-store.ts`, inbound repository verification
- `supabase/migrations/` new forward migration for the registration overload
- Production Vercel env name `CREDENTIALS_ENCRYPTION_KEY` (value never committed)
- Root `ARCHITECTURE_SDD.md` and `STUDENT_DECISION_LOG.md`
- Human operations on Evolution, the VPS worker, and the WhatsApp QR
