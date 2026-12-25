# prod-schema-bridge

## ADDED Requirements

### Requirement: Bridge upgrades an Inspectoría database without dropping live rows

The migration `20261105120000_prod_inspectoria_schema_bridge` SHALL run after `20261104120000` and before `20261106120000`. On a database whose `areas` table has `slug` and lacks `is_default`, it SHALL add `is_default`, `sla_warning_minutes`, and `sla_critical_minutes`, make `slug` optional, and leave existing area ids, names, and memberships unchanged.

#### Scenario: Live Inspectoría area survives the bridge

- **WHEN** the bridge runs on a database that has one area named Inspectoría with slug `inspectoria`
- **THEN** that area id is unchanged, `is_default` is false, and a Mesa de Entrada area exists for the same organization with `is_default` true

#### Scenario: Pet-registry counts stay the same

- **WHEN** the bridge and the pending `main` migrations finish
- **THEN** the counts of `messages`, `citizens`, `animals`, `jobs`, and `profiles` match the counts captured before the catch-up

### Requirement: Bridge is safe on a fresh main reset

#### Scenario: Areas table is absent

- **WHEN** the bridge runs on a database created only from the `main` migrations through `20261104120000`
- **THEN** it succeeds and does not create `areas`
- **AND** `20261106120000` still creates `areas` with `is_default`

### Requirement: Later main migrations can apply after the bridge

#### Scenario: Default-area index can be created

- **WHEN** `20261106120000` runs after the bridge on an Inspectoría-shaped database
- **THEN** `areas.is_default` exists and `areas_one_default_per_org` is created

#### Scenario: Legacy webhook secret column exists

- **WHEN** `20261107010000` runs after the bridge
- **THEN** `whatsapp_line_secrets.webhook_secret` exists
- **AND** `webhook_secret_hash` is still present

#### Scenario: Main job types are accepted

- **WHEN** the catch-up finishes
- **THEN** inserting a job with `job_type` `external_notify` or `index_document` is not rejected by `jobs_job_type_check`

### Requirement: Migration history matches main after catch-up

#### Scenario: Remote-only Inspectoría versions no longer block main

- **WHEN** the catch-up history repair finishes
- **THEN** `schema_migrations` contains every `main` migration version through `20261224160000`
- **AND** it does not contain `20261013000050`, `20261013000100`, `20261013000200`, `20261013000300`, `20261013000400`, `20261013000500`, or `20261013000600`
- **AND** `profiles.username`, `areas.slug`, and `citizen_areas` still exist
