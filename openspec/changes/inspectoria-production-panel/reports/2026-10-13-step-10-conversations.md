# Step 10 — Area navigation and Conversations

Date: 2026-10-13.

## 10.1 Failing tests

- `apps/web/src/features/areas/resolve-area.test.ts`: accessible slug → area; slug not accessible (hidden, other area, inactive) → `notFound()`; member with no areas → `notFound()`; malformed slug (uppercase, path chars, too short/long, empty) → `notFound()` without querying.
- `apps/web/src/infrastructure/repositories/areas.test.ts` (`listAccessibleAreas`): reads `current_area_ids()` (members: their areas; admins: every org area — proven in pgTAP `011_areas`) and then only the **active** areas among those ids, ordered by name; no second query when the caller has none; helper error → `areas.read_failed`.
- `apps/web/src/presentation/layout/nav-items.test.ts` (`areaNavLinks`): Conversaciones / Registros / Bot under `/areas/[slug]/…`.
- `apps/web/src/presentation/layout/sidebar.test.tsx` (new): one labelled navigation group per accessible area with the three links, active link marked `aria-current="page"`, no area group when the operator has none.

Note: `areas` SELECT RLS is org-wide (`org_id = current_org_id()`), so visibility alone does not express access; access is `current_area_ids()` (same rules as `is_area_member`). Inactive areas are not navigable (not in the sidebar, 404 on direct URL) for every role.

```
 ❯ src/features/areas/resolve-area.test.ts (8 tests | 8 failed)
 ❯ src/infrastructure/repositories/areas.test.ts (17 tests | 3 failed)
 ❯ src/presentation/layout/nav-items.test.ts (5 tests | 1 failed)
 ❯ src/presentation/layout/sidebar.test.tsx (3 tests | 2 failed)
 Tests  14 failed | 21 passed (35)
```

## 10.2 Area resolution and sidebar

- `contracts/registrations.ts`: `areaSlugSchema` (design "Panel query params").
- `infrastructure/repositories/areas.ts`: `listAccessibleAreas` (RPC `current_area_ids()` → active areas by id, ordered by name) and the `AccessibleArea` type.
- `features/areas/resolve-area.ts` (pure, ports) + `features/areas/server.ts` (`getAccessibleAreas` request-cached with the user client, `requireArea(slug)` → `notFound()`).
- `presentation/layout/nav-items.ts` `areaNavLinks(slug)`; `sidebar.tsx` renders one labelled `<nav>` per area above the general sections; `app-shell.tsx` and `(panel)/layout.tsx` pass the accessible areas.
- `(panel)/areas/[areaSlug]/layout.tsx` (404 guard + area name) and `page.tsx` (redirect to Conversaciones).

```
 Test Files  5 passed (5)
      Tests  35 passed (35)
```

## 10.3 Failing tests (Conversations)

- `packages/shared/src/registration/phone.test.ts` (`maskPhone`): `5492944216586` → `+54 9 294 ***-**86` (spec wording); foreign numbers keep only the last two digits; short / empty → `***`.
- `apps/web/src/features/conversations/thread-key.test.ts`: `{lineId}:{phone}` base64url round trip; key URL-safe and free of phone digits; rejects garbage, missing separator, non-uuid line, non-digit / empty phone, extra segment, empty key.
- `apps/web/src/features/conversations/view-model.test.ts`: display name (citizen → push name → masked phone); preview (80-char truncation, whitespace collapse, media labels, image caption); delivery badges `enviado` / `simulado` / `bloqueado` / `falló` with tones, none for inbound; OpenStreetMap location link; time in `America/Argentina/Buenos_Aires`; step labels.
- `apps/web/src/infrastructure/repositories/conversations.test.ts`: `list_area_threads` with 25 per page (+1 to detect a next page) and offset; thread messages with the **explicit column list** (asserted not to contain `raw` or `*`), filtered by area + line + phone, newest 500 returned chronologically with a truncation flag; errors → `conversations.read_failed`.
- `apps/web/src/presentation/conversations/{thread-list,message-thread,auto-refresh}.test.tsx`: rows (masked phone, media label, direction, Buenos Aires time, step, delivery badge), opaque thread-key links without the phone, pagination links, empty states; message thread badges for the four statuses, failed error code visible on hover/expand, handset marker, signed-URL thumbnail vs label, coordinates + map link; `router.refresh()` every 15 s only while visible, stopped on unmount.

```
 ❯ |shared| src/registration/phone.test.ts (8 tests | 3 failed)
 FAIL  |web| src/features/conversations/thread-key.test.ts        (module missing)
 FAIL  |web| src/features/conversations/view-model.test.ts        (module missing)
 FAIL  |web| src/infrastructure/repositories/conversations.test.ts (module missing)
 FAIL  |web| src/presentation/conversations/auto-refresh.test.tsx  (module missing)
 FAIL  |web| src/presentation/conversations/message-thread.test.tsx (module missing)
 FAIL  |web| src/presentation/conversations/thread-list.test.tsx   (module missing)
 Test Files  7 failed (7)
```

## 10.4 Implementation

- `packages/shared/src/registration/phone.ts` `maskPhone`.
- `contracts/registrations.ts`: `threadKeySchema` (uuid line + 6–20 digit phone), `paginationSchema` (`?page=` 1–1000, invalid → 1).
- `features/conversations/thread-key.ts`, `features/conversations/view-model.ts` (pure).
- `infrastructure/repositories/conversations.ts`: `listAreaThreads` (RPC `list_area_threads`, 25 + 1), `listThreadMessages` (explicit columns, newest 500 → chronological, truncation flag).
- `infrastructure/storage/animal-media.ts`: `signAnimalMediaPaths` (`createSignedUrls(paths, 300)` with the user client, refused entries omitted, whole failure → no URLs so labels render) + tests; shared with group 11.
- Pages: `(panel)/areas/[areaSlug]/conversations/page.tsx` and `conversations/[threadKey]/page.tsx` (malformed key or no visible rows → 404). Components: `presentation/conversations/{thread-list,message-thread,delivery-badge,auto-refresh}.tsx`.
- Read-only: no outbound action from the panel.

Local check (temporary admin user created and deleted; local Supabase only): `rpc('current_area_ids')` returns a string array (1 area); `list_area_threads` runs under the user session (0 rows, no error); the explicit `messages` column list is allowed; `select('raw')` → `42501` (permission denied); `createSignedUrls` for a foreign path returns a per-entry error (handled).

```
 Test Files  7 passed (7)      # conversations + maskPhone
      Tests  60 passed (60)
 Test Files  89 passed (89)    # full suite (incl. animal-media)
      Tests  888 passed (888)
```

Typecheck exit 0, lint exit 0.
