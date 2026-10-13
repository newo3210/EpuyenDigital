<!-- Absorbs openspec/changes/inspectoria-pet-registry-ux-v2 (delta copied, then amended by this change). -->

## REMOVED Requirements

### Requirement: Vision distinctive traits
**Reason:** human decision 2026-10-13 (proposal Human decisions #6): no vision provider; the AI traits feature is removed from this change. Photos are received, decrypted, stored privately, linked, and shown in the panel only.
**Migration:** columns `animals.distinctive_traits` and `animals.traits_status`, job type `analyze_traits`, the vision client, and `LLM_VISION_*` variables are removed (production DB is empty; see design D17). A future change may reintroduce traits with an additive migration.

## MODIFIED Requirements

### Requirement: Persist citizen with geolocation
The system SHALL persist a citizen with full name, document id, normalized phone, address, the privacy notice version sent at completion, and registration timestamps. Latitude/longitude MAY be null when the citizen skipped location. `privacy_consent_at` MAY be null (no consent step). The citizen SHALL be linked to the area of the line used (`citizen_areas`).

#### Scenario: New citizen without GPS
- **WHEN** a new phone completes citizen steps and skips location
- **THEN** one citizen row exists with non-null `document_id`, null `latitude`/`longitude`, and a `citizen_areas` row for the line's area

#### Scenario: New citizen with GPS
- **WHEN** a new phone completes citizen steps including a location pin
- **THEN** latitude and longitude are non-null

#### Scenario: Phone uniqueness
- **WHEN** the same normalized phone registers again
- **THEN** no second citizen is created for that phone; the existing citizen is reused

### Requirement: Persist animal linked to citizen
Each completed registration SHALL create an animal row linked to the citizen and to the line's area with all required animal fields and status `active`; `rabies_status` is one of `up_to_date`, `pending`, `unknown`.

#### Scenario: Animal linked
- **WHEN** registration completes for citizen C on line L of area A
- **THEN** an animal row exists with `citizen_id = C`, `area_id = A`, species in (`dog`,`cat`,`other`), and required attributes populated

#### Scenario: Multiple animals per citizen
- **WHEN** a returning citizen registers a second pet
- **THEN** two animal rows exist for the same citizen with distinct municipal IDs

#### Scenario: Rabies unknown stored
- **WHEN** the citizen selects No sé for antirrábica
- **THEN** the animal row stores `rabies_status = unknown`

### Requirement: Municipal animal ID generation
On completion the system SHALL assign `{PREFIX}-{YYYY}-{SEQ5}` using prefix **`EPU`** while neighborhood indexing is deferred, where `YYYY` is the registration year in America/Argentina/Buenos_Aires and `SEQ5` is a zero-padded per-organization yearly sequence assigned atomically.

#### Scenario: EPU prefix
- **WHEN** an animal completes registration in this version
- **THEN** `municipal_id` matches `EPU-{YYYY}-{SEQ5}`

#### Scenario: Uniqueness
- **WHEN** two animals complete in the same year, including concurrently
- **THEN** their municipal IDs differ and both are unique within the organization

### Requirement: Animal photos and optional health card
The system SHALL store one or more animal photos and MAY store an optional health-card / booklet photo linked to the animal (`animal_photos` with kind `animal` or `health_card`, storage path, source message). Photos are stored as received (decrypted bytes); no analysis is performed.

#### Scenario: Photos linked
- **WHEN** registration completes with two animal images
- **THEN** two `animal_photos` rows of kind `animal` exist for that animal, each pointing to an existing object in `animal-media`

#### Scenario: Health card optional
- **WHEN** the citizen skips the health-card photo
- **THEN** registration still completes without a `health_card` photo row

#### Scenario: No analysis
- **WHEN** a photo is stored
- **THEN** no job other than `download_media` (and `complete_registration` when finishing) is enqueued for it

### Requirement: Extension hook for future species
The data model SHALL store species as an enum/check that can be extended later for horse and livestock plantels without renaming the `animals` table.

#### Scenario: MVP species only
- **WHEN** an animal is inserted in this MVP
- **THEN** species is one of `dog`, `cat`, `other`

### Requirement: Privacy of media and PII
Animal and health-card objects SHALL live in private bucket `animal-media` under `{org_id}/{area_id}/…`; reads SHALL be possible only with the service role or through signed URLs (at most 300 s) requested by members of that area or admins of the org. Application logs and `error_logs` SHALL redact document ids and phone numbers using the foundation redaction contract (`packages/shared/src/redact.ts`).

#### Scenario: Private bucket
- **WHEN** an animal photo is stored
- **THEN** the bucket is not publicly listable/readable without a signed URL or service role

#### Scenario: Redacted logs
- **WHEN** an error is logged during registration containing a phone or DNI
- **THEN** the persisted error message does not contain the raw phone or DNI
