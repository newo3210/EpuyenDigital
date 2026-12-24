# Unit tests and database verification

Date: 2026-12-24

## Commands

- `npm test`
- Local Postgres 17 dry-run of the `main` chain and of an Inspectoría-shaped chain
- Production SQL counts before and after the catch-up

## Unit tests

`npm test`: 106 files, 765 tests, all passed. Duration 27.86s.

## Local dry-run

Without the bridge, an Inspectoría-shaped database failed at `20261106120000_areas_operators_admin.sql`:

```text
ERROR:  column "is_default" does not exist
```

With `20261105120000_prod_inspectoria_schema_bridge.sql`:

- Fresh `main` chain, including the bridge: all migrations applied.
- Inspectoría chain plus one seeded message, citizen, animal, job, and profile: all migrations applied.
- After the seeded run: Inspectoría id unchanged, Mesa de Entrada was the default area, row counts unchanged, line status `disconnected`, message linked to a conversation, `index_document` insert accepted.

## Production counts

Before:

| messages | citizens | animals | jobs | profiles | areas | line status |
|---|---|---|---|---|---|---|
| 131 | 3 | 3 | 137 | 1 | 1 | active |

After:

| messages | citizens | animals | jobs | profiles | areas | conversations | unlinked messages | line status |
|---|---|---|---|---|---|---|---|---|
| 131 | 3 | 3 | 137 | 1 | 2 | 3 | 0 | disconnected |

Inspectoría id stayed `984ca8ce-55e7-4ff4-b6ad-795683fee099`. The line `default_area_id` points at Mesa de Entrada. `profiles.username`, `areas.slug`, `citizen_areas`, and `webhook_secret_hash` remain. `knowledge_documents.extracted_pages` exists. `jobs_job_type_check` is gone.

`schema_migrations` now lists the 25 `main` versions, including `20261105120000 prod_inspectoria_schema_bridge`. The seven remote-only Inspectoría versions were removed from history. Their tables remain.

Worker heartbeat `last_seen_at` was already `2026-12-03 15:57:13+00` after the catch-up. That timestamp predates this change.
