## ADDED Requirements

### Requirement: Areas belong to an organization
The system SHALL store municipal areas with organization, name, unique slug per organization, optional description and color, and an active flag. The bootstrap SHALL create the area `Inspectoría` (slug `inspectoria`) for the Epuyén organization.

#### Scenario: Bootstrapped Inspectoría area
- **WHEN** the production bootstrap or the local seed has run
- **THEN** exactly one active area with slug `inspectoria` exists in organization `epuyen`

#### Scenario: Slug unique per organization
- **WHEN** an admin creates a second area with slug `inspectoria` in the same organization
- **THEN** the insert is rejected and the original area is unchanged

### Requirement: Operator area membership
The system SHALL store which operators belong to which areas (`area_members`: area, user, lead flag). An operator MAY belong to several areas. Only active profiles of the same organization SHALL be members.

#### Scenario: Member of one area
- **WHEN** operator O is a member of area Inspectoría only
- **THEN** `current_area_ids()` for O returns only the Inspectoría area id

#### Scenario: Cross-organization membership rejected
- **WHEN** an admin of organization A tries to add a profile of organization B to an area of A
- **THEN** the insert is rejected

### Requirement: WhatsApp line belongs to an area
Every WhatsApp line SHALL reference exactly one area of its organization (`whatsapp_lines.area_id not null`). Rows created from a line's traffic (messages, registration sessions, animals, animal photos, jobs) SHALL carry that line's `area_id`.

#### Scenario: Inbound tagged with area
- **WHEN** a message arrives on line `inspectoria`
- **THEN** the stored message row has `area_id` equal to the Inspectoría area id

#### Scenario: Area mismatch rejected
- **WHEN** any writer inserts a message whose `area_id` differs from its line's `area_id`
- **THEN** the database rejects the insert

### Requirement: Citizen visibility by area
Citizens are organization-wide records. The system SHALL link a citizen to each area whose line they used (`citizen_areas`), and a non-admin operator SHALL see a citizen (and their phones) only when the citizen is linked to one of the operator's areas.

#### Scenario: Linked on first contact
- **WHEN** a new phone completes the citizen steps on line `inspectoria`
- **THEN** a `citizen_areas` row links that citizen to the Inspectoría area

#### Scenario: Unlinked citizen hidden
- **WHEN** an operator who is only a member of area X selects citizens
- **THEN** citizens linked only to other areas are not returned

### Requirement: Area RLS helpers
The database SHALL expose `current_area_ids()` (set of area ids of the active caller) and `is_area_member(area_id)` (true for members of that area and for admins of the area's organization; false for inactive callers and other organizations). Both SHALL be `security definer`, `stable`, with `search_path = ''`.

#### Scenario: Admin sees every area of the org
- **WHEN** an active admin with no memberships calls `is_area_member(inspectoria_id)`
- **THEN** it returns true

#### Scenario: Inactive member
- **WHEN** a member whose profile is inactive calls `is_area_member(inspectoria_id)`
- **THEN** it returns false

### Requirement: Admin manages areas and memberships
An admin SHALL be able to list, create, rename, activate/deactivate areas and add/remove members from the panel (`/admin/areas`). Non-admins SHALL receive 403 on admin pages and SHALL be rejected by RLS on writes.

#### Scenario: Admin adds a member
- **WHEN** an admin adds operator O to area Inspectoría
- **THEN** O sees the Inspectoría area in the sidebar on next navigation

#### Scenario: Operator cannot manage areas
- **WHEN** an operator opens `/admin/areas` or inserts into `area_members` through the API
- **THEN** the page returns 403 and the insert affects zero rows / is rejected

### Requirement: Admin creates operators
An admin SHALL be able to create an operator account (**username**, full name, role, initial password of at least 10 characters, optional initial area) from `/admin/operators`. The account SHALL be created server-side with the service role only after the caller is verified as an active admin, using the synthetic auth email from `usernameToAuthEmail` with `email_confirm = true`; the initial password SHALL never be logged or stored outside Supabase Auth. The admin hands the username and initial password to the operator in person.

#### Scenario: Operator created
- **WHEN** an admin submits a valid username, name, role `operator`, initial password, and area Inspectoría
- **THEN** an auth user, an active profile with that username in the admin's organization, and an Inspectoría membership exist, and the new operator can log in with username + password

#### Scenario: Duplicate username
- **WHEN** the username (case-insensitive) already exists
- **THEN** the form shows an es-AR error and no auth user, profile, or membership is created

#### Scenario: Non-admin attempt
- **WHEN** an operator invokes the create-operator action directly
- **THEN** the action returns `FORBIDDEN` and no auth user is created
