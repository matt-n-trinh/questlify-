import { PLACES } from "@/data/places";
import { distanceMeters } from "./geo";
import type { Place } from "./types";

/** Places closer than this share one map pin (e.g. the six IKB spots). */
const GROUP_RADIUS_M = 24;

export interface PinGroup {
  id: string;
  lat: number;
  lng: number;
  places: Place[];
}

function buildGroups(): PinGroup[] {
  const groups: PinGroup[] = [];
  for (const p of PLACES) {
    const g = groups.find((x) => distanceMeters(x, p) <= GROUP_RADIUS_M);
    if (g) {
      g.places.push(p);
      g.lat = g.places.reduce((a, x) => a + x.lat, 0) / g.places.length;
      g.lng = g.places.reduce((a, x) => a + x.lng, 0) / g.places.length;
    } else {
      groups.push({ id: `g-${p.id}`, lat: p.lat, lng: p.lng, places: [p] });
    }
  }
  return groups;
}

export const PIN_GROUPS: PinGroup[] = buildGroups();
