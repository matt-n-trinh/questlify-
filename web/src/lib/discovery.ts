import { PLACES, ROOMS_BY_BUILDING } from "@/data/places";
import classrooms from "@/data/classrooms.json";
import type { Place } from "./types";

export const BUILDINGS = PLACES.filter((p) => p.type === "building");
export const TEACHING = classrooms;
export const BUILDING_BY_CODE = new Map(BUILDINGS.map((p) => [p.buildingCode, p]));
const aliases: Record<string, string> = {
  ANGU: "HA Sauder",
  DLAM: "Sauder CLC",
  IBLC: "IKB IKBLC Barber",
  KLIB: "Koerner research commons",
  WLIB: "Woodward",
  NEST: "AMS",
  BUCH: "Buchanan",
  AUDX: "Auditorium Annex",
};

const localTime = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Vancouver",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
export function campusTime(now = new Date()) {
  const [date, time] = localTime.format(now).split(" ");
  return { date, time, day: new Date(date + "T12:00Z").getUTCDay(), minute: minutes(time) };
}
export function minutes(time: string) {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}
export function clock(value: number) {
  const h = Math.floor(value / 60) % 24;
  return (h % 12 || 12) + ":" + String(value % 60).padStart(2, "0") + (h < 12 ? " am" : " pm");
}
const days: Record<string, number> = {
  sun: 0,
  su: 0,
  m: 1,
  mon: 1,
  tu: 2,
  tue: 2,
  w: 3,
  wed: 3,
  th: 4,
  thu: 4,
  f: 5,
  fri: 5,
  sa: 6,
  sat: 6,
};

function serviceTimes(place: Place, day: number) {
  for (const part of (place.hours ?? "").toLowerCase().split(";")) {
    const split = part.indexOf(":");
    if (split < 0) continue;
    const range = part.slice(0, split).replaceAll(" ", "");
    const [start, end = start] = range.split("-").map((d) => days[d]);
    if (range !== "daily" && !((day - start + 7) % 7 <= (end - start + 7) % 7)) continue;
    const hours = part.slice(split + 1).trim();
    if (hours === "closed") return [];
    const intervals: number[][] = [];
    for (const segment of hours.split(",")) {
      const result = segment
        .trim()
        .match(/^(\d{1,2})(?::(\d\d))?\s*(am|pm)?\s*-\s*(\d{1,2})(?::(\d\d))?\s*(am|pm)$/);
      if (!result) return null;
      const [, h, m, period, h2, m2, period2] = result;
      const toMin = (hour: string, min: string, suffix: string) =>
        (Number(hour) % 12) * 60 + Number(min ?? 0) + (suffix === "pm" ? 720 : 0);
      const a = toMin(h, m, period || period2);
      const b = toMin(h2, m2, period2);
      intervals.push([a, b <= a ? b + 1440 : b]);
    }
    return intervals;
  }
  return null;
}

export function hoursAt(place: Place, now: ReturnType<typeof campusTime>) {
  if (place.open24h || place.hours === "24hrs") return { open: true, label: "Open 24 hours" };
  const today = serviceTimes(place, now.day);
  const yesterday = serviceTimes(place, (now.day + 6) % 7);
  const end =
    today?.find(([a, b]) => now.minute >= a && now.minute < b)?.[1] ??
    (yesterday?.find(([, b]) => b > 1440 + now.minute)?.[1] ?? 0) - 1440;
  if (end > 0)
    return { open: true, label: (end - now.minute <= 45 ? "Closing soon · " : "Open until ") + clock(end) };
  if (!today) return null;
  const next = today.find(([a]) => a > now.minute);
  return { open: false, label: next ? "Opens " + clock(next[0]) : "Closed" };
}

const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
export function matchesText(text: string, query: string) {
  const haystack = normalize(text);
  const tokens = haystack.split(" ");
  return normalize(query)
    .split(" ")
    .every((word) => {
      if (/^\d/.test(word)) return tokens.some((token) => token.startsWith(word));
      if (word.length === 2) return tokens.some((token) => token.startsWith(word));
      return haystack.includes(word);
    });
}
export function buildingText(code: string) {
  return [code, aliases[code], BUILDING_BY_CODE.get(code)?.name].join(" ");
}
const index = new Map(
  PLACES.map((p) => {
    const code = p.buildingCode ?? "";
    const roomNames =
      p.type === "building"
        ? [
            ...TEACHING.filter((r) => r.code === code).map((r) => r.room),
            ...(ROOMS_BY_BUILDING[code] ?? []).map((r) => r.name),
          ]
        : [];
    return [
      p.id,
      [
        p.name,
        p.building,
        buildingText(code),
        p.type,
        p.noise,
        p.kind,
        p.wifi && "wifi",
        p.outlets && !["none", "unknown"].includes(p.outlets) && "outlets",
        p.tags.join(" "),
        p.bestFor?.join(" "),
        roomNames.length ? "room " + roomNames.join(" ") : "",
      ]
        .filter(Boolean)
        .join(" "),
    ];
  })
);
export function matchesPlace(p: Place, query: string) {
  return !query || matchesText(index.get(p.id) ?? p.name, query);
}
