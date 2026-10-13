# Step 5: Panel functions, registration wiring, types, seeds (2026-10-13)

## 5.1 Failing `014_bot_ops_functions.test.sql`

```
014_bot_ops_functions.test.sql:90: ERROR:  function public.area_bot_health(unknown) does not exist
Files=13, Tests=286  Result: FAIL
```

Fixtures:
- Org A has areas Inspectoría and Obras; org B is a second organization.
- Personas: admin A, Inspectoría member, Obras member, Inspectoría `area_lead`, admin B.
- Jobs in the states failed, done, pending and processing.
- Five sessions: one at `photos` for 45 minutes, one fresh, one done, one with an expired lease, and one in Obras.
- Messages on 3 Inspectoría threads plus 1 Obras thread.

## 5.2 `20261013000500_bot_ops_functions.sql`

Panel RPCs are `security definer` with `search_path = ''`. Each one checks the org, role and area, takes `FOR UPDATE`, verifies the expected state, and inserts into `bot_config_events` in the same transaction.

| Function | Returns | Errors |
|---|---|---|
| `set_bot_send_mode(text, timestamptz)` | new `updated_at` | `FORBIDDEN`, `INVALID_SEND_MODE`, `STALE_SETTINGS` (a missing row means `dry_run`; it is inserted when the expected value is null) |
| `rotate_line_webhook_secret(uuid)` | plaintext (32 bytes base64url, 43 characters), returned once | `FORBIDDEN`, `LINE_NOT_FOUND` |
| `retry_failed_job(uuid)` | void | `FORBIDDEN`, `JOB_NOT_FOUND` (also for other orgs), `JOB_NOT_FAILED` |
| `reset_registration_session(uuid, text)` | void | `FORBIDDEN`, `SESSION_NOT_FOUND`, `STALE_STEP` |

Read models run as invoker, so RLS filters what each caller sees:
- `area_bot_health(uuid)` returns `jsonb { jobs: {pending, processing, failed}, sessions_by_step: {step: n}, stuck_sessions: [{id, phone_normalized, step, updated_at, lease_expired}] }`.
  - Open sessions are those with `step <> 'done'` and `expires_at > now()`.
  - A session is stuck when it has not been updated for over 30 minutes, or its lease has expired. The list is ordered oldest first, up to 50.
- `list_area_threads(uuid, int, int)` returns one row per `(line, phone)`, newest first, with `last_message_*`, `last_delivery_status`, `push_name`, `citizen_name` and `open_step`. The limit is clamped to 1–100.

Service-role helpers (no client grants):
- `stamp_webhook`: throttled to one stamp per minute, separately for accepted and rejected requests. Returns whether it stamped.
- `record_worker_heartbeat`: upsert. `started_at` resets after a 2-minute gap.
- `record_line_connection_state`
- `consume_previous_secret`
- `fail_job_final`: truncates the error to 500 characters.

Green: `014_bot_ops_functions.test.sql .. ok` (72 assertions).

## 5.3 010 extended (failing)

```
010_inspectoria_core.test.sql:106: ERROR:  function public.complete_animal_registration(unknown, ... numeric, numeric, unknown) does not exist
Parse errors: Bad plan.  You planned 30 tests but ran 9.
```

New assertions:
- The area is set on animals and photos (direct path and finalize path).
- `citizen_areas` gets exactly one link after two completions.
- `citizens.privacy_notice_version` is copied from `org_settings` (`v2`).
- The session upsert links the citizen on first contact.
- `finalize` is idempotent.
- An area from another org is rejected (FK 23503).
- The old signature is dropped.
- `animals.area_id` and `animal_photos.area_id` are `not null`.
- Municipal ids are distinct, a unique `(org_id, municipal_id)` index exists, and the counter is taken with `FOR UPDATE`.

**Limitation:** pgTAP runs in one session, so true concurrent completion cannot be exercised here. Uniqueness under concurrency rests on two things, both asserted: the counter row lock and the unique index.

## 5.4 `20261013000600_registration_area_wiring.sql`

