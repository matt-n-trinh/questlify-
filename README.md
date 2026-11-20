# UBC Quest — gamified studying at UBC (Prototype 1)

A desktop-first web app: a 3D Mapbox map of UBC covered in fog of war. Walk around campus (or teleport, in demo mode) to clear the fog, discover study spots, food and landmarks, check in, study with Pomodoro/focus timers, keep streaks, complete quests and climb leaderboards.

## Run it
```bash
cd web
cp .env.example .env.local   # then paste your Mapbox public token
npm install
npm run dev                  # http://localhost:3000
```

## What's in Prototype 1
- 3D Mapbox Standard map (day/night follows light/dark mode), fog of war with reveal animation
- 90 places: 45 study spots, 11 landmarks, 34 food & shops (`research/`, merged by `scripts/build-places.py`)
- Demo mode (Teleport + WASD walking) and Real GPS mode; discovery within 75 m
- Check-in/out with time-at-spot tracking, 1.5x study XP while checked in at a study spot
- Pomodoro, focus stopwatch, manual log → XP, levels, titles, streaks + freezes, badges
- Daily / weekly / story quests, sample campus events with live check-in bonuses
- Leaderboards: XP, quests, time at spots, study time (sample classmates)
- Progress is stored in the browser (localStorage) until the Supabase backend is connected

## Not done yet
- Supabase backend + Google / email sign-in (draft schema: `research/schema-draft.sql`)
- Real event ingestion (UBC Events iCal, club submissions, admin page)
- Place coordinates are estimates — verify before relying on real GPS check-ins
- Deployment to Vercel

## Layout
- `web/` — Next.js 16 app (`src/store/game.ts` game state, `src/lib/game.ts` rules, `src/components/map/MapView.tsx` map + fog)
- `research/` — research notes and raw datasets
- `scripts/` — data build scripts
