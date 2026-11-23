import { circle, featureCollection, polygon, union, difference } from "@turf/turf";
import type { Feature, MultiPolygon, Polygon } from "geojson";
import type { LatLng } from "./types";

/** Centre of UBC Vancouver campus */
export const UBC_CENTER: LatLng = { lat: 49.2635, lng: -123.2485 };

/** [west, south, east, north] — the area covered by fog */
export const FOG_BOUNDS: [number, number, number, number] = [-123.275, 49.240, -123.220, 49.280];

/** Radius (m) within which a place counts as "you are here" for check-in / discovery */
export const CHECKIN_RADIUS_M = 75;
/** Radius (m) of fog cleared around every point the player has stood */
export const REVEAL_RADIUS_M = 110;
/** Minimum spacing (m) between recorded breadcrumb points */
export const BREADCRUMB_SPACING_M = 30;

export function distanceMeters(a: LatLng, b: LatLng): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * Builds the fog polygon: the campus rectangle with holes cut out around
 * every revealed point. Returned as a single Feature for a Mapbox fill layer.
 */
export function buildFogPolygon(revealed: LatLng[], radiusM = REVEAL_RADIUS_M): Feature<Polygon | MultiPolygon> {
  const [w, s, e, n] = FOG_BOUNDS;
  const box = polygon([[[w, s], [e, s], [e, n], [w, n], [w, s]]]);
  if (revealed.length === 0) return box;

  const circles = revealed.map((p) =>
    circle([p.lng, p.lat], radiusM / 1000, { steps: 32, units: "kilometers" }),
  );
  let holes: Feature<Polygon | MultiPolygon> | null = circles[0];
  if (circles.length > 1) {
    holes = union(featureCollection(circles)) as Feature<Polygon | MultiPolygon> | null;
  }
  if (!holes) return box;
  const fog = difference(featureCollection([box, holes]));
  return (fog as Feature<Polygon | MultiPolygon>) ?? box;
}

/** Soft "edge glow" rings around revealed points, used for the reveal animation. */
export function revealCircle(p: LatLng, radiusM = REVEAL_RADIUS_M) {
  return circle([p.lng, p.lat], radiusM / 1000, { steps: 40, units: "kilometers" });
}

/** Compass bearing in degrees (0 = north, clockwise) from a to b. */
export function bearingDeg(a: LatLng, b: LatLng): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const y = Math.sin(toRad(b.lng - a.lng)) * Math.cos(toRad(b.lat));
  const x =
    Math.cos(toRad(a.lat)) * Math.sin(toRad(b.lat)) -
    Math.sin(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.cos(toRad(b.lng - a.lng));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

export function compassLabel(deg: number): string {
  return ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(deg / 45) % 8];
}
