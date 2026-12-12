import buildings from "./buildings.json";
import raw from "./places.json";
import roomsRaw from "./rooms.json";
import type { Place, PlaceKind, Room } from "@/lib/types";

/** Study spots (researched) + cafés & food (official UBC open data). Built by scripts/build-data.py */
const cuisines: [RegExp, string][] = [
  [/pizza|mercante|nicli/i, "Italian pizza"], [/sushi|honour roll|ramen|nori/i, "Japanese"],
  [/poke/i, "poke bowls"], [/chicken|triple o|burger|A&W|McDonald/i, "burgers chicken"],
  [/pho real/i, "Vietnamese noodles"], [/boba|tea|chatime|thirstyyy/i, "bubble tea"],
  [/sandwich|subs|subway|chachi|delly/i, "sandwiches"], [/chipotle/i, "Mexican burritos"],
  [/neptune|dabao|noodle emporium/i, "Chinese"], [/tandoori/i, "Indian"],
  [/ice cream|rain or shine/i, "ice cream"], [/brew|pub|lounge|crafthouse/i, "pub"],
  [/starbucks|coffee|tim hortons|bean|caffè|blenz/i, "coffee"], [/bakery|baking/i, "bakery"],
];
const venues = (raw as Place[]).map(p => p.kind === "study" ? p : {
  ...p, tags: [...p.tags, ...cuisines.filter(([pattern]) => pattern.test(p.name)).map(([,tag]) => tag)],
});
const directory: Place[] = buildings.map(b => ({
  id: "building-" + b.code, name: b.name, buildingCode: b.code, building: b.address,
  kind: "study", type: "building", lat: b.lat, lng: b.lng, tags: [b.usage, b.address],
  summary: b.usage + " · " + b.address + (b.status === "Complete" ? "" : " · Construction listed, check access"),
  pros: [], cons: [], confidence: "sourced", sources: ["https://github.com/UBCGeodata/ubc-geospatial-opendata"],
}));
export const PLACES: Place[] = [...venues, ...directory];
export const PLACE_BY_ID: Record<string, Place> = Object.fromEntries(PLACES.map((p) => [p.id, p]));

/** Bookable UBC Library rooms (LibCal) grouped by building code. */
export const ROOMS_BY_BUILDING = roomsRaw as Record<string, Room[]>;

export const KIND_META: Record<PlaceKind, { label: string; short: string; color: string; icon: "book" | "coffee" | "utensils" }> = {
  study: { label: "Study spots", short: "Study", color: "#2563eb", icon: "book" },
  cafe: { label: "Coffee & tea", short: "Coffee", color: "#b45309", icon: "coffee" },
  food: { label: "Food", short: "Food", color: "#e11d48", icon: "utensils" },
};

export const NOISE_LABEL: Record<string, string> = {
  silent: "Silent",
  quiet: "Quiet",
  moderate: "Some chatter",
  social: "Social / loud",
};

export const CROWD_LABEL: Record<string, string> = {
  "usually-packed": "Usually packed",
  "busy-peak-hours": "Busy at peak hours",
  moderate: "Moderate",
  "usually-empty": "Usually quiet",
};

export function logoUrl(domain: string, size = 64) {
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=${size}`;
}
