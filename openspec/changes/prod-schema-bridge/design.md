# Design: prod-schema-bridge

## Context

Production migration history ends at `20261013000600 registration_area_wiring`. Those seven Inspectoría files are not on `main`. Live shape that blocks `main`:

- `areas`: `slug` NOT NULL, `color` nullable and lowercase-only, no `is_default`, no SLA columns. One row: Inspectoría.
- `profiles`: `username` NOT NULL; no `email` or `deactivated_at`.
- `whatsapp_lines.status` is `active`. `area_id` is set. No `default_area_id`.
- `whatsapp_line_secrets` has hash columns and no `webhook_secret`.
- `jobs_job_type_check` allows only the four pet-registry job types.
- `messages`, `animals`, `jobs`, and registration rows already carry `area_id`.

`20261106120000` uses `CREATE TABLE IF NOT EXISTS`, so it will not add the missing `areas` columns, then `CREATE UNIQUE INDEX ... WHERE is_default` fails.

## Goals / Non-Goals

- Upgrade the live schema so every pending `main` migration applies.
- Keep live ids and row counts.
- Keep Inspectoría-only columns and the live `complete_animal_registration(..., p_area_id, ...)` function, because the deployed worker still calls that signature.
- Do not restore the seven Inspectoría files onto `main`. Those migrations set `profiles.username` NOT NULL, and current `main` tests insert profiles without `username`.
- Do not deploy the `main` app in this change.

## Decisions

1. **One forward bridge, timestamp `20261105120000`.** It sorts after the organizations reconcile and before areas admin. Fresh `main` reset has no `areas` table at that point, so the area section returns without creating it.
2. **Additive upgrade.** Add columns, relax `slug` to nullable, widen the color check to accept upper and lower case, and keep `color` nullable so the live area form can still insert a null color.
3. **Create Mesa de Entrada when it is missing.** `20261107010000` points the Inspectoría line at the area named `Mesa de Entrada`. The bridge inserts that area as the single default and leaves Inspectoría not default. The existing Inspectoría id stays, so message and animal foreign keys stay valid.
4. **Restore `webhook_secret` as nullable.** Do not drop hash columns. The live webhook still verifies hashes. The current `main` reader still selects the plaintext column.
5. **Drop `jobs_job_type_check`.** Later `main` functions insert `external_notify`, `index_document`, `bot_reply`, and related types. `main` itself has no such check.
6. **History repair after apply.** Insert each applied `main` version with its filename stem. Then delete the seven remote-only Inspectoría versions. Their tables and functions remain. A later `db push` from `main` then sees the same versions as the files on `main`.
7. **Do not use MCP `apply_migration` for the catch-up.** That tool records its own version name and would desync `main` filenames. Apply the SQL files, then insert the matching history rows.

## Layer mapping

| Layer | Path |
|---|---|
| Infrastructure / persistence | `supabase/migrations/20261105120000_prod_inspectoria_schema_bridge.sql` |
| Contracts | none; no API or LLM boundary changes |
| Presentation / application | unchanged |

No new table, RLS policy, or state-transition function. Existing RLS stays until later `main` migrations replace the policies they name.

## Risks

- `20261107010000` changes the line status vocabulary. The live smoke check uses `connection_state`. Confirm status after apply.
- Later migrations add org-wide SELECT policies without dropping the Inspectoría policy names. Postgres combines SELECT policies with OR, so the live panel does not lose reads.
- `current_area_ids()` in `20261106120000` returns memberships only. The live admin is a member of Inspectoría, so area reads still resolve.
- The `main` app is not deployed. After schema catch-up, a future `main` deploy still needs the Vercel type fix, webhook secret migration from hash to ciphertext, and the worker signature for `complete_animal_registration`.
- Rollback is restore from backup. The bridge does not drop live tables. Do not reverse it by deleting history rows alone.

## Migration plan

1. Dry-run on local Postgres: `main` chain through `20261012`, then the seven Inspectoría files, sample live-shaped rows, bridge, then pending `main` migrations.
2. Confirm a fresh `main` chain, including the bridge, still applies.
3. Apply the same pending files to production, record history, repair the seven remote-only versions, and re-count rows.
