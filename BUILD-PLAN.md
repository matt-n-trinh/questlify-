# UBC Study Quest — Build Plan (Prototype 1, desktop)

Research lives in `research/`. App name is a placeholder until chosen.

## Stack
Next.js 16 · React 19 · Tailwind 4 · Mapbox GL 3 (MapLibre fallback without token) · Supabase (auth + Postgres) · turf.js · next-themes · Vercel

## Seed data (from research/)
- 45 study spots + 11 landmarks (`study-spots.json`), 6 fog zones (`study-spots-notes.md`)
- 34 food & businesses (`businesses.json`)
- Event examples + UBC Events iCal plan (`events-sources.md`)
- Coordinates are estimates → fix with Mapbox geocoding before real GPS check-ins

## Build order
1. **Shell** — Next.js app, layout (map full-screen + side panel + top bar), light/dark toggle
2. **Map** — 3D UBC map, pins for spots / food / landmarks, filters & search, spot detail panel
3. **Fog of war** — campus covered; visiting reveals area with animation; "simulate my location" for desktop
4. **Check-in / out** — GPS within 75 m (or simulated), time-at-spot tracking
5. **Study** — Pomodoro + focus timer + manual log → XP
6. **Progression** — XP, levels, titles, streaks (+ freezes), badges
7. **Quests** — daily / weekly / event / food quests, progress tracking
8. **Leaderboards** — quests, level/XP, time at spots, study time
9. **Auth & backend** — Supabase, Google + email sign-in, schema from `schema-draft.sql` (tested on a branch first)
10. **Admin** — post events/quests, approve club & spot submissions
11. **Deploy** — Vercel

Steps 1–8 run on local/demo data first so the prototype is clickable before the backend is wired.

## Needed from the user
- Mapbox token (or proceed with MapLibre)
- OK to create the Supabase project
- App name (optional)
