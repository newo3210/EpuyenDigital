## ADDED Requirements

### Requirement: Registrations list
The Registrations page SHALL list animals registered in the area, newest first, 25 per page, showing municipal ID (`EPU-YYYY-SEQ5`), animal name, species, owner full name, registration date (`America/Argentina/Buenos_Aires`), and photo count. It SHALL support search by municipal ID, animal name, owner name, or owner document.

#### Scenario: Completed registration listed
- **WHEN** a citizen completes a registration on the Inspectoría line
- **THEN** the new animal appears first with its municipal ID, owner name, and photo count

#### Scenario: Search by municipal ID
- **WHEN** the operator searches `EPU-2026-00001`
- **THEN** only that animal is listed

### Requirement: Animal detail
The animal detail view SHALL show all animal fields (species, sex, breed/color, size, age stage, sterilized, rabies status including `unknown`, microchip), municipal ID, status, coordinates with map link when present, the photo gallery (animal photos and optional health card, labeled), and the owner card (full name, document, address, phones, coordinates) with a link to the owner's conversation thread. No AI-generated traits are shown.

#### Scenario: Owner without GPS
- **WHEN** the citizen skipped location
- **THEN** the owner card shows "Sin ubicación" instead of coordinates

#### Scenario: Health card labeled
- **WHEN** the citizen sent a health booklet photo
- **THEN** the gallery shows it with the label "Libreta sanitaria", separate from the animal photos

### Requirement: Photos through short-lived signed URLs
Animal and health-card photos SHALL be displayed only through signed URLs created server-side with the caller's session, valid for at most 300 seconds. Storage read policies SHALL allow only members of the area encoded in the object path (`{org_id}/{area_id}/…`) and admins of the org.

#### Scenario: Member views photos
- **WHEN** an Inspectoría member opens an animal with two photos
- **THEN** two images render from signed URLs that expire within 300 seconds

#### Scenario: Non-member cannot sign
- **WHEN** an operator of another area requests a signed URL for that object path
- **THEN** Storage denies the request

### Requirement: Citizens list per area
The page SHALL also offer a citizens tab listing citizens linked to the area (full name, document, phone masked, number of animals, last contact), opening the same owner card.

#### Scenario: Citizen with two animals
- **WHEN** a returning citizen registered a second animal
- **THEN** the citizens tab shows that citizen once with animal count 2
