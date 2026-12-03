## ADDED Requirements

### Requirement: Record an attention call on the animal
An area member SHALL record an attention call against an animal in their area. The system SHALL persist an append-only event (animal, owner at that moment, recorder, timestamp) and SHALL persist `animals.attention_call_count` (non-voided calls) in the same transaction. That count SHALL appear on the animal detail and on the Registrations list. Recording SHALL require an explicit confirmation. No file is attached. The system SHALL reject the action when the animal is `deceased`.

#### Scenario: First attention call
- **WHEN** an Inspectoría member confirms "Marcar llamada a atención" on an animal with zero non-voided calls
- **THEN** one `animal_attention_calls` row exists, `animals.attention_call_count` is 1, and both the detail and the Registrations list show count 1

#### Scenario: Further calls accumulate
- **WHEN** the same member (or another area member) records a second call on that animal
- **THEN** two non-voided rows exist, `attention_call_count` is 2, and the list and detail show 2

#### Scenario: Other-area member cannot record
- **WHEN** an operator who is not a member of the animal's area (and is not org admin) submits the action
- **THEN** the system rejects with `FORBIDDEN` and no row is inserted

#### Scenario: Deceased animal cannot receive a call
- **WHEN** an area member submits an attention call for an animal with `status = deceased`
- **THEN** the system rejects with `ANIMAL_DECEASED` and the count is unchanged

### Requirement: Admin voids an attention call
Only an organization admin SHALL void an attention call. Voiding SHALL require a reason of 2–200 characters, SHALL set `voided_at` / `voided_by` / `void_reason`, and SHALL NOT delete the row. The persisted `attention_call_count` SHALL exclude voided calls. Operators and area leads SHALL be rejected.

#### Scenario: Admin voids one of two calls
- **WHEN** an admin voids one of two non-voided calls with a valid reason
- **THEN** that row has `voided_at` set, the other remains active, `attention_call_count` is 1, and the list and detail show 1

#### Scenario: Operator cannot void
- **WHEN** an operator submits a void
- **THEN** the system rejects with `FORBIDDEN` and `voided_at` stays null

#### Scenario: Already voided
- **WHEN** an admin voids a call that is already voided
- **THEN** the system rejects with `ALREADY_VOIDED` and does not change `void_reason`

### Requirement: Load an infraction file on owner and animal
An area member SHALL upload exactly one image (JPEG/PNG/WebP) or PDF (≤ 10 MB, sniffed by magic bytes) as an infraction. The infraction SHALL be linked to both `animal_id` and `citizen_id` (the owner at insert time). Created-at and recorder SHALL be stored automatically; the UI SHALL NOT ask for type, amount, note, or event time. The system SHALL persist `animals.infraction_count` in the same transaction. That count SHALL appear on the animal detail and on the Registrations list. The system SHALL reject the upload when the animal is `deceased`.

#### Scenario: Image infraction stored
- **WHEN** an Inspectoría member uploads a JPEG of 200 KB on animal A owned by citizen C
- **THEN** one `animal_infractions` row exists with `animal_id = A`, `citizen_id = C`, a storage object in `inspectoria-files`, `infraction_count` is 1, and the list and detail show 1

#### Scenario: PDF infraction stored
- **WHEN** the member uploads a PDF whose bytes start with `%PDF`
- **THEN** the row is stored with PDF MIME type and the grid shows a PDF tile (not an image decode)

#### Scenario: Rejected content
- **WHEN** the member uploads an executable, a truncated file, or a file larger than 10 MB
- **THEN** no infraction row is inserted and no storage object remains

#### Scenario: Owner linkage survives a later owner change
- **WHEN** a future transfer would change `animals.citizen_id` (out of this change)
- **THEN** existing infraction rows keep the `citizen_id` captured at insert

#### Scenario: Deceased animal cannot receive an infraction
- **WHEN** an area member uploads an infraction file for a deceased animal
- **THEN** the system rejects with `ANIMAL_DECEASED`, no row is inserted, and no storage object remains

