import { PLACES } from "@/data/places";
import type { Place } from "./types";

export type PinKind = "study" | "eat";

export interface PinGroup {
  key: string;
  kind: PinKind;
  lat: number;
  lng: number;
  places: Place[];
  buildingCode: string | null;
  building: string | null;
}

/**
 * One map pin per building per kind: all study spots inside IKB share a pin,
 * all food outlets in the Nest share a pin. Keeps the map clean and every pin
 * sits on its building's official UBC coordinate.
 */
function build(): PinGroup[] {
  const map = new Map<string, PinGroup>();
  for (const p of PLACES) {
    const kind: PinKind = p.kind === "study" ? "study" : "eat";
    const key = `${kind}:${p.buildingCode ?? p.id}`;
    let g = map.get(key);
    if (!g) {
      g = { key, kind, lat: 0, lng: 0, places: [], buildingCode: p.buildingCode ?? null, building: p.building ?? null };
      map.set(key, g);
    }
    g.places.push(p);
  }
  for (const g of map.values()) {
    // study spots already sit on the building point; food outlets use the mean of their own (official) points
    g.lat = g.places.reduce((a, p) => a + p.lat, 0) / g.places.length;
    g.lng = g.places.reduce((a, p) => a + p.lng, 0) / g.places.length;
  }
  return [...map.values()];
}

export const PIN_GROUPS: PinGroup[] = build();
export const PIN_GROUP_BY_KEY: Record<string, PinGroup> = Object.fromEntries(PIN_GROUPS.map((g) => [g.key, g]));
