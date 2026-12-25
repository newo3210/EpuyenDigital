## MODIFIED Requirements

### Requirement: Persist animal linked to citizen

Each completed registration SHALL create an animal row linked to the citizen with all required animal fields and status `active`. On a database where `animals.area_id` is required, the insert SHALL store a non-null area id.

#### Scenario: Animal linked

- **WHEN** registration completes for citizen C
- **THEN** an animal row exists with `citizen_id = C`, species in (`dog`,`cat`,`other`), and required attributes populated

#### Scenario: Multiple animals per citizen

- **WHEN** a returning citizen registers a second pet
- **THEN** two animal rows exist for the same citizen with distinct municipal IDs

#### Scenario: Main signature fills required area

- **WHEN** registration completes through the `main` `complete_animal_registration` signature on a database that requires `animals.area_id`
- **THEN** the new animal row has a non-null `area_id`
