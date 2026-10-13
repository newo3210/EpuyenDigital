<!-- Absorbs openspec/changes/inspectoria-pet-registry-ux-v2 (delta copied, then amended by this change). -->

## REMOVED Requirements

### Requirement: Privacy consent before personal data
**Reason:** product decision 2026-10-12 (ux-v2), confirmed 2026-10-13 (proposal Human decisions #1): no accept/decline gate. Replaced by "Privacy notice at the end" (informative only, no acceptance step, no legal sign-off required for this change).
**Migration:** `privacy_consent_at` stays nullable and unused; `citizens.privacy_notice_version` records the notice version sent at completion.

## RENAMED Requirements

- FROM: `### Requirement: Animal fields with interactive buttons`
- TO: `### Requirement: Animal fields with numbered text menus`

## MODIFIED Requirements

### Requirement: Guided citizen then animal order
Registration SHALL collect citizen data first (without consent or neighborhood), then animal data.

#### Scenario: Order enforced for new citizen
- **WHEN** a new phone starts registration
- **THEN** steps run in order: welcome → full name → document → address → location help offer → location (or skip) → animal fields → photos → thanks/confirmation

### Requirement: Returning citizen friendly greeting
If the inbound phone already belongs to a registered citizen, the bot SHALL greet them by name and offer to register another animal or confirm citizen data (confirm is explicit OK only; free-text profile corrections are out of scope).

#### Scenario: Known phone
- **WHEN** a registered citizen messages the line
- **THEN** the bot greets them using their stored full name in es-AR and offers to register a new animal

#### Scenario: Confirm citizen data with OK
- **WHEN** a returning citizen chooses confirm data and replies `OK` (or equivalent confirm keyword)
- **THEN** the session advances to animal registration without changing stored citizen fields

#### Scenario: Non-OK text at confirm does not advance
- **WHEN** a returning citizen is on the confirm step and sends free-text that is not an explicit OK/confirm
- **THEN** the bot re-prompts for OK and does not advance

#### Scenario: Unknown phone
- **WHEN** the phone is not in the registry
- **THEN** the bot sends the welcome and starts the citizen steps

### Requirement: Citizen fields collected via chat
The bot SHALL collect full name, DNI/passport, and address line as text, validating non-empty trimmed values and a document pattern before advancing. Neighborhood SHALL NOT be requested in this version.

#### Scenario: Valid citizen data
- **WHEN** the citizen provides valid name, document, and address
- **THEN** the session stores the values and offers location help (`1. Sí` / `2. No, ya sé cómo hacerlo`)

#### Scenario: Invalid document
- **WHEN** the document is empty or fails the DNI/passport pattern
- **THEN** the bot re-prompts for the document without advancing

### Requirement: Animal fields with numbered text menus
For species, sex, size, sterilized, and rabies status the bot SHALL present a numbered plain-text menu inside the message and SHALL accept either the number or the option label (case- and accent-insensitive); any other reply re-prompts with the same menu. Breed/color, name, age/stage, and microchip use free text. Catalogs: species `1. Perro`, `2. Gato`, `3. Otro`; sex `1. Macho`, `2. Hembra`; size `1. Pequeño`, `2. Mediano`, `3. Grande`; sterilized `1. Sí`, `2. No`, `3. No sé`; rabies `1. Al día`, `2. Pendiente`, `3. No sé`.

#### Scenario: Species by number
- **WHEN** the citizen replies `2` to the species menu
- **THEN** species `cat` is stored and the bot asks the next field

#### Scenario: Species by label
- **WHEN** the citizen replies `perro`
- **THEN** species `dog` is stored

#### Scenario: Invalid option
- **WHEN** the citizen replies `4` to the species menu
- **THEN** the bot repeats the species menu and does not advance

#### Scenario: Rabies status
- **WHEN** the bot asks for antirrábica status
- **THEN** the menu lists `1. Al día`, `2. Pendiente`, `3. No sé`

#### Scenario: Health card optional
- **WHEN** the bot offers a health booklet photo
- **THEN** the citizen may send an image or reply `No` to skip

### Requirement: Freeform animal photos
The bot SHALL accept one or more freeform animal photos and SHALL complete only after at least one photo is **stored** when the citizen sends `Listo`/`OK` or other non-image text. If the citizen finishes while a photo is still being stored, the bot SHALL reply that it is saving the photo and SHALL complete the registration automatically once the photo is stored, without requiring another message.

#### Scenario: Multiple photos then finish
- **WHEN** the citizen sends two images, both are stored, then `Listo`
- **THEN** both photos are linked and registration completes

#### Scenario: Finish while photo pending
- **WHEN** the citizen sends one image and immediately `Listo` before storage finishes
- **THEN** the bot answers that it is saving the photo, and when the photo is stored the registration completes and the confirmation is sent

#### Scenario: Finish without photos blocked
- **WHEN** the citizen tries to finish with zero animal photos (none stored and none pending)
- **THEN** the bot requires at least one photo

#### Scenario: Pending photo failed
- **WHEN** the only pending photo fails to download permanently after `Listo`
- **THEN** the bot asks the citizen to resend the photo and does not complete

### Requirement: Automatic registration and WhatsApp confirmation
On successful completion the system SHALL activate the animal record immediately (no human approval) and SHALL send a WhatsApp message that thanks the citizen and includes the animal name, the citizen's full name, and the municipal animal ID, followed by the privacy notice (see "Privacy notice at the end"). No PDF or QR is required.

#### Scenario: Completion
- **WHEN** registration completes for animal A and citizen C with id M
- **THEN** the animal is stored as active and the outbound confirmation includes A, C's full name, and M, and the privacy notice is sent in or right after it

## ADDED Requirements

### Requirement: Native location with help and skip
The bot SHALL offer help for sharing WhatsApp location, send a static help image when the citizen chooses help, accept a location pin, and allow skipping with `No puedo ahora` (or equivalent) to continue without GPS.

#### Scenario: Declines help
- **WHEN** the citizen answers `2` / already knows how
- **THEN** the bot asks them to share current location (with skip option)

#### Scenario: Accepts help
- **WHEN** the citizen answers `1` / Sí
- **THEN** the bot sends help text and the configured static help image, then asks for location

#### Scenario: Location shared
- **WHEN** the citizen sends a WhatsApp location pin
- **THEN** coordinates are stored and the conversation advances to animal name

#### Scenario: Skip location
- **WHEN** the citizen sends `No puedo ahora` at the location step
- **THEN** registration continues without latitude/longitude

### Requirement: Welcome without consent gate
The first bot message SHALL introduce Inspectoría pet registration and state that citizen data comes first, without requiring an accept/decline privacy choice and without the privacy notice.

#### Scenario: First message
- **WHEN** a new phone starts a session
- **THEN** the bot sends the welcome copy and asks for full name next (after welcome or as the following prompt)

### Requirement: Privacy notice at the end
At the end of every completed registration (new or returning citizen), the bot SHALL send a short informative privacy notice (Ley 25.326: purpose of the data, responsible office, how to request access, correction, or deletion), inside the final confirmation message or as the message immediately after it. The notice SHALL be informative only: no acceptance step, no reply expected, and the registration is already complete. The text SHALL live in the es-AR i18n module, versioned by `org_settings.privacy_notice_version`, and the version sent SHALL be stored on the citizen (`privacy_notice_version`). Abandoned (incomplete) registrations receive no notice.

#### Scenario: Notice after confirmation
- **WHEN** a registration completes
- **THEN** the citizen receives the confirmation with the municipal ID and the privacy notice in the same or the next outbound message, and `citizens.privacy_notice_version` equals the current version

#### Scenario: No reply required
- **WHEN** the citizen does not answer the notice
- **THEN** the animal stays registered and active and the session is completed

#### Scenario: Notice not at the start
- **WHEN** a new phone sends its first message
- **THEN** the welcome message does not contain the privacy notice
