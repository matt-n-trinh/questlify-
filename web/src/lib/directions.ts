import type { Feature, LineString } from "geojson";
import entrancesRaw from "@/data/entrances.json";
import type { LatLng } from "./types";

/** One instruction of a walking route ("Turn right onto Main Mall"). */
export interface RouteStep {
  instruction: string;
  /** metres of this step */
  distance: number;
  /** seconds of this step */
  duration: number;
  /** where the manoeuvre happens */
  location: LatLng;
  type: string;
  modifier?: string;
}

export interface WalkingRoute {
  geometry: Feature<LineString>;
  distance: number; // m
  duration: number; // s
  steps: RouteStep[];
}

interface MapboxStep {
  distance: number;
  duration: number;
  maneuver: { instruction: string; location: [number, number]; type: string; modifier?: string };
}

/**
 * Walking route from Mapbox Directions (same public token as the map; free tier
 * covers 100k requests/month). Throws with a readable message on failure.
 */
export async function fetchWalkingRoute(from: LatLng, to: LatLng, signal?: AbortSignal): Promise<WalkingRoute> {
  const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN ?? "";
  const coords = `${from.lng.toFixed(6)},${from.lat.toFixed(6)};${to.lng.toFixed(6)},${to.lat.toFixed(6)}`;
  const url =
    `https://api.mapbox.com/directions/v5/mapbox/walking/${coords}` +
    `?geometries=geojson&overview=full&steps=true&language=en&access_token=${encodeURIComponent(token)}`;
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(res.status === 401 ? "Directions aren't available (map token rejected)." : "Couldn't get directions right now.");
  const json = (await res.json()) as {
    routes?: { distance: number; duration: number; geometry: LineString; legs: { steps: MapboxStep[] }[] }[];
    message?: string;
  };
  const r = json.routes?.[0];
  if (!r) throw new Error(json.message ?? "No walking route found.");
  return {
    geometry: { type: "Feature", properties: {}, geometry: r.geometry },
    distance: r.distance,
    // Mapbox walking speed is conservative; keep it (students walk fast, but stairs/doors add time)
    duration: r.duration,
    steps: r.legs.flatMap((l) =>
      l.steps.map((s) => ({
        instruction: s.maneuver.instruction,
        distance: s.distance,
        duration: s.duration,
        location: { lng: s.maneuver.location[0], lat: s.maneuver.location[1] },
        type: s.maneuver.type,
        modifier: s.maneuver.modifier,
      })),
    ),
  };
}

/** Distance (m) from point p to the polyline (approx, fine at campus scale). */
export function distanceToLine(p: LatLng, line: [number, number][]): number {
  const kx = 111_320 * Math.cos((p.lat * Math.PI) / 180);
  const ky = 110_540;
  let best = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    const ax = (line[i][0] - p.lng) * kx, ay = (line[i][1] - p.lat) * ky;
    const bx = (line[i + 1][0] - p.lng) * kx, by = (line[i + 1][1] - p.lat) * ky;
    const dx = bx - ax, dy = by - ay;
    const len = dx * dx + dy * dy;
    const t = len ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len)) : 0;
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return best;
}

export function formatDuration(s: number) {
  const m = Math.max(1, Math.round(s / 60));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

/** Common starting points when GPS isn't available (e.g. presenting on a laptop). */
export const START_POINTS: { id: string; label: string; lat: number; lng: number }[] = [
  { id: "nest", label: "AMS Student Nest", lat: 49.266573, lng: -123.249801 },
  { id: "ikb", label: "IKB Learning Centre", lat: 49.267595, lng: -123.252738 },
  { id: "bus", label: "UBC Bus Loop", lat: 49.267388, lng: -123.247177 },
  { id: "koerner", label: "Koerner Library", lat: 49.26665, lng: -123.255125 },
  { id: "sauder", label: "Sauder (Henry Angus)", lat: 49.26511, lng: -123.253877 },
  { id: "totem", label: "Totem Park", lat: 49.260563, lng: -123.255797 },
  { id: "gage", label: "Gage Residence", lat: 49.269529, lng: -123.249831 },
  { id: "wesbrook", label: "Wesbrook Village", lat: 49.254085, lng: -123.235873 },
];


interface Entrance { lat: number; lng: number; main: boolean; accessible: boolean; card: boolean }
const ENTRANCES = entrancesRaw as Record<string, Entrance[]>;

/**
 * Route to the best door instead of the building's middle (Mapbox snaps a building centroid
 * to whatever path is closest, often on the wrong side). Prefers public main entrances
 * (no card reader) and picks the one closest to where you start.
 */
export function bestEntrance(buildingCode: string | null | undefined, from: LatLng): LatLng | null {
  const list = buildingCode ? ENTRANCES[buildingCode] : undefined;
  if (!list?.length) return null;
  const pub = list.filter((e) => !e.card);
  const pool = pub.filter((e) => e.main).length ? pub.filter((e) => e.main) : pub.length ? pub : list;
  const d = (e: Entrance) => (e.lat - from.lat) ** 2 + ((e.lng - from.lng) * Math.cos((from.lat * Math.PI) / 180)) ** 2;
  const best = pool.reduce((a, b) => (d(b) < d(a) ? b : a));
  return { lat: best.lat, lng: best.lng };
}

/** All usable doors of a building (public ones first; falls back to card-reader doors). */
export function buildingEntrances(buildingCode: string | null | undefined): LatLng[] {
  const list = buildingCode ? ENTRANCES[buildingCode] : undefined;
  if (!list?.length) return [];
  const pub = list.filter((e) => !e.card);
  return (pub.length ? pub : list).map((e) => ({ lat: e.lat, lng: e.lng }));
}

/**
 * Walking route to whichever door of the building is actually quickest to reach.
 * Requests full routes to the few closest public doors in parallel and keeps the fastest
 * (Mapbox's matrix estimates disagree with real routes on campus walkways, so we compare routes).
 */
export async function fetchRouteToBuilding(
  from: LatLng,
  doors: LatLng[],
  fallback: LatLng,
  signal?: AbortSignal,
): Promise<{ to: LatLng; route: WalkingRoute }> {
  const d2 = (p: LatLng) => (p.lat - from.lat) ** 2 + ((p.lng - from.lng) * Math.cos((from.lat * Math.PI) / 180)) ** 2;
  const candidates = doors.length ? [...doors].sort((a, b) => d2(a) - d2(b)).slice(0, 4) : [fallback];
  const results = await Promise.allSettled(candidates.map((c) => fetchWalkingRoute(from, c, signal)));
  let best: { to: LatLng; route: WalkingRoute } | null = null;
  results.forEach((r, i) => {
    if (r.status === "fulfilled" && (!best || r.value.duration < best.route.duration)) best = { to: candidates[i], route: r.value };
  });
  if (best) return best;
  if (signal?.aborted) throw new DOMException("aborted", "AbortError");
  const first = results[0];
  throw first.status === "rejected" ? first.reason : new Error("No walking route found.");
}
