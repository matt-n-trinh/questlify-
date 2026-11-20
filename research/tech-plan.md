# UBC Quest: Technical Plan

Research date: 2026-11-20. Stack: Next.js (App Router) + React + Tailwind v4 + Supabase + Mapbox GL JS, on Vercel.

**Verification notes.** Package versions were read live from the npm registry on 2026-11-20 (`npm view`). Supabase behaviour was read from Supabase's own docs through the Supabase MCP `search_docs`. docs.mapbox.com and supabase.com are not reachable from this sandbox (the network proxy refuses them), so Mapbox pricing and Standard-style details come from WebSearch result snippets of the official pages. Items marked **[verify]** are not confirmed against live docs or a running map and need a quick spike.

---

## 0. Findings at a glance

| Topic | Finding | Source |
|---|---|---|
| Next.js | 16.x line. `npm latest` = **16.4.6**. In v16 the old `middleware.ts` is now `proxy.ts` (export `proxy`). Turbopack is the default bundler. | npm registry; Supabase SSR docs; [nextjs.org/blog](https://nextjs.org/blog) |
| React | **19.3.1** (`react`, `react-dom`). Next 16 peers accept `^19.0.0`. | npm registry |
| Tailwind | **4.3.5**. CSS-first config (`@import "tailwindcss"`, `@theme`), no `tailwind.config.js`. PostCSS plugin is `@tailwindcss/postcss`. | npm registry |
| mapbox-gl | **3.35.1** (`latest`). `3.36.0-rc.1` is on the `next` tag. It ships its own TypeScript types, so `@types/mapbox-gl` is not needed. | npm registry |
| react-map-gl | **8.1.3**. Import from the subpath `react-map-gl/mapbox`. The Mapbox entry point targets mapbox-gl >= 3.5 and the MapLibre one maplibre-gl >= 4. | npm registry; [react-map-gl upgrade guide](https://visgl.github.io/react-map-gl/docs/upgrade-guide) |
| Supabase | `@supabase/supabase-js` **2.119.2**, `@supabase/ssr` **0.12.7**. Use `getClaims()`, never `getSession()`, to protect server code. New env var is `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. | npm registry; Supabase docs "Server-Side Auth for Next.js" |
| Mapbox pricing | First **50,000 web map loads per month are free**. The next band (50,001 to 100,000) is $5.00 per 1,000, with lower rates at higher volume. | [Mapbox pricing](https://www.mapbox.com/pricing/) |
| Map load definition | One load is billed each time a GL JS `Map` is initialised. Pan, zoom and style or config changes do not add loads. After 12 hours of continuous interaction a new load is counted. | [Mapbox map loads glossary](https://docs.mapbox.com/help/glossary/map-loads/) |
| MapLibre fallback | Viable. `maplibre-gl` **6.19.0** is free. OpenFreeMap serves keyless vector styles, and its `liberty` style includes 3D buildings. There is no Standard-style `lightPreset`, so light and dark need two style URLs. Mapbox styles used through MapLibre still require a Mapbox token and are subject to Mapbox's ToS. | npm registry; [OpenFreeMap quick start](https://openfreemap.org/quick_start/); [Mapbox in MapLibre](https://docs.mapbox.com/help/dive-deeper/mapbox-in-maplibre/) |

**Free-tier maths.** A campus app with 1,000 monthly active users opening the map about 10 times a month is about 10,000 loads, comfortably inside the 50k free tier. A map load counts once per page init, so avoid remounting `<Map>` on route changes (keep it in a persistent layout; see section 6).

---

## 1. Package list (pinned to versions seen on npm 2026-11-20)

```jsonc
{
  "engines": { "node": ">=20.9" },      // Next 16 minimum [verify against nextjs.org/docs/app/getting-started/installation]
  "dependencies": {
    "next": "16.4.6",
    "react": "19.3.1",
    "react-dom": "19.3.1",

    "mapbox-gl": "3.35.1",
    "react-map-gl": "8.1.3",             // import from "react-map-gl/mapbox"
    "@turf/turf": "7.4.0",               // or the modular @turf/{circle,union,difference,distance,helpers}@7.4.0 for smaller bundles
    "@types/geojson": "7946.0.16",

    "@supabase/supabase-js": "2.119.2",
    "@supabase/ssr": "0.12.7",

    "next-themes": "0.4.6",
    "zustand": "5.1.0",                   // client state: timer, sim-location, UI
    "@tanstack/react-query": "5.108.1",   // optional: leaderboard / quest fetching and cache
    "zod": "4.6.7",                       // validate Server Action / RPC inputs
    "motion": "14.14.0",                  // level-up and XP toasts (the new name of framer-motion)
    "lucide-react": "1.77.0",
    "clsx": "2.1.1",
    "tailwind-merge": "3.7.1",
    "date-fns": "4.4.0"
  },
  "devDependencies": {
    "typescript": "5.9.3",                // npm "latest" is 7.0.2; pin 5.9.x until Next/ESLint tooling is confirmed on 7 [verify]
    "@types/node": "26.6.6",              // or match your Node major (22/24)
    "@types/react": "19.3.0",
    "@types/react-dom": "19.3.0",
    "tailwindcss": "4.3.5",
    "@tailwindcss/postcss": "4.3.5",
    "postcss": "8.5.33",
    "eslint": "10.15.0",
    "eslint-config-next": "16.4.6",
    "supabase": "3.2.0",                  // CLI: migrations, type generation
    "vitest": "5.1.1",
    "@playwright/test": "1.65.1"
  }
}
```

Notes:
- `@types/node` 26 is what npm returned as latest. Prefer the major that matches your Node runtime on Vercel.
- `react-map-gl` peers (`mapbox-gl >=1.13`, `react >=16.3`) are loose, so pinning mapbox-gl yourself is what keeps you safe.
- Mapbox GL JS v3 loads its own CSS: `import 'mapbox-gl/dist/mapbox-gl.css'`.
- Env vars: `NEXT_PUBLIC_MAPBOX_TOKEN` (public `pk.` token, restrict by URL in the Mapbox dashboard to `localhost`, the production domain and the Vercel preview domains), `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_ENABLE_SIM_LOCATION`.

---

## 2. Fog of war

### 2.1 Options compared

| # | Approach | Pros | Cons |
|---|---|---|---|
| A | **Inverse mask polygon**: a big rectangle with the union of visited circles cut out (turf), shown as a GeoJSON `fill` layer | Simple, vector-crisp, works with Standard slots, easy to animate, small data (a few KB) | Hard edge unless you add a blur trick; polygon boolean ops cost CPU as the revealed area grows (mitigated by incremental union and caching) |
| B | **Grid cells** (e.g. 20 m squares or H3 res 11): fog polygon = bbox minus unlocked cells | Compact persistence (cell ids), trivial dedup, no overlapping geometry | Blocky look; needs an H3 dependency or grid maths |
| C | **Canvas or `image` source** with a radial-gradient erase mask | Soft feathered edges, cheap per-frame reveal | Raster resolution/zoom artefacts; needs a coordinate-locked canvas; more code |
| D | **Custom WebGL layer** (`CustomLayerInterface`) | Full control (noise, clouds) | Highest effort; poor fit for an MVP |

**Recommendation: A for the MVP.** Persist reveals as circles (`visits` table), keep a cached union client-side, and render `difference(bbox, union)` as one `fill` layer. Fake soft edges with a blurred `line` layer on the hole boundary and a second, fainter fog layer. If the union gets heavy (several hundred circles), move to B by snapping reveals to a grid and keeping the same renderer. The map code does not care how the revealed shape was produced.

### 2.2 Keeping 3D buildings visible but dimmed

In the Standard style, extruded buildings are part of the basemap and render in the style's layer stack. Slots (`bottom`, `middle`, `top`) are the only places you can insert your own layers; `middle` sits behind 3D buildings and `top` sits above POI labels and behind place and transit labels. If a layer has no slot it is placed above everything. (Source: [GL JS v3 migration guide](https://docs.mapbox.com/mapbox-gl-js/guides/migrate-to-v3/) and [Standard Styles](https://docs.mapbox.com/map-styles/standard/guides).)

- **Primary approach.** Put the fog `fill` layer in the **`top` slot** with about 0.65 to 0.75 opacity of a dark navy. It is drawn after the buildings, so buildings underneath show through, dimmed. Set `fill-emissive-strength: 1` so the Standard dynamic lighting does not tint the fog differently per `lightPreset`. **[verify in a spike]** whether the draped fill is composited over extrusions the way you expect at high pitch. In GL JS, 2D draped layers drawn later generally blend over earlier 3D content, but this is the one behaviour to test first.
- **Fallback if buildings poke through the fill.** Render the fog as a `fill-extrusion` layer (same GeoJSON) with `fill-extrusion-height` of about 250 m and `fill-extrusion-opacity` of about 0.6. The fog then becomes a translucent volume that covers the tallest campus buildings. Visually this reads as "mist", and it is also a nice effect for the reveal animation (animate the height).
- **Extra dimming of buildings only.** Standard's `show3dObjects` config can turn all 3D objects off, but there is no per-building style hook. For a "ghost buildings" look inside fog you do not need it; the translucent fog already provides it. If you want buildings hidden entirely in fog, extrude the fog to full opacity at building height.
- **Markers.** React `<Marker>` DOM elements sit above the canvas and are not dimmed. Hide a spot marker, or show a "?" silhouette, when `booleanPointInPolygon(spot, revealed)` is false. This is cheap and makes the fog meaningful.
- **Camera limits.** Set `maxBounds` to a box around campus so the fog polygon only needs to cover that box plus padding (this also keeps the polygon operations small and keeps users inside the free tile area).

### 2.3 Code sketch

```ts
// src/lib/fog/fog.ts
import { circle, featureCollection, polygon, booleanPointInPolygon, point } from '@turf/turf';
import union from '@turf/union';
import difference from '@turf/difference';
import type { Feature, Polygon, MultiPolygon } from 'geojson';
import type { Map as MapboxMap, GeoJSONSource } from 'mapbox-gl';

type Shape = Feature<Polygon | MultiPolygon>;

// Fog extent: campus bbox + padding. A world-sized ring also works but makes the geometry heavier.
const [W, S, E, N] = [-123.32, 49.22, -123.17, 49.31];
const FOG_BOX: Shape = polygon([[[W, S], [E, S], [E, N], [W, N], [W, S]]]);

export class FogOfWar {
  private revealed: Shape | null = null;
  private raf = 0;
  constructor(private map: MapboxMap) {}

  /** Add the source and layers. Call after 'style.load' (Standard needs slot support). */
  mount(theme: 'light' | 'dark') {
    const m = this.map;
    m.addSource('fog', { type: 'geojson', data: this.fogGeoJSON() });
    m.addLayer({
      id: 'fog-fill', type: 'fill', source: 'fog', slot: 'top',
      paint: {
        'fill-color': theme === 'dark' ? '#050816' : '#1c2a4a',
        'fill-opacity': 0.72,
        'fill-emissive-strength': 1,          // ignore scene lighting so fog looks identical at day/night
        'fill-opacity-transition': { duration: 600 },
      },
    });
    // Soft glowing rim along the edge of the cleared area
    m.addLayer({
      id: 'fog-edge', type: 'line', source: 'fog', slot: 'top',
      paint: { 'line-color': '#7dd3fc', 'line-width': 6, 'line-blur': 6, 'line-opacity': 0.35,
               'line-emissive-strength': 1 },
    });
  }

  setTheme(theme: 'light' | 'dark') {
    this.map.setPaintProperty('fog-fill', 'fill-color', theme === 'dark' ? '#050816' : '#1c2a4a');
  }

  /** Load persisted reveals (rows from `visits`): [{lng, lat, radius_m}] */
  hydrate(reveals: { lng: number; lat: number; radius_m: number }[]) {
    // Union in one call: union(FeatureCollection) is the turf v7 signature.
    const circles = reveals.map(r => circle([r.lng, r.lat], r.radius_m, { steps: 40, units: 'meters' }));
    this.revealed = circles.length ? (union(featureCollection(circles)) as Shape) : null;
    this.push();
  }

  /** New reveal with a 1.4 s expanding-circle animation; commits union at the end. */
  reveal(lng: number, lat: number, radius_m: number, ms = 1400) {
    cancelAnimationFrame(this.raf);
    const base = this.revealed;
    const t0 = performance.now();
    const ease = (t: number) => 1 - Math.pow(1 - t, 3);
    const frame = (now: number) => {
      const k = ease(Math.min(1, (now - t0) / ms));
      const c = circle([lng, lat], Math.max(radius_m * k, 1), { steps: 40, units: 'meters' });
      const u = base ? (union(featureCollection([base, c])) as Shape) : c;
      this.push(u);
      if (k < 1) this.raf = requestAnimationFrame(frame);
      else this.revealed = u;
    };
    this.raf = requestAnimationFrame(frame);
  }

  isRevealed(lng: number, lat: number) {
    return !!this.revealed && booleanPointInPolygon(point([lng, lat]), this.revealed);
  }

  private fogGeoJSON(revealed = this.revealed) {
    const fog = revealed ? difference(featureCollection([FOG_BOX, revealed])) : FOG_BOX;
    return fog ?? featureCollection([]);   // difference returns null if fully covered
  }
  private push(revealed = this.revealed) {
    (this.map.getSource('fog') as GeoJSONSource).setData(this.fogGeoJSON(revealed) as any);
  }
}
```

Implementation notes:
- **Persistence flow.** GPS fix -> client throttles to a new reveal only if >= 20 m from the last one -> `supabase.rpc('record_visit', ...)` -> `fog.reveal()` on success. On load, read `visits` (own rows only, RLS) and call `hydrate()`. Cap the history sent to the client (for example, snap to 15 m and dedupe, or keep the latest 2,000).
- **Performance.** `union` of N circles is the hot spot. Build it once on hydrate (one `FeatureCollection` call), then do incremental unions for new reveals. Use `steps: 32` to `40`. For big histories, simplify with `@turf/simplify` (tolerance ~0.00001) before pushing to the map.
- **Feathered edge (cheap).** Add two more fog layers fed by `buffer(revealed, -10 m)` and `-20 m`, at lower opacity, so the edge steps from 0.25 to 0.5 to 0.72. Or use the `fog-edge` blur line shown above.
- **Reveal polish.** On reveal, briefly raise `fog-edge` `line-opacity` to 0.9 and let the paint transition fade it. Play a sound or haptic if the device supports it.

---

## 3. Geolocation check-in verification

### 3.1 Client flow
1. `navigator.geolocation.watchPosition(cb, err, { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 })` while the map page is visible (stop on `visibilitychange` hidden to save battery and privacy).
2. Requires a secure context. `localhost` and Vercel HTTPS are fine. Handle `PERMISSION_DENIED`, `POSITION_UNAVAILABLE` and `TIMEOUT` with clear UI.
3. Show an accuracy circle on the map; disable the "Check in" button until `accuracy <= 75 m` and the user is within `spot.radius_m + min(accuracy, 30)` (UX hint only; the server decides).
4. On tap, call `supabase.rpc('check_in', { p_spot_id, p_lat, p_lng, p_accuracy, p_source })`. See `check_in()` in `schema-draft.sql`; it:
   - rejects `accuracy > 75 m`
   - computes the geodesic distance with PostGIS (`ST_Distance` on `geography`), the equivalent of `turf.distance` (haversine). Use turf client-side for the UI hint only
   - accepts if `distance - min(accuracy, 30) <= spot.radius_m` (default radius 40 to 60 m)
   - closes any dangling open check-in
   - flags (and excludes from XP and leaderboards) implausible jumps (> 40 m/s since the last recorded GPS visit)
   - applies per-source daily XP caps
5. Check-out via `check_out()` (auto-capped at 4 h; XP only if >= 10 min).

### 3.2 Desktop realities (important for this product)
- Desktop browsers have no GPS. Chrome and Firefox use Wi-Fi or IP lookups; typical accuracy is 20 to 100 m on campus Wi-Fi, but it can be several km on wired machines. The 75 m threshold will reject many desktop users. Offer a clear "your device can't locate you precisely, try your phone" message, and make the app responsive enough that phones work well even though the target is desktop-first.
- Indoor library accuracy is also poor; set `radius_m` generously (50 to 60 m for big buildings) rather than loosening the accuracy rule.

### 3.3 Anti-spoofing (MVP posture)
Browser geolocation can always be spoofed (DevTools Sensors panel, extensions, VPN-style tools). A web app cannot fully prevent it. For MVP, make cheating unrewarding and visible rather than impossible:
- **Server-side distance verification only**; the client never decides success.
- **Plausibility checks**: impossible speed between fixes, repeated identical coordinates with zero jitter and suspiciously perfect accuracy values, check-ins spaced faster than travel allows. Mark `checkins.flagged = true` and exclude from leaderboards.
- **Rate limits and caps**: one XP-earning check-in per spot per game day; per-source daily XP caps in `award_xp()`; max 4 h per check-in.
- **Dwell requirement** for the bigger rewards (>= 10 min before checkout XP; periodic `watchPosition` heartbeats optional in v2).
- **Leaderboard hygiene**: admin ability to un-flag or zero a user; `show_on_leaderboard` opt-out.
- **Later hardening** (post-MVP): Wi-Fi SSID/campus network hints, QR codes posted at spots (short-lived signed tokens, which is the strongest cheap signal), Supabase Edge Function with Cloudflare Turnstile, native app attestation.

### 3.4 Dev "simulate location" mode (desktop demo)
Abstract the location source so everything downstream is identical:

```ts
// src/lib/geo/location-provider.ts
export type Fix = { lat: number; lng: number; accuracy: number; source: 'gps' | 'simulated'; ts: number };
export interface LocationProvider { start(cb: (f: Fix) => void, err: (e: Error) => void): void; stop(): void }

export class GpsProvider implements LocationProvider { /* wraps navigator.geolocation.watchPosition */ }

export class SimProvider implements LocationProvider {
  // driven by a zustand store: setPos(lat,lng)
  // UI: (1) click anywhere on the map to teleport, (2) draggable "you" marker,
  //     (3) WASD/arrow keys walk ~5 m/step, (4) preset buttons: "IKBLC", "Koerner", "Nest", "Woodward"
  // emits accuracy: 10 with small gaussian jitter to look realistic
}
```
- Toggle visible only when `process.env.NEXT_PUBLIC_ENABLE_SIM_LOCATION === 'true'` (set on local and preview, never production) or the user has `profiles.is_demo = true`.
- The server accepts `p_source = 'simulated'` **only** for `is_demo` profiles (already enforced in the SQL), and simulated check-ins should be excluded from public leaderboards, or demo accounts are hidden via `show_on_leaderboard = false`.
- A banner "Simulated location active" prevents confusion during demos.

---

## 4. Supabase schema and RLS

Full SQL is in `/home/user/ubc-quest/research/schema-draft.sql` (draft, not yet executed against a database; run it on a Supabase branch first).

Tables: `profiles`, `spots`, `zones`, `visits` (GPS reveal circles), `zone_unlocks`, `checkins`, `study_sessions`, `quests`, `quest_progress`, `events`, `streaks`, `badges`, `user_badges`, plus `xp_ledger` (added because XP needs an audit trail and per-day caps). The `events` table is modelled as time-limited campus events and XP-boost windows (`xp_multiplier`), which is an assumption; if you meant an analytics event log, add a separate `analytics_events` table.

Leaderboards: views `lb_xp`, `lb_quests`, `lb_study_time`, `lb_location_time` (per spot) for all-time, and `leaderboard_window(metric, since, limit)` for weekly or monthly boards.

Key design decisions:
- **Writes only via `SECURITY DEFINER` RPCs** (`check_in`, `check_out`, `record_visit`; internal `award_xp`, `touch_streak`, `progress_quests`). Tables like `checkins`, `visits`, `xp_ledger`, `quest_progress`, `streaks` have **no insert/update policy**, so a client with the publishable key cannot forge XP.
- **`profiles` column-level grants**: users can only update `username`, `display_name`, `avatar_url`, `faculty`, `show_on_leaderboard`, `theme_pref`. `xp_total` and `level` (a generated column) are untouchable by clients.
- **Catalog tables** (`spots`, `zones`, `quests`, `events`, `badges`) are world-readable; writes need `app_metadata.role = 'admin'` (only settable with the service role).
- `study_sessions` is the only table users insert into directly (manual logs and finished Pomodoros); a trigger awards XP with server-side caps, and the policy forces `xp_awarded = 0` on insert and limits `started_at` to the last 7 days.
- PostGIS `geography` columns plus GiST indexes support the distance and containment checks. Supabase installs extensions into the `extensions` schema, which the draft qualifies.
- Leaderboard views intentionally run as the view owner (not `security_invoker`) so they can aggregate across users; they expose only display fields. Supabase's security advisor will warn about security-definer views; accept or convert to RPCs if you prefer. Run `get_advisors` before launch.
- Add `ALTER PUBLICATION supabase_realtime ADD TABLE public.xp_ledger` later if you want live XP toasts.

Generate types: `supabase gen types typescript --project-id <ref> > src/lib/supabase/database.types.ts`.

---

## 5. XP, levels and streaks

### 5.1 Level curve
`total_xp_for_level(L) = 100 * (L - 1)^2`, so `level = floor(sqrt(xp / 100)) + 1` (implemented as a generated column and in `level_for_xp()`).

| Level | 2 | 3 | 5 | 10 | 15 | 20 | 30 |
|---|---|---|---|---|---|---|---|
| XP needed | 100 | 400 | 1,600 | 8,100 | 19,600 | 36,100 | 84,100 |

At roughly 150 to 250 XP per active day this gives level 5 in about 1.5 weeks and level 10 in about 8 to 10 weeks. Tune against real data. UI shows `xp_in_level / xp_needed_for_next`.

### 5.2 XP sources (initial numbers)

| Action | XP | Cap / rule |
|---|---|---|
| Pomodoro completed | 1 XP per focused minute (25 min = 25) | Study source cap 300 XP/day |
| Manual study log | 0.5 XP per minute | Counts toward the same 300/day cap; max 4 h per entry |
| Check-in (first at that spot per game day) | 10 | Source cap 60/day |
| New spot discovery (first ever) | 25 | One-time per spot |
| Time at spot (check-out, >= 10 min) | 1 per 5 min, max 48 | Source cap 120/day |
| Zone unlock | 50 default (`zones.unlock_xp`) | One-time |
| Quests | per quest (daily 30 to 50, standard 100 to 300) | Daily and weekly reset by `period_key` |
| Streak day | 10 x min(streak, 10) | Cap 100/day |
| Events | multiplier on all XP while active (e.g. 2x) | Admin configured |

### 5.3 Streak rules
- Streak day = `America/Vancouver` calendar day. A day counts if the user records either a check-in, or a completed focus or manual session of >= 25 min.
- Consecutive day -> `current_streak + 1`. Miss exactly one day and hold a freeze -> the freeze is consumed and the streak continues. Otherwise it resets to 1.
- Earn one freeze at each 7-day streak multiple (hold at most 2).
- Milestone badges at 3, 7, 30, 100. Show "streak at risk" in the UI after 6 pm local if there is no activity today.
- Calculate display state from `last_active_day` on read, so a lapsed streak does not show as active before the user returns.

---

## 6. Folder structure (Next.js 16 App Router)

```
ubc-quest/
├─ proxy.ts                         # Next 16 "middleware": calls updateSession() from lib/supabase/proxy
├─ next.config.ts
├─ postcss.config.mjs               # { plugins: { "@tailwindcss/postcss": {} } }
├─ supabase/
│  ├─ config.toml
│  ├─ migrations/                   # 0001_schema.sql (from research/schema-draft.sql), 0002_seed_ubc.sql
│  └─ seed.sql
├─ src/
│  ├─ app/
│  │  ├─ globals.css                # @import "tailwindcss"; @theme {...}; @custom-variant dark
│  │  ├─ layout.tsx                 # <ThemeProvider>, fonts, <Providers>
│  │  ├─ (marketing)/page.tsx       # landing + sign-in CTA
│  │  ├─ login/page.tsx             # Google button + magic-link form
│  │  ├─ auth/
│  │  │  ├─ callback/route.ts       # OAuth PKCE: exchangeCodeForSession(code)
│  │  │  └─ confirm/route.ts        # magic link: verifyOtp({ token_hash, type })
│  │  ├─ (app)/                     # authenticated shell
│  │  │  ├─ layout.tsx              # persistent <MapShell> so the map never remounts (saves map loads)
│  │  │  ├─ map/page.tsx            # overlays only; the map lives in the layout
│  │  │  ├─ focus/page.tsx          # Pomodoro + manual log
│  │  │  ├─ quests/page.tsx
│  │  │  ├─ leaderboard/page.tsx
│  │  │  ├─ profile/page.tsx
│  │  │  └─ spots/[slug]/page.tsx
│  │  └─ api/                       # only where RPC is not enough (e.g. cron, webhooks)
│  ├─ components/
│  │  ├─ map/        MapShell.tsx, SpotMarker.tsx, QuestMarker.tsx, FogLayer.tsx, UserPuck.tsx,
│  │  │              ThemeSync.tsx, SimLocationPanel.tsx
│  │  ├─ gamification/ XpBar.tsx, LevelUpToast.tsx, StreakFlame.tsx, BadgeGrid.tsx
│  │  ├─ focus/      PomodoroTimer.tsx, ManualLogForm.tsx
│  │  ├─ leaderboard/ LeaderboardTable.tsx, MetricTabs.tsx
│  │  └─ ui/         button, card, dialog, theme-toggle (Tailwind primitives)
│  ├─ lib/
│  │  ├─ supabase/   client.ts (browser), server.ts (RSC / actions), proxy.ts (updateSession), database.types.ts
│  │  ├─ map/        config.ts (center 49.2606,-123.2460; maxBounds; styles), standard.ts (lightPreset helpers)
│  │  ├─ fog/        fog.ts
│  │  ├─ geo/        location-provider.ts, gps.ts, sim.ts, distance.ts (turf)
│  │  ├─ game/       levels.ts, xp.ts, streaks.ts   (mirror of SQL formulas for UI)
│  │  └─ utils.ts
│  ├─ hooks/         useLocation.ts, useFog.ts, useCheckIn.ts, usePomodoro.ts, useProfile.ts
│  ├─ stores/        timer.ts, sim-location.ts, ui.ts  (zustand)
│  └─ types/
├─ tests/            unit (vitest: levels, streaks, distance), e2e (playwright)
└─ .env.local        NEXT_PUBLIC_MAPBOX_TOKEN, NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
```

Key points:
- Keep the `<Map>` in `(app)/layout.tsx` as a client component (`dynamic(() => import('./MapShell'), { ssr: false })`) so route changes do not create new map loads, which is a direct cost saver.
- Supabase wiring follows Supabase's official Next.js guide: a browser client (`createBrowserClient`), a server client (`createServerClient` with `cookies().getAll/setAll`), and a `proxy.ts` that calls `supabase.auth.getClaims()` to refresh tokens. Protect pages and data with `getClaims()`, never `getSession()`.
- Run reads (spots, quests, leaderboard) in Server Components with the server client; run mutations (`check_in`, `record_visit`, study inserts) from client hooks or Server Actions via `supabase.rpc`.

### 6.1 Auth setup

**Google OAuth** (from Supabase's "Login with Google" guide):
1. Google Cloud Console -> create or choose a project -> Google Auth Platform / OAuth consent screen -> **External**, add app name and support email.
2. APIs & Services -> Credentials -> **Create Credentials -> OAuth client ID -> Web application**.
3. **Authorized JavaScript origins**: your site URLs (`https://<prod-domain>`, `http://localhost:3000`, preview origins as needed).
4. **Authorized redirect URI**: your Supabase callback `https://<project-ref>.supabase.co/auth/v1/callback` (shown on the Google provider page in the dashboard; local CLI uses `http://127.0.0.1:54321/auth/v1/callback`).
5. Copy the client ID and secret into Supabase Dashboard -> Authentication -> Sign In / Providers -> Google -> enable.
6. Supabase -> Authentication -> **URL Configuration**: set Site URL to production and add Redirect URLs `http://localhost:3000/**`, `https://<prod-domain>/**`, and a Vercel preview wildcard such as `https://*-<team-slug>.vercel.app/**`.
7. Client call: `supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${location.origin}/auth/callback?next=/map` } })`; the route handler runs `exchangeCodeForSession(code)`.

**Magic link**: `supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: `${origin}/auth/confirm?next=/map` } })`. Edit the email template so the link goes to `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email` and handle it with `verifyOtp({ type, token_hash })` in `auth/confirm/route.ts` (the SSR-friendly flow). Supabase's built-in SMTP is heavily rate limited and meant for testing; configure a custom SMTP provider (e.g. Resend) before launch **[verify current limits]**.

---

## 7. Light and dark mode

**App chrome:** `next-themes` with `attribute="class"`, `defaultTheme="system"`, `enableSystem`, and `disableTransitionOnChange`. Tailwind v4 dark variant in `globals.css`:

```css
@import "tailwindcss";
@custom-variant dark (&:where(.dark, .dark *));
@theme {
  --color-fog-light: #1c2a4a;
  --color-fog-dark: #050816;
}
```
Add `suppressHydrationWarning` on `<html>`. `useTheme().resolvedTheme` is `undefined` on the server and first render, so gate theme-dependent map calls on a `mounted` flag.

**Map:** use a single Standard style and switch its `lightPreset` at runtime; no style reload and no extra map load:

```tsx
// components/map/ThemeSync.tsx
'use client';
import { useEffect } from 'react';
import { useTheme } from 'next-themes';
import type { MapRef } from 'react-map-gl/mapbox';

