import raw from "./places.json";
import roomsRaw from "./rooms.json";
import type { Place, PlaceKind, Room } from "@/lib/types";

/** Study spots (researched) + cafés & food (official UBC open data). Built by scripts/build-data.py */
export const PLACES: Place[] = raw as Place[];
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
