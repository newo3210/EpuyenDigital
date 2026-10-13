# Step 11 — Area Registrations

Date: 2026-10-13.

## 11.1 Failing tests

- `apps/web/src/contracts/registrations.test.ts` (`registrationSearchSchema`): defaults (page 1, tab `animals`); `q` trimmed, ≤ 80 chars, PostgREST filter syntax characters stripped (keeps accented letters, digits, spaces, `.`, `-`, `'`); citizens tab + owner uuid; invalid tab / citizen / page fall back; repeated params take the first value.
- `apps/web/src/features/registrations/search.test.ts` (`classifySearch`): municipal id `{BARRIO3}-{YYYY}-{SEQ5}` (any 3-letter prefix, case-insensitive) → exact; DNI with or without dots → digits; passport-like token → upper-case document; anything else → name search.
- `apps/web/src/features/registrations/view-model.test.ts`: catalog labels (incl. rabies and sterilized `unknown` → "No sabe"), unknown values raw, missing → "—"; gallery split into numbered animal photos and "Libreta sanitaria", unsigned photo → `url: null`; owner location "Sin ubicación" vs coordinates + map link; registration date in Buenos Aires.
- `apps/web/src/infrastructure/repositories/registrations.test.ts`: list (newest first, 25 + 1, owner name, `animal_photos(count)` → photo count); municipal id exact filter; document search via `citizens` then `citizen_id in`; empty document match → no animal query; text search `name ilike` OR owner ids; detail with explicit columns (asserted free of `traits` and `*`) filtered by id **and** area, `null` when hidden; first area line for thread links; owner card through `citizen_areas!inner` on the area; citizens tab with per-citizen animal count (area animals) and last contact over all phones, no follow-up queries for an empty area.
- `apps/web/src/presentation/registrations/{registration-table,animal-detail,owner-card,citizen-table}.test.tsx`: row link to detail, species label, Buenos Aires date, photo count; empty area vs empty search; every animal field with `No sabe` rabies and location link; gallery images with labels, "Foto no disponible" when a URL could not be signed, health card in its own labelled region; no traits text; "Sin ubicación"; conversation link via thread key (omitted without a line); citizens row once with count 2, masked phone and owner-card link.
- Signed URLs (300 s, user client) were covered in 10.4 (`infrastructure/storage/animal-media.test.ts`) and are reused here.

```
 ❯ |web| src/contracts/registrations.test.ts (5 tests | 5 failed)
 FAIL  |web| src/features/registrations/search.test.ts               (module missing)
 FAIL  |web| src/features/registrations/view-model.test.ts           (module missing)
 FAIL  |web| src/infrastructure/repositories/registrations.test.ts   (module missing)
 FAIL  |web| src/presentation/registrations/animal-detail.test.tsx   (module missing)
 FAIL  |web| src/presentation/registrations/citizen-table.test.tsx   (module missing)
 FAIL  |web| src/presentation/registrations/owner-card.test.tsx      (module missing)
 FAIL  |web| src/presentation/registrations/registration-table.test.tsx (module missing)
 Test Files  8 failed (8)
```

## 11.2 Implementation

- Contracts: `registrationSearchSchema` (`q` sanitized for PostgREST filters, `page`, `tab`, `citizen`) and `RegistrationSearchKind` in `contracts/registrations.ts`.
- Features: `features/registrations/search.ts` (`classifySearch` → municipal id / document via shared `validateDocumentId` / text) and `view-model.ts` (catalog labels, gallery split, owner location, dates).
- Infrastructure: `infrastructure/repositories/registrations.ts` (page size 25 + 1 look-ahead; explicit column lists as full string literals so supabase-js infers row types; document/text search resolves citizen ids first, max 50; detail filtered by id **and** area; owner card through `citizen_areas!inner`; citizens tab with animal counts and last contact over a bounded 1000-message scan). Photos are signed with `signAnimalMediaPaths` (300 s, user client, from 10.4).
- Presentation: `presentation/registrations/*` (table, toolbar with tabs + GET search, animal detail, photo gallery, owner card, citizens table) and `presentation/ui/page-links.tsx`.
- Pages: `(panel)/areas/[areaSlug]/registrations/page.tsx` (animals / citizens tabs) and `registrations/[animalId]/page.tsx` (non-uuid or hidden animal → 404).
- Decision: the owner card shows the full phone (operator needs it for follow-up); the citizens list masks it with `maskPhone`.

Local PostgREST check (local Supabase, service key from `supabase status`, never printed; script removed): the list select with `animal_photos(count)` plus `.or('name.ilike."%a%",citizen_id.in.(…)')`, the detail select and the owner select with `citizen_areas!inner` filter are all accepted (`ok`, no parse errors).

```
 Test Files  68 passed (68)    (apps/web)
 Test Files  97 passed (97)
      Tests  940 passed (940)  (all workspaces)
 typecheck exit 0, lint exit 0
```
