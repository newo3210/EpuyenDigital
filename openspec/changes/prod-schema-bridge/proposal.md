## Why

Production `EpuyenDigital` stopped at the Inspectoría schema (`20261013000600`). `main` continued from a reconciled foundation chain that never recorded the seven Inspectoría migrations, and `20261106120000_areas_operators_admin.sql` assumes an `areas` table that already has `is_default`. A straight `supabase db push` cannot run: remote history contains versions with no local files, and the live `areas` row still requires `slug` and has no default-area columns.

Roadmap: **Phase 1 — Fundación** and the schema already merged on `main` through Phase 6. Requirements preserved: **FND-02, FND-06**. This change does not add product behavior. It makes the live database able to accept the migrations already on `main` without dropping pet-registry rows.

## What Changes

- Add forward migration `20261105120000_prod_inspectoria_schema_bridge.sql`, ordered after `20261104120000` and before `20261106120000`.
- On an Inspectoría-shaped database, add the columns and constraints that later `main` migrations assume, keep live rows, and leave Inspectoría-only objects (`slug`, `username`, `citizen_areas`, hashed webhook secrets, area-scoped pet functions) in place.
- On a fresh `main` reset, where `areas` does not exist yet, the bridge is a no-op for area shape. Later migrations still create the `main` tables.
- Drop the Inspectoría `jobs_job_type_check` so job types already written by later `main` functions can be inserted. `main` never created that check.
- Restore nullable `whatsapp_line_secrets.webhook_secret` because `20261107010000` comments on that column and the current webhook reader still falls back to it. Hashed secret columns stay.
- After the catch-up, record the `main` migration versions in `supabase_migrations.schema_migrations`. Remove the seven remote-only Inspectoría version rows so a future `db push` from `main` is not blocked. The objects those versions created stay.

## Capabilities

### New Capabilities

- `prod-schema-bridge`: production catch-up from the live Inspectoría schema to the migration chain on `main`, with row preservation and a history that `main` can apply.

### Modified Capabilities

- None. Existing product requirements stay as specified. This change only makes the already-specified schema reachable on the live database.

## Impact

- Database: `supabase/migrations/20261105120000_prod_inspectoria_schema_bridge.sql`, then the pending `main` migrations through `20261224160000_pdf_extraction_pages.sql`.
- Live rows: messages, citizens, animals, jobs, profiles, and the Inspectoría area and line stay. `20261107010000` rewrites `whatsapp_lines.status` from `active` to `disconnected`, which is the vocabulary that migration already defines. The live panel reads `connection_state`, not `status`.
- Out of scope: Vercel `@types/node` build failure, deploying the `main` app, webhook secret hash-to-ciphertext conversion, and changing `complete_animal_registration` back to the `main` signature. The live worker still calls the Inspectoría signature, and the catch-up leaves that function in place.