- `complete_animal_registration` is dropped and recreated with a required `p_area_id` as the 3rd argument, and `search_path = ''`.
  - It inserts `animals.area_id`, then `citizen_areas` (`on conflict do nothing`).
  - It stamps `citizens.privacy_notice_version` from `org_settings`, defaulting to `v1`.
  - Execute is granted only to `service_role`.
- `upsert_registration_session` keeps its signature and now uses `search_path = ''`. The area comes from the line trigger. When `payload.citizenId` is present, the citizen is linked to the area (`on conflict do nothing`).
- `finalize_registration_completion` keeps its signature and passes the session area. Photos inherit the area from the animal through the trigger.
- `animals.area_id` and `animal_photos.area_id` are set to `not null`. This finishes deviation 1 from step 4.

A fixture was fixed as well: the direct insert in "species check rejects horse" now includes `area_id`, so it still exercises the species check rather than the not-null constraint.

Full suite: `Files=13, Tests=374, Result: PASS`.

## 5.5 Types

`npm run db:types` regenerated `packages/shared/src/contracts/database.types.ts` (+567 / −9). `npm run typecheck` passed for web, shared and worker without code changes, because the runtime stores use untyped `.from()` / `.rpc()` calls. Group 6/7 updates them.

## 5.6 Seeds

- `seed.sql` already carried the area, the line `area_id` and the dev secret hash from step 4.
- `supabase/seed/seed.ts`:
  - Reads `SEED_ADMIN_USERNAME` (validated with `usernameSchema`) and `SEED_ADMIN_PASSWORD`.
  - Upserts the org and the Inspectoría area.
  - Creates the auth user with `usernameToAuthEmail(username, 'epuyen')` and `email_confirm: true`.
  - Inserts the profile with the username and upserts the membership (`is_lead = true`).
- `.env.example` and the README now use `SEED_ADMIN_USERNAME` instead of `SEED_ADMIN_EMAIL`.

The run used `$env:SEED_ADMIN_USERNAME='admin'` in the shell. `.env.local` was not edited; the password came from it and was never printed. `NEXT_PUBLIC_SUPABASE_URL` was checked to point to `127.0.0.1` before running.

Counts: `orgs | areas | lines | hashed_secrets | mode | admins | members | auth_users | synthetic_emails`

```
after db:reset  1 | 1 | 1 | 1 | dry_run | 0 | 0 | 0 | 0
seed run 1      1 | 1 | 1 | 1 | dry_run | 1 | 1 | 1 | 1   exit=0  "admin "admin" created; profile created; membership ensured."
seed run 2      1 | 1 | 1 | 1 | dry_run | 1 | 1 | 1 | 1   exit=0  "admin "admin" already existed; profile updated; membership ensured."
```

GoTrue accepted `admin@users.epuyen.invalid` through `admin.createUser`, so the 8.1 fallback is not needed for user creation. Sign-in is proven in 8.1.

## Totals before commit 5.7

```
npm run test:db    Files=13, Tests=374, Result: PASS   (with the seed data present)
npm run typecheck  green
npm run lint       green
npx vitest run     Test Files 56 passed, Tests 568 passed
```

## Deviations

1. **New column `messages.push_name`** (nullable, at most 100 characters). It was added by editing `000200` in place, which is still unapplied outside local, and granted in `000300`.
   - Why: the conversations spec requires showing the WhatsApp push name, but `messages.raw` is not readable by clients, and its shape changes in 6.4.
   - Follow-up: ingest (6.4) must fill it from the Evolution `pushName`.
2. **Return types not specified by the design:**
   - `set_bot_send_mode` returns the new `updated_at`, so the UI can chain edits.
   - `area_bot_health` returns `jsonb`.
   - `list_area_threads` returns the columns listed above.
   - `complete_animal_registration` takes `p_area_id` as its 3rd argument, because trailing parameters have defaults.
3. **The citizen-area link also happens in `upsert_registration_session`** whenever `payload.citizenId` is set. This implements "Linked on first contact", and the worker (group 7) must store `citizenId` in the session payload once the citizen is created. The completion path links again, which is idempotent.
4. **`.env.local` still holds `SEED_ADMIN_EMAIL` and lacks `SEED_ADMIN_USERNAME`.** The human must add `SEED_ADMIN_USERNAME=<user>`; the old key is now unused.
