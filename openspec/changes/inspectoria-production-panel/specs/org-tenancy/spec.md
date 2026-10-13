## MODIFIED Requirements

### Requirement: Organizations and profiles
The system SHALL store organizations (id, name, unique slug, timezone defaulting to `America/Argentina/Buenos_Aires`, created and updated timestamps maintained by trigger) and operator profiles, where each profile belongs to exactly one organization and has a role (`admin`, `area_lead`, `operator`, `support`) and an active flag. The `organizations` table SHALL be created by exactly one migration (the foundation); later migrations SHALL only alter it.

#### Scenario: Profile linked to auth user
- **WHEN** an admin profile is seeded
- **THEN** the profile id equals the Supabase Auth user id, `org_id` references the seeded organization, `role` is `admin`, and `is_active` is true

#### Scenario: Organization update stamps updated_at
- **WHEN** the service role renames an organization
- **THEN** `updated_at` changes and no trigger error is raised

### Requirement: Cross-organization isolation
Row Level Security SHALL be enabled on every business table, every table SHALL have explicit policies for each client operation it allows (tables without client access keep RLS on with no policies and no grants), no operator SHALL read or modify rows of another organization, and rows that carry an `area_id` SHALL be readable only by callers for whom `is_area_member(area_id)` is true.

#### Scenario: Read isolation
- **WHEN** an operator of organization A selects from `profiles`
- **THEN** only profiles of organization A are returned

#### Scenario: Write isolation
- **WHEN** an operator of organization A attempts to update a profile of organization B
- **THEN** zero rows are affected

#### Scenario: Inactive operator sees nothing
- **WHEN** an inactive operator selects from any business table
- **THEN** zero rows are returned

#### Scenario: Area isolation inside one organization
- **WHEN** an operator who belongs only to area X selects from `messages`, `registration_sessions`, `animals`, `animal_photos`, or `jobs`
- **THEN** only rows with `area_id = X` are returned

#### Scenario: Secrets never readable
- **WHEN** any authenticated user (admins included) selects from `whatsapp_line_secrets`
- **THEN** the request fails with a permission error

### Requirement: Least-privilege table grants
The `authenticated` role SHALL hold no `INSERT`, `DELETE`, `TRUNCATE`, `TRIGGER`, `REFERENCES`, or `MAINTAIN` privilege on `organizations`, `profiles`, `error_logs`, or any Inspectoría table, except `INSERT`/`UPDATE`/`DELETE` on `areas` and `area_members` governed by admin-only RLS. Writes on bot configuration, jobs, and sessions SHALL go through SQL functions only. Column-level `SELECT` grants SHALL exclude `messages.raw`, `jobs.payload`, and every column of `whatsapp_line_secrets`.

#### Scenario: Truncate attempt
- **WHEN** an authenticated operator runs `truncate public.error_logs`
- **THEN** it fails with a permission error

#### Scenario: Direct settings update
- **WHEN** an admin updates `org_settings.send_mode` directly through the REST API
- **THEN** the request fails with a permission error (only `set_bot_send_mode` can change it)

#### Scenario: Job payload hidden
- **WHEN** an admin selects `jobs.payload`
- **THEN** the request fails with a permission error
