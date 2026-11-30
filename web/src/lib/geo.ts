import campus from "@/data/campus.json";
import type { Feature, Polygon } from "geojson";
import type { LatLng } from "./types";

/** Official UBC Vancouver campus outline (incl. Wesbrook + University Village). */
export const CAMPUS = campus as unknown as Feature<Polygon>;

/** Centre of the academic core (Main Mall / IKB) */
export const UBC_CENTER: LatLng = { lat: 49.2646, lng: -123.2500 };

/** [west, south, east, north] of the campus outline */
export const CAMPUS_BOUNDS: [number, number, number, number] = (() => {
  let w = 180, s = 90, e = -180, n = -90;
  for (const [x, y] of CAMPUS.geometry.coordinates[0]) {
    w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y);
  }
  return [w, s, e, n];
})();

/** Within this distance (m) of a place you can check in using real GPS. */
export const CHECKIN_RADIUS_M = 100;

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

export function formatDistance(m: number) {
  return m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`;
}

/** ~80 m per minute walking */
export function walkMinutes(m: number) {
  return Math.max(1, Math.round(m / 80));
}

/** A world-sized polygon with the campus cut out: used to grey-out everything that isn't UBC. */
export function outsideCampusMask(): Feature<Polygon> {
  return {
    type: "Feature",
    properties: {},
    geometry: {
      type: "Polygon",
      coordinates: [
        [[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]],
        [...CAMPUS.geometry.coordinates[0]].reverse(),
      ],
    },
  };
}
