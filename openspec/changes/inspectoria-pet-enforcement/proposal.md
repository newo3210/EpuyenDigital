## Why

Inspectors already see a registered animal and its owner, but they cannot record field facts (verbal warning, formal acta, death) or see where the padón sits on a map. The current detail only shows coordinates as an OpenStreetMap link. They need those actions beside the animal information, and a single map of every loaded GPS point in the area, before a later owner-infractions panel and a real transfer flow exist.

## Roadmap coverage

- **Phase 2.2 INSERTED — Inspectoría pet enforcement + map**
- **INSP-PET-09** attention calls on the animal (admin may void)
- **INSP-PET-10** infraction file on owner + animal
- **INSP-PET-11** irreversible deceased status with date of death
- **INSP-PET-12** transfer control stub (no-op)
- **INSP-PET-13** infraction thumbnails for this animal + placeholder "related to owner"
- **INSP-PET-14** embedded map on animal detail
- **INSP-PET-15** Registrations **Mapa** tab with every resolvable GPS point in the area
- **INSP-PET-16** rabies-card file on the animal + last vaccination date

Depends on the in-flight change `inspectoria-production-panel` (area registrations panel, animal detail, `animal-media`, area RLS). This change does **not** extend that change's apply; it is a new branch from `feature/inspectoria-production-panel`.

## What Changes

1. **Attention call** on the animal: area members add an append-only call; the non-voided count is **persisted on the animal** and shown on the detail **and** the Registrations list; only an admin can void a call (reason required; row kept; count decremented in the same transaction).
2. **Infraction** linked to `citizen_id` and `animal_id`: area members upload one image or PDF; count persisted on the animal and shown on the list + detail; thumbnail grid of **this animal's** files.
3. **Rabies card:** area members upload one image or PDF of the ficha plus the vaccination date; the animal stores `last_rabies_on` (latest `vaccinated_on`); the list and detail show that date; previous cards remain as a grid on the detail.
4. **Death:** area members confirm and enter the date of death; `animals.status` becomes `deceased`; irreversible. After death, attention calls, infractions, and rabies uploads SHALL be rejected.
5. **Transfer** button visible and disabled ("Próximamente").
6. **Owner-related infractions** control visible ("Ver relacionadas con el dueño") showing "Próximamente"; no new page.
7. **Map on animal detail:** Leaflet + OSM preview of the animal point (fallback to owner coordinates).
8. **Registrations tab Mapa:** all area animals with a resolvable point; marker click opens animal detail.

## Capabilities

### New Capabilities

- `animal-enforcement`: attention calls, infractions and rabies cards with private files, persisted counters, deceased transition that freezes further records, transfer stub, owner-related placeholder.

### Modified Capabilities

- `animal-registry`: `animals.status` gains `deceased`; death date columns; status remains `active` until death.
- `area-registrations-panel`: action cluster beside animal fields (including rabies); infraction/rabies grids; list columns for attention count, infraction count, last rabies date; embedded detail map; third tab `map`.

(`area-registrations-panel` lives today only inside `inspectoria-production-panel`; this delta assumes that panel has shipped on the base branch.)

## Human decisions (2026-10-22)

| # | Topic | Decision |
|---|---|---|
| 1 | Two entities | Attention call ≠ infraction |
| 2 | Attention undo | Admin only (void, not delete) |
| 3 | Infraction form | File only |
| 4 | Death | Status Fallecido + date + confirm; irreversible |
| 5 | Census map | Tab **Mapa** inside Registros |
| 6 | WhatsApp | Out of scope |
| 7 | After death | No new attention calls, infractions, or rabies cards |
| 8 | Counters | Persisted on the animal; visible on the Registrations **list** and the detail |
| 9 | Rabies card | File + vaccination date; show last `vaccinated_on` |

## Impact

- **Code:** `apps/web` registrations presentation/features/contracts, new enforcement feature, Leaflet map components, i18n es-AR; `supabase/migrations` + pgTAP; `packages/shared` contracts/types.
- **Data:** tables `animal_attention_calls`, `animal_infractions`, `animal_rabies_records`; persisted counters/`last_rabies_on` on `animals`; private bucket `inspectoria-files`; `animals.status` includes `deceased`.
- **Docs:** `ARCHITECTURE_SDD.md`, `STUDENT_DECISION_LOG.md`, `.planning/{REQUIREMENTS,ROADMAP,STATE}.md`, `docs/data-model.md`.

## Out of scope

Owner-wide infractions list page; real ownership transfer; WhatsApp notices; infraction type/fine/note; voiding infractions; reversing death; editing animal/owner fields; geocoding; Google/Mapbox; vision/traits; stacking tasks onto `inspectoria-production-panel`.
