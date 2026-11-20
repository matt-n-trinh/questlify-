import raw from "./places.json";
import type { Place, PlaceKind, ZoneId } from "@/lib/types";

export const PLACES: Place[] = raw as Place[];
export const PLACE_BY_ID: Record<string, Place> = Object.fromEntries(PLACES.map((p) => [p.id, p]));

export const KIND_META: Record<PlaceKind, { label: string; color: string; emoji: string }> = {
  study: { label: "Study spots", color: "#3b82f6", emoji: "📚" },
  food: { label: "Food & coffee", color: "#f97316", emoji: "☕" },
  landmark: { label: "Landmarks", color: "#a855f7", emoji: "🗺️" },
  shop: { label: "Shops", color: "#14b8a6", emoji: "🛍️" },
};

export const ZONES: { id: ZoneId; name: string; blurb: string }[] = [
  { id: "north", name: "North Point", blurb: "MOA, Rose Garden, Law, cliffs to Wreck Beach" },
  { id: "west", name: "West Gardens", blurb: "Nitobe, Asian Centre, Chan Centre" },
  { id: "central", name: "Main Mall Core", blurb: "IKB, Koerner, the Nest, Buchanan" },
  { id: "east", name: "East Mall", blurb: "Life Building, Woodward, Gage" },
  { id: "south", name: "Science Quarter", blurb: "CS, Life Sciences, Forestry, Beaty" },
  { id: "far-south", name: "Wesbrook Frontier", blurb: "Thunderbird, Botanical Garden, Wesbrook Village" },
];

export function placesInZone(zone: ZoneId) {
  return PLACES.filter((p) => p.zone === zone);
}
