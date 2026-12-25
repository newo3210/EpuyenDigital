# Design: prod-channel-cutover

## Context

Production evidence on 2026-12-25:

- Panel deploy `dpl_3BXKMqwCAvZhXdWMFfqbrjRGjybQ` serves `main` at `https://epuyendigital.vercel.app`. `/login` returns 200.
- `POST /api/webhooks/evolution` without a secret returns `503 SECRET_NOT_CONFIGURED`.
- `whatsapp_line_secrets` has a 64-character `webhook_secret_hash`. `webhook_secret`, `webhook_secret_ciphertext`, and `api_key_ciphertext` are empty. `previous_secret_hash` is empty.
- Vercel production env names include Supabase keys and `AUTH_ORG_SLUG`. `CREDENTIALS_ENCRYPTION_KEY` is absent.
- Line `inspectoria` is `disconnected`. `evolution_base_url` is null. `area_id` is Inspectoría. `default_area_id` is Mesa de Entrada.
- Live `complete_animal_registration` requires `p_area_id`. Live `finalize_registration_completion` passes `v_session.area_id`. Live `upsert_registration_session` matches the `main` signature. Trigger `registration_sessions_area_matches_line` fills a null session `area_id` from `whatsapp_lines.area_id`.
- Live `messages.area_id` and `messages.origin` are `NOT NULL`. Triggers `messages_area_matches_line` and `messages_default_origin` fill those columns when the `main` insert omits them.
- Existing messages stay on Inspectoría. Existing conversations are already on Mesa de Entrada.
- Last job activity is 2026-10-15. Worker liveness cannot be proven from this environment.

The Inspectoría webhook hashed secrets with lowercase hex SHA-256 of the UTF-8 secret, matching `encode(sha256(convert_to(secret, 'UTF8')), 'hex')`.

## Goals / Non-Goals

**Goals:**

- Make the deployed `main` webhook accept the live hash-only secret.
- Keep pet registration callable from both live finalize and the `main` worker fallback.
- Preserve live rows, Inspectoría columns, and Inspectoría triggers.
- Smoke production without publishing cards.

**Non-Goals:**

- Recovering the plaintext webhook secret from its hash.
- Replacing Evolution, scanning the WhatsApp QR, or operating the VPS from this plan alone.
- Publishing knowledge cards or archiving `institutional-knowledge-cards`.
- Changing `SEND_MODE` to `production`.
- Dropping hash columns or Inspectoría area triggers.

## Decisions

1. **Verify hash when ciphertext and plaintext are absent.** Extend the inbound secret reader to load `webhook_secret_hash`, `previous_secret_hash`, and `previous_secret_expires_at`. Prefer decryptable ciphertext, then legacy plaintext, then hash verification. Hash verification does not need `CREDENTIALS_ENCRYPTION_KEY`.
2. **Keep constant-time comparison.** Hash the presented secret, then compare hex digests with `timingSafeEqual`. Reject a stored hash that is not 64 lowercase hex characters as unconfigured.
3. **Do not rotate the live secret in this change.** Rotation would require Evolution to receive a new secret. Hash verification restores inbound with the secret Evolution already sends, once that secret is known to still match.
4. **Add a `main` registration overload.** Create `complete_animal_registration` without `p_area_id`. Resolve area from the latest registration session for that citizen and org, else from the org line whose `area_id` is set. Insert `animals.area_id` and `citizen_areas`. Keep the live `p_area_id` function unchanged so live finalize keeps working.
5. **Leave live triggers in place.** Message insert from `main` omits `area_id` and `origin`. The live triggers supply both. Fresh `main` databases do not have those triggers; the new migration must no-op the overload's area fill when `animals.area_id` does not exist.
6. **Production secrets stay operational.** After code deploy, a human sets `CREDENTIALS_ENCRYPTION_KEY` on Vercel Production, then an admin re-enters the Evolution base URL and API key on `/settings/lines` if the panel connection test is required. The worker continues to read `EVOLUTION_BASE_URL` and `EVOLUTION_API_KEY` from its own environment.
7. **Reconnect is a human gate.** Evolution webhook URL, QR scan of `+5492944216586`, and VPS worker deploy are recorded as blocked until a person with those systems completes them. The agent smokes what production HTTP and SQL can prove.
8. **Knowledge catalog stays a smoke check.** Anonymous `/settings/knowledge` must redirect to login. Card publication stays in `institutional-knowledge-cards`.

## Layer mapping

| Layer | Path |
|---|---|
| Presentation / HTTP | `apps/web/src/app/api/webhooks/evolution/route.ts` stays thin; it still authenticates before persist |
| Application / services | `apps/web/src/infrastructure/inbound-repository.ts` keeps the secret check; no new business rules in the route |
| Infrastructure / persistence | `apps/web/src/infrastructure/webhook-secret.ts`, `apps/web/src/infrastructure/supabase-inbound-store.ts`, new `supabase/migrations/` file |
| Contracts | inbound line context gains hash fields; no LLM schema |

## Risks

- If Evolution no longer sends the secret that matches the stored hash, inbound stays `401` until an admin saves a new secret. Saving ciphertext needs `CREDENTIALS_ENCRYPTION_KEY`.
- If the VPS worker is stopped or still on the October build, accepted webhooks enqueue jobs that nobody processes.
- `main` conversations use Mesa de Entrada. Live message triggers stamp Inspectoría. Inbox reads conversations by area, so the queue can still show the thread. This change does not rewrite historical message areas.
- Hash verification widens the accepted secret forms. Ciphertext remains preferred when present, so a later admin save does not keep accepting a retired hash unless the previous-hash window is still open.
- Production writes during smoke stay limited. A registration smoke that inserts an animal needs an explicit later OK and a cleanup plan.

## Migration plan

1. Land code and the forward migration on a branch. Do not apply production SQL before plan approval.
2. Apply the migration to production after approval. Confirm both `complete_animal_registration` signatures exist and row counts are unchanged.
3. Deploy the panel build that verifies hashes.
4. Re-probe the webhook: missing secret stays rejected; a matching secret is accepted only when a real Evolution delivery or a controlled test secret is available.
5. Stop at the QR, VPS, and encryption-key steps if those credentials or hosts are not available to the agent.
