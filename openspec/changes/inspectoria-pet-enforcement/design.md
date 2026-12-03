## Context

The Inspectoría area panel (`/areas/[areaSlug]/registrations/[animalId]`) already shows animal fields, an OSM coordinate **link**, a photo gallery, and an owner card. `animals.status` is `active | inactive`. GPS may be null (UX v2). Photos live in private `animal-media` (images only, 10 MB, path `{org_id}/{area_id}/…`). Panel mutations that change business state must run in SQL functions (expected state + `FOR UPDATE` + history in one transaction). `inspectoria-production-panel` is still in flight; this change branches from `feature/inspectoria-production-panel` after that code exists locally.

## Goals / Non-Goals

**Goals:**

- Inspectors record attention calls, file-backed infractions, and rabies cards without leaving the animal detail.
- Attention and infraction **counts** (and last rabies date) are persisted on the animal and shown on the Registrations list.
- Death is a confirmed, dated, irreversible status change that **freezes** further attention/infraction/rabies records.
- Transfer and owner-infraction list are visible as future work, not fake pages.
- Operators see the animal's point on the detail and the whole area padrón on a map tab.

**Non-Goals:**

- Owner-wide acta panel, transfer workflow, WhatsApp, fines/catalogue, reversing death, voiding infractions, geocoding, clustering library, Google Maps.

## Layer mapping (base-standards §9)

| Conceptual layer | Paths in this change |
|---|---|
| Presentation / HTTP thin | `apps/web/src/app/(panel)/areas/[areaSlug]/registrations/page.tsx` (map tab + list counters), `registrations/[animalId]/page.tsx` (actions + map + grids), `apps/web/src/presentation/registrations/**` (toolbar tab, action cluster, document grids, maps), `apps/web/src/features/enforcement/actions.ts` (thin server actions) |
| Application / services | `apps/web/src/features/enforcement/**` (record/void attention, upload+record infraction/rabies, mark deceased), `apps/web/src/features/registrations/view-model.ts` (counts, map points, location fallback), `packages/shared/src/media/**` (PDF magic-byte sniff beside existing image sniff) |
| Infrastructure / repositories | `apps/web/src/infrastructure/repositories/{enforcement,registrations}.ts`, `apps/web/src/infrastructure/storage/inspectoria-files.ts`, `supabase/migrations/**`, `supabase/tests/**` |
| Contracts / schemas | `apps/web/src/contracts/enforcement.ts`, `apps/web/src/contracts/registrations.ts` (tab `map`), `packages/shared/src/contracts/{animal,database.types}.ts` |

Rules: pages and actions parse Zod and call one feature function; features never touch Supabase clients; only repositories call RPC/storage; UI copy only from `apps/web/src/i18n/es-AR.ts`.

## Decisions

### D1 — New OpenSpec change, not a patch on production-panel

Dirty-spec protocol: do not add tasks to `inspectoria-production-panel`. Branch `feature/inspectoria-pet-enforcement` from `feature/inspectoria-production-panel`. If that base is not merged yet, apply stays on the stacked branch; archive of this change waits until the base capability `area-registrations-panel` exists in `openspec/specs/` or is explicitly absorbed.

### D2 — Attention calls are events, not a mutable integer

Table `animal_attention_calls`:

- `id`, `org_id`, `area_id`, `animal_id`, `citizen_id` (denormalized from the animal at insert), `recorded_by`, `created_at`
- `voided_at timestamptz null`, `voided_by uuid null`, `void_reason text null` (2–200 chars when voided)

Never `DELETE`. The animal row stores `attention_call_count int not null default 0` (non-voided calls). Functions bump that column in the same transaction as the event (source of truth remains the event table; the column is the registered list counter).

| Function | Who | Effect | Error codes |
|---|---|---|---|
| `record_animal_attention_call(p_animal_id uuid)` | area member | insert row; increment `attention_call_count`; animal must be `active` in caller's area | `FORBIDDEN`, `ANIMAL_NOT_FOUND`, `ANIMAL_DECEASED` |
| `void_animal_attention_call(p_call_id uuid, p_reason text)` | admin of org | set void columns if still active; decrement count (not below 0) | `FORBIDDEN`, `CALL_NOT_FOUND`, `ALREADY_VOIDED`, `INVALID_REASON` |

UI: confirm before record (misclick guard). Void: admin-only control on each active call or a compact list under the counter.

### D3 — Infractions are owner+animal actas with one file

Table `animal_infractions`:

- `id`, `org_id`, `area_id`, `animal_id`, `citizen_id` (owner at insert; stays even if a future transfer changes `animals.citizen_id`), `storage_path`, `mime_type`, `original_filename` (sanitized, max 80), `recorded_by`, `created_at`

No type, amount, or note columns in this change. Append-only (RLS: select for area members; insert via function only; no update/delete policies).

Upload flow (mirrors avatar, not service role in the browser):

1. Server action receives `FormData` (animalId, areaSlug, file).
2. Zod + magic-byte sniff: JPEG/PNG/WebP/`%PDF`; size ≤ 10 MB.
3. User-scoped client uploads to `inspectoria-files/{org_id}/{area_id}/{animal_id}/infraction/{uuid}.{ext}`.
4. RPC `record_animal_infraction(...)` inserts the row and increments `animals.infraction_count`. On RPC failure, delete the object. Rejects if `status = deceased` (`ANIMAL_DECEASED`).

Bucket `inspectoria-files`: private, 10 MB, MIME `image/jpeg`, `image/png`, `image/webp`, `application/pdf`. Storage select/insert for area members on `{org}/{area}/…`; no update/delete for authenticated. Signed URLs ≤ 300 s (same as animal photos). Shared by infractions and rabies cards.

PDF tiles: document icon + "PDF" / filename; images: `<img>` thumbnail. Grid `grid-cols-2 md:grid-cols-4`. Click image opens the signed URL in a new tab; PDF same.

### D4 — Death is a new status, irreversible here

Widen `animals.status` check to `active | inactive | deceased`. Add:

- `deceased_on date null`
- `deceased_recorded_at timestamptz null`
- `deceased_recorded_by uuid null`

Check: `status = 'deceased'` iff `deceased_on` is not null.

`mark_animal_deceased(p_animal_id uuid, p_deceased_on date, p_expected_status text)`:

- area member; `FOR UPDATE`; expected status `active` (or `inactive` — **rejected**: only `active` may die in this change, so a bad row cannot be silently closed)
- `p_deceased_on` ≤ `current_date` in org timezone `America/Argentina/Buenos_Aires`; not more than 40 years before `current_date`
- sets status + death columns in one transaction
- errors: `FORBIDDEN`, `ANIMAL_NOT_FOUND`, `NOT_ACTIVE`, `ALREADY_DECEASED`, `INVALID_DATE`, `STALE_STATUS`

UI: dialog with date input + explicit confirm (copy names the municipal ID). No "type FALLECIDO" extra gate. Button hidden or disabled when already deceased, showing the recorded date. Attention, infraction, and rabies actions are disabled after death (SQL still rejects).

`inactive` stays unused by this UI (reserved). List and map still include deceased animals.

### D4b — Rabies card (ficha antirrábica)

Table `animal_rabies_records`:

- `id`, `org_id`, `area_id`, `animal_id`, `citizen_id`, `storage_path`, `mime_type`, `original_filename`, `vaccinated_on date not null`, `recorded_by`, `created_at`

`vaccinated_on` ≤ today in org TZ, not more than 20 years before today. Path `inspectoria-files/{org}/{area}/{animal}/rabies/{uuid}.{ext}`.

`record_animal_rabies(p_animal_id, p_storage_path, p_mime, p_filename, p_vaccinated_on)`:

- area member; animal `active`; insert row; set `animals.last_rabies_on = greatest(coalesce(last_rabies_on, p_vaccinated_on), p_vaccinated_on)`; set `rabies_status = 'up_to_date'`
- errors: `FORBIDDEN`, `ANIMAL_NOT_FOUND`, `ANIMAL_DECEASED`, `INVALID_DATE`

Detail shows **Última antirrábica** = `last_rabies_on` (or "Sin ficha") plus a thumbnail grid of this animal's cards. List column shows the same date. No void in this change.

### D5 — Transfer and owner-related link are stubs

Transfer: `<button type="button" disabled>` with i18n "Transferir" and visible hint "Próximamente". No `onClick` mutation, no table.

Owner-related: text control with the same hint; `aria-disabled`; not an `href` to a missing route (avoids 404). Future change owns `/areas/.../citizens/[id]/infractions` (or equivalent).

### D6 — Maps: Leaflet + OSM, no third-party geocoding

Reuse the existing OSM link; **add** an interactive preview.