### Requirement: Infraction previews for this animal
The animal detail SHALL show a thumbnail grid of infractions for **this animal only** (images via signed URLs ≤ 300 s; PDFs as a document tile). A visible control "Ver relacionadas con el dueño" SHALL tell the operator that the owner-wide list is not available yet (Próximamente) and SHALL NOT navigate to a new page.

#### Scenario: Two actas on this animal
- **WHEN** the animal has two infractions (one JPEG, one PDF)
- **THEN** the grid shows two tiles for that animal and none from other animals of the same owner

#### Scenario: Owner-related placeholder
- **WHEN** the operator activates "Ver relacionadas con el dueño"
- **THEN** the UI shows Próximamente and does not open an owner infraction list

### Requirement: Load a rabies vaccination card
An area member SHALL upload exactly one image (JPEG/PNG/WebP) or PDF (≤ 10 MB, sniffed) of the rabies card together with the vaccination date (`vaccinated_on` ≤ today in `America/Argentina/Buenos_Aires`, not more than 20 years in the past). The record SHALL be linked to the animal and the owner at insert. The system SHALL persist `animals.last_rabies_on` as the latest `vaccinated_on` for that animal and SHALL set `rabies_status = up_to_date`. The last date SHALL appear on the animal detail and on the Registrations list. The system SHALL reject the upload when the animal is `deceased`.

#### Scenario: First rabies card
- **WHEN** an Inspectoría member uploads a JPEG card with `vaccinated_on = 2026-03-01` on an active animal with no prior card
- **THEN** one `animal_rabies_records` row exists, `last_rabies_on` is 2026-03-01, `rabies_status` is `up_to_date`, and the list and detail show that date

#### Scenario: Later card updates the last date
- **WHEN** a second card is uploaded with `vaccinated_on` later than the stored `last_rabies_on`
- **THEN** `last_rabies_on` becomes the new date and both cards appear in the animal's rabies grid

#### Scenario: Older card does not move the last date backwards
- **WHEN** a card is uploaded with `vaccinated_on` earlier than `last_rabies_on`
- **THEN** the row is stored and `last_rabies_on` stays the later date

#### Scenario: Deceased animal cannot receive a rabies card
- **WHEN** an area member uploads a rabies card for a deceased animal
- **THEN** the system rejects with `ANIMAL_DECEASED` and `last_rabies_on` is unchanged

### Requirement: Mark animal deceased
An area member SHALL mark an **active** animal as deceased after confirmation, supplying the date of death (`deceased_on` ≤ today in `America/Argentina/Buenos_Aires`, not more than 40 years in the past). The system SHALL set `animals.status = deceased` and stamp recorder/time in the same transaction. The transition SHALL be rejected if the animal is already deceased. This change SHALL NOT provide a reverse.

#### Scenario: Confirmed death
- **WHEN** a member confirms death for active animal `EPU-2026-00001` with date 2026-10-01
- **THEN** status is `deceased`, `deceased_on` is 2026-10-01, and the detail shows "Fallecido" with that date

#### Scenario: Future date rejected
- **WHEN** the submitted date is after today in the org timezone
- **THEN** the system rejects with `INVALID_DATE` and status stays `active`

#### Scenario: Second death rejected
- **WHEN** a member submits death for an animal already `deceased`
- **THEN** the system rejects with `ALREADY_DECEASED` and does not change `deceased_on`

### Requirement: Transfer control is a no-op
The animal detail SHALL show a Transferir control that is disabled and labeled as coming later. Activating it SHALL NOT write to the database.

#### Scenario: Transfer visible and inert
- **WHEN** an area member views an active or deceased animal
- **THEN** Transferir is visible, cannot mutate ownership, and shows Próximamente

### Requirement: Privacy of infraction files
Infraction and rabies-card objects SHALL live in a private bucket (`inspectoria-files`). Application logs SHALL redact document ids and phones. Signed URLs SHALL be created with the caller's session and expire within 300 seconds. Cross-area and cross-org reads SHALL be denied.

#### Scenario: Member can preview
- **WHEN** an Inspectoría member opens the animal that has an infraction image
- **THEN** the thumbnail loads from a signed URL that expires within 300 seconds

#### Scenario: Other area cannot read
- **WHEN** an operator of another area requests that storage path
- **THEN** Storage denies the request
