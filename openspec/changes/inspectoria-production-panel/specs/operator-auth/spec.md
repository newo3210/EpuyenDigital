## RENAMED Requirements

- FROM: `### Requirement: Email and password login`
- TO: `### Requirement: Username and password login`

## MODIFIED Requirements

### Requirement: Username and password login
The system SHALL let an operator sign in with **username** and password at `/login`. The server SHALL map the username to the operator's Supabase Auth email with the pure function `usernameToAuthEmail(username, orgSlug)` = `<username>@users.<org-slug>.invalid` (org slug from server env `AUTH_ORG_SLUG`, default `epuyen`) and call password sign-in with it; no database lookup SHALL happen before sign-in (no enumeration surface). An identifier containing `@` SHALL be treated as an email as-is (local development and legacy accounts). The login form SHALL show a single "Usuario" field and a password field; no email is ever shown to operators.

#### Scenario: Valid credentials
- **WHEN** an active operator submits correct username and password
- **THEN** the operator is redirected to the panel home (`/inbox`) and sees their name in the top bar

#### Scenario: Username is case-insensitive
- **WHEN** the operator types `Inspector.Juan` and their username is `inspector.juan`
- **THEN** sign-in succeeds

#### Scenario: Invalid credentials
- **WHEN** the submitted username or password is wrong, or the username does not exist
- **THEN** the login page shows "Usuario o contraseña incorrectos." without revealing which field failed, and the response time does not depend on whether the username exists beyond Supabase Auth's own behavior

#### Scenario: Invalid input
- **WHEN** the username does not match the username pattern (and contains no `@`) or the password is empty
- **THEN** the form shows field-level validation errors and no request is sent

#### Scenario: Submit before JavaScript loads
- **WHEN** the login form is submitted before the page's JavaScript has loaded
- **THEN** the browser sends the credentials in a POST body to the server and the username and password never appear in the URL

## ADDED Requirements

### Requirement: Operator usernames
Every profile SHALL have a `username` that is lowercase, matches `^[a-z0-9][a-z0-9._-]{2,29}$`, and is unique (case-insensitive) across the database. The username SHALL be set only at creation by the service role (admin create-operator action, seed, bootstrap) together with the synthetic auth email, and SHALL be changeable by no client (the profiles guard trigger rejects it). Synthetic emails SHALL never receive mail: auth email confirmation is disabled, users are created with `email_confirm = true`, and password reset by email is not offered anywhere in the panel.

#### Scenario: Duplicate username
- **WHEN** an admin creates an operator with username `ana` and `ANA` already exists
- **THEN** creation fails with an es-AR error and no auth user or profile is created

#### Scenario: Client cannot rename
- **WHEN** an operator updates their own `profiles.username` through the REST API
- **THEN** the update is rejected and the username is unchanged

#### Scenario: No reset link
- **WHEN** an operator looks at the login page
- **THEN** there is no "olvidé mi contraseña" link; the runbook documents that an admin resets passwords in the Supabase dashboard until `areas-operators-admin` ships

#### Scenario: Synthetic email accepted by Auth
- **WHEN** the service role creates a user with email `juan@users.epuyen.invalid` and `email_confirm = true`
- **THEN** Supabase Auth accepts it and the user can sign in with username `juan`
