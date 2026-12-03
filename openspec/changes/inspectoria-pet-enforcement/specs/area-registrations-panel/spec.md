## MODIFIED Requirements

### Requirement: Animal detail
The animal detail view SHALL show all animal fields, municipal ID, status (including Fallecido), coordinates with map link when present, the photo gallery, and the owner card with a conversation link. Beside the animal information it SHALL also show the enforcement action cluster (attention call, infraction upload, rabies upload, death, transfer stub), persisted attention and infraction counts, last rabies date, the infraction thumbnail grid, and the rabies-card grid. When the animal is deceased, attention, infraction, and rabies actions SHALL be disabled.

#### Scenario: Owner without GPS
- **WHEN** the citizen skipped location and the animal has no coordinates
- **THEN** the owner card shows "Sin ubicación" and the detail has no embedded map

#### Scenario: Actions beside the fields
- **WHEN** an Inspectoría member opens an active animal
- **THEN** the five enforcement controls are visible next to the animal field list (not only in the owner card)

#### Scenario: Deceased freezes record actions
- **WHEN** the animal is Fallecido
- **THEN** attention, infraction, and rabies controls are disabled and Transferir remains a no-op

## ADDED Requirements

### Requirement: Registrations list shows persisted counters
The animals tab SHALL show columns for non-voided attention-call count, infraction count, and last rabies vaccination date (`last_rabies_on`, or an empty/sin-ficha label when null), read from the animal row.

#### Scenario: Counts after two calls and one infraction
- **WHEN** the animal has `attention_call_count = 2`, `infraction_count = 1`, and `last_rabies_on = 2026-03-01`
- **THEN** the Registrations list row shows 2, 1, and that date

### Requirement: Embedded map on animal detail
When the animal has a resolvable point (animal coordinates, otherwise owner coordinates) the detail SHALL render an interactive OpenStreetMap preview with a marker at that point, in addition to the existing coordinate text/link. The map SHALL NOT call a geocoding API.

#### Scenario: Animal with its own coordinates
- **WHEN** the animal has non-null latitude and longitude
- **THEN** the preview shows a marker at those coordinates

#### Scenario: Fallback to owner coordinates
- **WHEN** the animal has null coordinates and the owner has coordinates
- **THEN** the preview shows a marker at the owner coordinates

### Requirement: Registrations map tab
The Registrations page SHALL offer a third tab "Mapa" listing no table; it SHALL plot every animal of the area that has a resolvable GPS point on a single map. Marker activation SHALL open that animal's detail. Animals without a resolvable point SHALL be omitted from the map and counted in the caption. Deceased animals SHALL remain on the map with a text-and-color distinction.

#### Scenario: Two geolocated animals
- **WHEN** the area has two active animals with coordinates and one without
- **THEN** the Mapa tab shows two markers and a caption that includes one animal without location

#### Scenario: Marker opens detail
- **WHEN** the operator activates a marker for municipal ID `EPU-2026-00001`
- **THEN** the animal detail for that id opens

#### Scenario: Deceased still mapped
- **WHEN** an animal in the area is `deceased` and has coordinates
- **THEN** it appears on the map distinguished as Fallecido
