# Step 3 Report - Reconcile Inspectoría migrations

- Date: 2026-10-13
- Change: inspectoria-production-panel
- Local stack: Supabase CLI 2.119.0 on Podman (`podman-machine-default`, WSL)

## 3.1 Failing test first

`supabase/tests/pet_registry_pgtap.sql` → `supabase/tests/010_inspectoria_core.test.sql` (plan fixed: theirs
declared 8 but ran 7). Added: `organizations.timezone` (+ default), `organizations.updated_at`, rename stamps
`updated_at` without trigger error, `set_updated_at()` keeps `search_path=""`, `animals` has no
`distinctive_traits` / `traits_status`. Traits assertions: none existed in theirs' file; the second
registration now also asserts `rabies_status = unknown` and null GPS.

Output against the unmodified merged migrations (`npm run db:reset` + `npm run test:db`):

```text
010_inspectoria_core.test.sql:30: ERROR:  column "updated_at" of relation "organizations" does not exist
# Failed test 1: "organizations has timezone"
# Failed test 2: "organizations.timezone defaults to America/Argentina/Buenos_Aires"
#     Column public.organizations.timezone does not exist
# Failed test 3: "organizations has updated_at"
# Failed test 4: "set_updated_at() keeps the hardened search_path = ''"
#     (test result was NULL)
Failed 14/14 subtests
Parse errors: Bad plan.  You planned 14 tests but ran 4.
Files=8, Tests=140 ... Result: FAIL
```

(`set_updated_at()` had `proconfig = NULL` because the core migration replaced the hardened foundation function.)

## 3.2 Migration edits (`20261012010000_pet_registry_core.sql`, D2/D17)

```diff
-create or replace function public.set_updated_at() ... (no search_path)
-create table if not exists public.organizations ( ... timezone ..., updated_at ... );
+alter table public.organizations
+  add column timezone text not null default 'America/Argentina/Buenos_Aires',
+  add column updated_at timestamptz not null default now();
 create trigger organizations_set_updated_at ... execute function public.set_updated_at();
-create table if not exists public.<table>   (12 tables)
+create table public.<table>
-  distinctive_traits jsonb,
-  traits_status text not null default 'pending' check (...),
-alter table public.organizations enable row level security;   (duplicate of foundation)
 complete_animal_registration: insert no longer lists traits_status / 'pending'
```

Later migrations (`20261012020000…20261012120000`) were checked with `rg -n traits supabase/migrations`:
no reference to the removed columns, so they are unchanged.

## 3.3 Seed (`supabase/seed.sql`)

```diff
-  array['5492944216586'],
+  '{}',
-on conflict (org_id) do update set send_mode = excluded.send_mode, allowlist_phones = excluded.allowlist_phones;
+on conflict (org_id) do nothing;
```

Organization insert uses foundation columns (`id, name, slug`) + `timezone`; `send_mode = 'dry_run'`, empty
allowlist (the bot's own number is no longer allowlisted). `supabase/config.toml` `[db.seed] enabled = true`
so `db reset` loads `seed.sql` (design D1/D12: SQL seed = local fixtures, TS seed = admin user); the comment
explains the split.

## 3.4 Reset from zero + SQL tests

```text
> npm run db:reset
Applying migration 20260930000100_foundation.sql ... 20261012120000_rabies_status_unknown.sql
Seeding data from supabase/seed.sql...
Finished supabase db reset on branch feature/inspectoria-production-panel.

> npm run test:db
000_smoke ok | 001_org_isolation ok | 002_profiles_guard ok | 003_error_logs ok | 004_avatars_storage ok
005_hardening ok | 006_report_rate_limit ok | 010_inspectoria_core ok
All tests successful.
Files=8, Tests=150   Result: PASS
```
