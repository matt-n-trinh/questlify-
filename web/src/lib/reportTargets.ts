import { PLACES, ROOMS_BY_BUILDING } from "@/data/places";
import { BUILDINGS, buildingText, matchesText, TEACHING } from "./discovery";
import { distanceMeters } from "./geo";
import type { LatLng } from "./types";

export type Target = {
  scope: string;
  code: string;
  title: string;
  detail: string;
  search: string;
};

const short: Record<string, string> = {
  IBLC: "IKB",
  ANGU: "Sauder · Henry Angus",
  DLAM: "Sauder · David Lam",
  NEST: "The Nest",
  KLIB: "Koerner Library",
  WLIB: "Woodward Library",
};
const study = PLACES.filter((p) => p.kind === "study" && p.type !== "building");
const popular = new Set([
  ...study.map((p) => p.buildingCode),
  ...Object.keys(ROOMS_BY_BUILDING),
  ...TEACHING.map((r) => r.code),
]);
const buildings = BUILDINGS.filter((b) => b.buildingCode && !b.summary?.includes("Construction listed"))
  .map((b) => {
    const code = b.buildingCode!;
    return {
      code,
      scope: code,
      title: short[code] ?? b.name,
      detail: short[code] ? b.name : b.building ?? code,
      search: buildingText(code) + " " + (b.building ?? ""),
      lat: b.lat,
      lng: b.lng,
    };
  })
  .sort((a, b) => Number(popular.has(b.code)) - Number(popular.has(a.code)) || a.title.localeCompare(b.title));

export const byBuilding = new Map(buildings.map((b) => [b.code, b]));
export function libraryScope(code: string, name: string) {
  return code + ":room:" + name.split(" · ")[0];
}
export const specific: Target[] = [
  ...study.map((p) => ({
    code: p.buildingCode!,
    name: p.name,
    scope: p.buildingCode + ":space:" + p.id,
    kind: "Study space",
  })),
  ...TEACHING.map((r) => ({
    code: r.code,
    name: "Room " + r.room,
    scope: r.code + ":room:" + r.room,
    kind: "Classroom",
  })),
  ...Object.entries(ROOMS_BY_BUILDING).flatMap(([code, rooms]) =>
    rooms.map((r) => ({
      code,
      name: "Room " + r.name,
      scope: libraryScope(code, r.name),
      kind: "Library room",
    }))
  ),
].map(({ code, name, scope, kind }) => {
  const parent = byBuilding.get(code)?.title ?? code;
  return { code, scope, title: name, detail: parent + " · " + kind, search: buildingText(code) + " " + name };
});

export function findTargets(input: string, location: LatLng | null) {
  const q = input.trim().replace(/\b(IKB|HA|IBLC|ANGU|BUCH|KLIB|WLIB)(?=\d)/gi, "$1 ");
  if (q)
    return [
      ...buildings
        .filter((b) => matchesText(b.search, q))
        .sort((a, b) => Number(b.code === "ANGU") - Number(a.code === "ANGU")),
      ...specific.filter((t) => matchesText(t.search, q)),
    ];
  const choices = buildings.filter((b) => popular.has(b.code));
  if (location)
    return choices
      .map((b) => ({ ...b, distance: distanceMeters(location, b) }))
      .sort((a, b) => a.distance - b.distance);
  return [
    ...new Set(
      ["IBLC", "ANGU", "DLAM", "KLIB", "NEST", "WLIB"]
        .map((code) => byBuilding.get(code)!)
        .filter(Boolean)
        .concat(choices)
    ),
  ];
}

export function nearestStudy(location: LatLng & { accuracy: number }) {
  if (!(location.accuracy <= 100)) return null;
  const nearest = findTargets("", location)[0];
  return nearest && "distance" in nearest && typeof nearest.distance === "number" && nearest.distance <= 110
    ? nearest
    : null;
}
