## MODIFIED Requirements

### Requirement: Persist animal linked to citizen
Each completed registration SHALL create an animal row linked to the citizen with all required animal fields and status `active`. Allowed `status` values SHALL be `active`, `inactive`, and `deceased`. Registration SHALL NOT write `deceased`.

#### Scenario: Animal linked
- **WHEN** registration completes for citizen C
- **THEN** an animal row exists with `citizen_id = C`, species in (`dog`,`cat`,`other`), required attributes populated, and `status = active`

#### Scenario: Multiple animals per citizen
- **WHEN** a returning citizen registers a second pet
- **THEN** two animal rows exist for the same citizen with distinct municipal IDs

#### Scenario: Deceased is a stored status
- **WHEN** an inspector marks death through the enforcement function
- **THEN** the same `animals` row has `status = deceased` and a non-null `deceased_on`; no second animal row is created
