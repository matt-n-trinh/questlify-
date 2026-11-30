# UBC Quest — find a study spot, check in, level up

A desktop + phone web app for UBC Vancouver students: a 3D Mapbox map of campus (UBC only, incl. Wesbrook and University Village) with study spots, cafés and food, live library group-room availability, check-ins, a study timer, XP / levels / streaks, quests and leaderboards.

Live: https://ubc-quest.vercel.app

## Run locally
```bash
cd web
cp .env.example .env.local   # paste your Mapbox public token
npm install
npm run dev                  # http://localhost:3000
```

## Data
| What | Source | File |
|---|---|---|
| Building positions, campus outline | UBC official open data ([UBCGeodata](https://github.com/UBCGeodata/ubc-geospatial-opendata)) | `research/ubc-geodata/`, `web/src/data/campus.json` |
| Cafés & restaurants (hours, websites) | UBC official open data (points of interest) | `web/src/data/places.json` |
| Study spots with pros / cons | Researched from UBC Library, Learning Commons, faculty pages, student guides | `research/study-spots-v2.json` |
| Library group rooms | UBC Library LibCal (IKB, MAA, Koerner, Research Commons, Woodward) | `web/src/data/rooms.json` |
| Live room availability | `GET /api/rooms?building=IBLC` → LibCal public booking grid, cached 90 s | `web/src/app/api/rooms/route.ts` |
| Business logos | Website favicons via Google's favicon service (loaded in the browser) | `logoDomain` in places |

Rebuild the data after editing research files:
```bash
python3 -I scripts/build-data.py
```

Every study spot carries a `confidence` (sourced / partial / inferred); the app labels unverified details.
Classroom availability (UBSeats) is linked, not copied — its data comes from a UBC system behind CWL login.

## Layout
- `web/src/components/AppShell.tsx` — desktop sidebar + phone bottom sheet / tab bar
- `web/src/components/map/MapView.tsx` — map, campus mask, pins (one per building per kind)
- `web/src/components/panels/` — Explore (list, details, rooms), Study, Quests, Ranks, Profile
- `web/src/store/game.ts` — progress (saved in the browser), check-in rules, XP

## Not done yet
- Accounts (Supabase + Google / email sign-in) and a real leaderboard
- Real event ingestion (UBC Events iCal, club submissions, admin page)
- Student-verified details for the "inferred" study spots
