import rooms from "@/data/rooms.json";
import type { Room } from "@/lib/types";

/**
 * GET /api/rooms?building=IBLC[&date=YYYY-MM-DD]
 *
 * Live availability for bookable UBC Library rooms (IKB, Music/Art/Architecture,
 * Koerner, Research Commons, Woodward), read from the library's public LibCal
 * booking grid. Results are cached for 90 s per building/date (in memory and at
 * the CDN) so we never hammer the library's system.
 */

const LIBCAL = "https://libcal.library.ubc.ca";
const ROOMS = rooms as Record<string, Room[]>;
const TTL_MS = 90_000;

interface Slot {
  start: string;
  end: string;
  itemId: number;
  className?: string | null;
}

export interface RoomAvailability {
  id: number;
  name: string;
  library: string;
  capacity: number;
  photo: string | null;
  bookUrl: string;
  /** Free 15-minute slots merged into ranges, local Vancouver time "YYYY-MM-DD HH:MM:SS" */
  free: { start: string; end: string }[];
  freeNow: boolean;
  /** When the room becomes free next (if busy now) or busy next (if free now) */
  nextChange: string | null;
}

const cache = new Map<string, { at: number; body: unknown }>();

function vancouverNow() {
  // "YYYY-MM-DD HH:MM:SS" in America/Vancouver, matching LibCal's format
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Vancouver",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
  }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")} ${get("hour") === "24" ? "00" : get("hour")}:${get("minute")}:${get("second")}`;
}

function addDays(date: string, n: number) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

async function fetchGrid(lid: number, date: string): Promise<Slot[]> {
  const body = new URLSearchParams({
    lid: String(lid), gid: "0", eid: "-1", seat: "0", seatId: "0", zone: "0",
    start: date, end: addDays(date, 1), pageIndex: "0", pageSize: "50",
  });
  const res = await fetch(`${LIBCAL}/spaces/availability/grid`, {
    method: "POST",
    body,
    headers: {
      "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
      "X-Requested-With": "XMLHttpRequest",
      Referer: `${LIBCAL}/spaces?lid=${lid}`,
      "User-Agent": "UBC-Quest student study app (room availability)",
    },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`LibCal ${res.status}`);
  const json = (await res.json()) as { slots?: Slot[] };
  return json.slots ?? [];
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const building = (url.searchParams.get("building") ?? "").toUpperCase();
  const list = ROOMS[building];
  if (!list) return Response.json({ error: "No bookable library rooms in this building" }, { status: 404 });

  const now = vancouverNow();
  const today = now.slice(0, 10);
  const dateParam = url.searchParams.get("date");
  const date = dateParam ?? today;
  // only real calendar dates from today up to 14 days ahead (LibCal's booking window)
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T12:00:00Z`) : null;
  if (!parsed || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date || date < today || date > addDays(today, 14)) {
    return Response.json({ error: "date must be YYYY-MM-DD, today to 14 days ahead" }, { status: 400 });
  }

  const key = `${building}:${date}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) {
    return Response.json(hit.body, { headers: { "Cache-Control": "public, s-maxage=90, stale-while-revalidate=120" } });
  }

  const lids = [...new Set(list.map((r) => r.lid))];
  let slots: Slot[] = [];
  try {
    const all = await Promise.all(lids.map((lid) => fetchGrid(lid, date)));
    slots = all.flat();
  } catch (e) {
    console.error("LibCal fetch failed", building, date, e);
    return Response.json(
      { error: "UBC Library booking system is not responding right now." },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }

  const byRoom = new Map<number, Slot[]>();
  for (const s of slots) {
    if (!byRoom.has(s.itemId)) byRoom.set(s.itemId, []);
    byRoom.get(s.itemId)!.push(s);
  }

  const result: RoomAvailability[] = list.map((r) => {
    const own = (byRoom.get(r.id) ?? []).filter((s) => s.start.slice(0, 10) === date).sort((a, b) => a.start.localeCompare(b.start));
    // A slot with no className is bookable; "s-lc-eq-checkout" = booked, "s-lc-eq-r-unavailable" = closed.
    const free: { start: string; end: string }[] = [];
    for (const s of own) {
      if (s.className) continue;
      const last = free[free.length - 1];
      if (last && last.end === s.start) last.end = s.end;
      else free.push({ start: s.start, end: s.end });
    }
    const freeNow = date === today && free.some((f) => f.start <= now && now < f.end);
    let nextChange: string | null = null;
    if (date === today) {
      if (freeNow) nextChange = free.find((f) => f.start <= now && now < f.end)?.end ?? null;
      else nextChange = free.find((f) => f.start > now)?.start ?? null;
    }
    return {
      id: r.id, name: r.name, library: r.library, capacity: r.capacity, photo: r.photo ?? null, bookUrl: r.bookUrl,
      free, freeNow, nextChange,
    };
  });

  const body = { building, date, now, updatedAt: new Date().toISOString(), rooms: result };
  // keep the cache small: drop expired entries
  for (const [k, v] of cache) if (Date.now() - v.at > TTL_MS) cache.delete(k);
  if (cache.size > 200) cache.clear();
  cache.set(key, { at: Date.now(), body });
  return Response.json(body, { headers: { "Cache-Control": "public, s-maxage=90, stale-while-revalidate=120" } });
}