- Library: `leaflet` + `react-leaflet` (dynamic import, `ssr: false`). Default center Epuyén `-42.23, -71.36`, zoom 14 on detail, fit-bounds on the census map.
- Tiles: OpenStreetMap `https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png` with OSM attribution.
- Point resolution: `animal.latitude/longitude` if both non-null, else owner coords, else "Sin ubicación" and **no map** on detail.
- Census tab: one marker per animal with a resolvable point; popup = name + municipal ID + link to detail; deceased marker uses a distinct color **and** text ("Fallecido") — never color alone. Caption: "N animales en el mapa · M sin ubicación".
- Coordinates stay inside the authenticated panel; no reverse-geocode HTTP calls.

No marker-cluster dependency in this change. Overlapping house pins share a popup list only if a later change needs it.

### D7 — Who may act

| Action | Role |
|---|---|
| Record attention / infraction / rabies / death | `is_area_member(animal.area_id)` including org admin (admin is treated as member of all areas via existing helpers — **if** `is_area_member` is false for admins today, the functions also allow `current_user_role() = 'admin'` of the org) |
| Void attention | org `admin` only |
| Transfer / owner-related | everyone who can see the detail (visual only) |

No WhatsApp, no worker jobs.

### D8 — RLS and tests

| Table / bucket | Select | Insert/Update/Delete (authenticated) | Test |
|---|---|---|---|
| `animal_attention_calls` | `is_area_member(area_id)` or org admin | none (functions only) | `016_animal_enforcement.test.sql` |
| `animal_infractions` | same | none (functions only) | same |
| `animal_rabies_records` | same | none (functions only) | same |
| `animals` extra columns | existing select | none except via enforcement functions | same + status check + counters |
| `storage.objects` `inspectoria-files` | `{org}/{area}` member | insert same prefix; no update/delete | `017_inspectoria_files_storage.test.sql` |

History: both event tables reject `update`/`delete` from authenticated (trigger like `bot_config_events`, except void is an allowed update **only** through `void_animal_attention_call` which runs as `security definer`). Direct client `update` on attention rows is denied.

### D9 — i18n (es-AR)

Centralized in `apps/web/src/i18n/es-AR.ts` under `registrations.enforcement` and `registrations.tabs.map`. Suggested copy (implementer may tighten, not hard-code in JSX):

- Marcar llamada a atención / Llamadas a atención
- Cargar infracción / Infracciones
- Cargar antirrábica / Última antirrábica
- Registrar fallecimiento / Fallecido
- Transferir / Próximamente
- Ver relacionadas con el dueño
- Mapa

Error codes map to the same dictionary.

### D10 — Layout of the animal detail

Keep the existing two-column grid (fields | owner card). **Beside** the field list: an action cluster with attention, infraction, rabies, death, transfer; persisted counts and last rabies date; infraction grid; rabies grid; map under the location field.

Registrations **Animales** table adds columns: llamadas, infracciones, última antirrábica (from `animals.attention_call_count`, `infraction_count`, `last_rabies_on`).

### D11 — Zod contracts

- `attentionCallInputSchema`: `{ animalId: uuid, areaSlug }`
- `voidAttentionCallInputSchema`: `{ callId: uuid, areaSlug, reason: string 2–200 }`
- `infractionUploadSchema`: `{ animalId: uuid, areaSlug, file: File }` + sniff
- `rabiesUploadSchema`: `{ animalId: uuid, areaSlug, file: File, vaccinatedOn: iso date }` + sniff
- `markDeceasedInputSchema`: `{ animalId: uuid, areaSlug, deceasedOn: iso date, expectedStatus: 'active' }`
- `registrationSearchSchema.tab`: `'animals' | 'citizens' | 'map'`

RPC errors stay English identifiers (`FORBIDDEN`, …).

### D12 — Root docs

Implementer updates `ARCHITECTURE_SDD.md` (EN) and `STUDENT_DECISION_LOG.md` (ES) in the same apply, plus `docs/data-model.md` tables. `tasks.md` includes those items. Archive is blocked if either root file is stale.

## Risks / Trade-offs

- **Stacked branch:** if production-panel is rebased or reset, this branch must follow; do not start apply until the registrations panel is present on the base.
- **OSM tiles:** usage policy / rate; acceptable for a municipal intranet panel of hundreds of animals, not a public site.
- **Irreversible death:** mis-click is mitigated by confirm + date; a future change may add an admin reverse with audit.
- **Duplicate pins:** several animals at one house overlap; accepted without clustering.
- **PDF in the image bucket:** rejected; `inspectoria-files` is a separate bucket so `animal-media` stays image-only.
- **Admin vs `is_area_member`:** functions must not lock admins out of Inspectoría if they are not in `area_members` (production-panel D3: admin = all areas).