export function ThemeSync({ mapRef, ready, fog }: { mapRef: React.RefObject<MapRef>; ready: boolean; fog: FogOfWar | null }) {
  const { resolvedTheme } = useTheme();
  useEffect(() => {
    const map = mapRef.current?.getMap();
    if (!map || !ready || !resolvedTheme) return;
    map.setConfigProperty('basemap', 'lightPreset', resolvedTheme === 'dark' ? 'night' : 'day');
    fog?.setTheme(resolvedTheme === 'dark' ? 'dark' : 'light');
  }, [resolvedTheme, ready, fog, mapRef]);
  return null;
}
```
```tsx
<Map
  ref={mapRef}
  mapboxAccessToken={process.env.NEXT_PUBLIC_MAPBOX_TOKEN}
  mapStyle="mapbox://styles/mapbox/standard"
  initialViewState={{ longitude: -123.2460, latitude: 49.2606, zoom: 15.5, pitch: 60, bearing: -20 }}
  maxBounds={[[-123.32, 49.22], [-123.17, 49.31]]}
  onLoad={() => setReady(true)}            // 'load' fires after the Standard style is ready
/>
```
- `lightPreset` supports `dawn | day | dusk | night`. Map light to `day` and dark to `night`; optionally add a "golden hour" (`dusk`) setting or auto-pick by local sunset. (Standard config reference: [Mapbox Standard style API](https://docs.mapbox.com/map-styles/standard/api/).)
- Other useful Standard config keys to set the same way: `show3dObjects` (true), `showPointOfInterestLabels` (false to reduce clutter and defer to your own spot markers), `showTransitLabels`, `theme` (`default | faded | monochrome`; `monochrome` is a good "fog of war" friendly base) **[verify the full key list in the API reference]**. Initial config can also be passed through the style `config` / Map options so there is no flash of the wrong preset.
- Custom layers (fog, quest rings) go in slots (`bottom | middle | top`), set on the layer object before adding.
- Dark mode considerations: fog colour changes via `setPaintProperty`; switch marker styling with Tailwind `dark:` classes; keep `fill-emissive-strength: 1` on fog so night lighting does not crush it.
- Persist the choice server-side in `profiles.theme_pref` (optional) on top of `next-themes` local storage.

**Fallback (MapLibre).** If you hit Mapbox limits or want zero tokens: `maplibre-gl@6.19.0` plus `react-map-gl/maplibre`, with `https://tiles.openfreemap.org/styles/liberty` (3D buildings included, no key) and a second dark style URL (host your own or use a community dark style). Differences: no Standard `lightPreset`, no slots (use `beforeId` instead), no `*-emissive-strength`; fog code is otherwise identical because it is plain GeoJSON plus a `fill` layer. Keep `lib/map/config.ts` as the single seam (engine, style URLs, token). OpenFreeMap's terms say the service is free "as-is" with no guarantee, so self-host tiles (Protomaps or MapTiler) for production.

