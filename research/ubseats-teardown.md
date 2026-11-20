# UBSeats teardown

## 0. Access caveats (read first)
- ubseats.ca and www.ubseats.ca did NOT resolve from this sandbox (outside the network allowlist). I never saw the live UI, never inspected the DOM, network calls or rendered CSS. Anything about visual layout below is INFERRED from the public README, folder/component names and one CSS file, and is marked "(inferred)".
- WebSearch located the source repo: https://github.com/jake-fung/UBSeats (MIT). I read the README, the list of schema files, `src/index.css`, and the type files `buildings.ts`, `building_rooms.ts`, `venues.ts`, `room_availability.ts`, `building_hours.ts`, `categories.ts` (via WebFetch summaries; some were summarized, not verbatim). I did not read the other schema files, the map-style JSON, marker code, or the Mapbox style itself.
- No actual dataset rows were obtained or saved. No example values come from their DB; examples below are illustrative only.
- Note: a different project "UBCEats" (github.com/ubceats/foodfoodfood, food portal) exists; not the same thing.

## 1. What it is
- UBSeats: "live seat and bookable room availability across UBC Vancouver". A map of campus buildings with free/busy status for classrooms and library bookable rooms, hours, cafes, quiet-study tags. Explicitly "not affiliated with or endorsed by UBC".
- Author: GitHub user jake-fung (186 commits, solo-looking, 2 stars, 0 forks). No contributors listed.
- Stack: React 19 + TypeScript + Vite 8; Mapbox GL JS (custom style via `VITE_MAPBOX_STYLE_URL`, `mapbox://styles/...`); Tailwind CSS v4 + shadcn/ui (Radix); React Router v7; TanStack Query v5; Supabase (Postgres + Deno Edge Functions); Playwright scraper; Vercel hosting + Vercel Analytics. Dev server port 8080. It is a Vite SPA, NOT Next.js.
- License: MIT (code). Data is derived from UBC sources whose terms are separate (see section 3).
- Map token is URL-restricted to https://ubseats.ca (Vercel preview deploys show no map). Lesson: restrict our Mapbox tokens by URL too.

## 2. UX teardown
Confirmed from README/code:
- Interactive Mapbox map with a marker for every campus building.
- Search by building name; category filter chips: library, cafe, quiet study, bookable rooms, classrooms, workstations, plus open_buildings, favourites, now_available_rooms.
- Each category has `icon` and `color` fields (a category table drives chip + marker styling).
- Detail view: `SidePanel` on desktop, `BottomSheet` on mobile (switched by `useIsMobile`). Components: BuildingDetailContent, RoomCard, RoomSection, RoomTimetable (clickable slot timetable), VenueCard (libraries/cafes with hours + photos).
- Day picker: timetables from today through end of next week.
- Open/closed status from hours; per-room free/busy plus "available until / next available at".
- Favourites (starred buildings) in localStorage via useSyncExternalStore with try/catch. In-app feedback form to Supabase.
- Loading overlay; single bulk fetch (11 parallel queries assembled into a Building[] tree client-side), filtering in useMemo, so interaction feels instant.
- Responsive desktop + mobile (they are mobile-aware; we are desktop-first).

Visual tokens (from `src/index.css`, light theme only; there is NO dark mode in that file):
- Font: Poppins, system-ui fallback.
- Radius 0.5rem. Standard shadcn slate neutrals.
- primary hsl(212.1 100% 35.9%) ~ #0055B7 (UBC-ish blue); primary-hover hsl(211.8 100% 25.5%) ~ #003D82; ring = primary.
- background white; foreground hsl(222.2 84% 4.9%) ~ #020817; muted/secondary/accent hsl(210 40% 96.1%) ~ #F1F5F9; border hsl(214.3 31.8% 91.4%) ~ #E2E8F0; muted-foreground hsl(215.4 16.3% 46.9%) ~ #64748B; destructive hsl(0 84.2% 60.2%) ~ #EF4444.
- Hex values are my conversions from HSL (approximate).

Unknown / not verified: map style colors, whether 3D/pitch is used (likely flat 2D markers), marker clustering, animations, label styling, exact panel layout, top bar. The user should open the site and screenshot these.

## 3. Data model (field names only)
Tables (from `supabase/schema/tables/`): amenities, building_hours, building_hours_by_week, building_images, building_rooms, buildings, categories, classroom_bookings, feedback, notes, room_availability, room_categories, room_images, room_notes, venue_hours, venue_hours_by_week, venue_images, venues (list may be truncated).

- buildings: uuid, bldg_code, name, lat, lng, library_branch, primary_address, hours_synced_at. App type Building: uuid, name, code, primaryAddress, coords, image?, rooms[], venues[], hours (weekly hand-entered DayHours[]), hoursByWeek (Map keyed by Sunday "YYYY-MM-DD").
- building_hours: id, building_uuid, day_of_week (int), opens_at, closes_at (nullable). DayHours {dayOfWeek, opensAt, closesAt}.
- building_rooms: uuid, building_uuid, room_name, capacity, link (booking URL), venue_id?, source_key. App Room adds categoryIds, notes, image.
- venues: id, building_uuid, name, kind ('library' | 'cafe'), library_branch, hours_synced_at; app Venue has hours, hoursByWeek, rooms, image, totalRooms.
- room_availability: room_uuid, is_available_now, available_until, next_available_at, checked_at, slots[] (TimeSlot). Rows older than 30 min ignored.
- categories: id, name, icon, color.
- classroom_bookings: scraped timetable; inverted client-side into free/busy.
- No fields for outlets, noise level numeric, wifi, floor, crowd occupancy (no live seat counts despite "seats" in the name; availability is bookable rooms/classrooms only). Noise is just a "quiet" category.

Sources (per README): UBCGeodata ubc-geospatial-opendata (buildings, geometry); UBC Learning Spaces (room details, hand-curated); UBC Scientia "List Timetable" (classroom bookings, scraped behind CWL login from campus network, run manually); LibCal (library rooms, Supabase Edge Function every 15 min); Sauder MRBS dropped (SSO). Terms: scraping CWL-gated Scientia data is legally/ethically grey; do not copy. Build ours from open geodata + public library pages.

Covered spots (names only): I could not enumerate; search snippet mentions Irving K. Barber Learning Centre and Walter C. Koerner Library. Full list needs live site access.

## 4. Borrow vs improve
Borrow:
- Category table with icon+color driving chips and markers.
- Single bulk fetch + client-side filter for snappy map UX.
- Side panel (desktop) / bottom sheet (mobile) detail pattern; day picker + timetable; "now available" quick filter; favourites in localStorage with try/catch; URL-restricted Mapbox tokens; building -> venues -> rooms hierarchy; staleness rule (ignore data > 30 min); hours with per-week overrides.
- shadcn/ui + Tailwind tokens (we can use the same on Next.js).
Improve:
- Add dark mode (theirs has none), 3D buildings/pitched camera, fog-of-war, GPS check-in, XP/streaks/quests/leaderboards: none of this exists there.
- Add real crowd signal: our check-in/out gives crowdsourced occupancy they lack.
- Add fields they lack: floor, outlets, noise rating, wifi, group-friendly, photos, last-verified date.
- Show data freshness/"last updated" on each card (their classroom data can lag).
- Avoid CWL-gated scraping; use public sources so the app is legally clean.
- Accessibility: Poppins everywhere is fine; ensure contrast on our category colors in both themes.