---

## 8. Open items and risks
1. **Spike first (half a day):** fog `fill` in the `top` slot over extruded buildings at pitch 60 (section 2.2), and the Standard `config` key list.
2. **Desktop GPS accuracy** is the largest product risk. Test on campus Wi-Fi laptops. The simulate mode is essential for demos.
3. **TypeScript 7** is now `latest`; stay on 5.9.x until Next and ESLint tooling is verified.
4. **Seed coordinates** in the SQL are approximate; verify each spot on the map and tune `radius_m`.
5. **Run the schema on a Supabase branch** and use `get_advisors` (security and performance) before connecting the app.
6. Privacy: location history (`visits`) is sensitive. Policy: own-rows-only RLS (done), a delete-my-data function, and a privacy notice (BC PIPA applies to a Vancouver app) **[get legal advice]**.

## Sources
- Next.js blog and releases: https://nextjs.org/blog, https://nextjs.org/blog/next-16-3
- Supabase "Server-Side Auth for Next.js" and "Login with Google" (read via the Supabase MCP `search_docs`)
- Mapbox GL JS v3 migration guide: https://docs.mapbox.com/mapbox-gl-js/guides/migrate-to-v3/
- Mapbox Standard style API and guides: https://docs.mapbox.com/map-styles/standard/api/, https://docs.mapbox.com/map-styles/standard/guides
- Mapbox pricing: https://www.mapbox.com/pricing/ ; map loads glossary: https://docs.mapbox.com/help/glossary/map-loads/
- react-map-gl upgrade guide: https://visgl.github.io/react-map-gl/docs/upgrade-guide
- Mapbox APIs in MapLibre: https://docs.mapbox.com/help/dive-deeper/mapbox-in-maplibre/ ; OpenFreeMap: https://openfreemap.org/quick_start/
- Versions: npm registry via `npm view`, 2026-11-20
