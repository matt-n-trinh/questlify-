"use client";

import { useEffect, useState } from "react";
import { ChevronDown, ExternalLink, Navigation, RefreshCw, Search } from "lucide-react";
import { ROOMS_BY_BUILDING } from "@/data/places";
import {
  BUILDING_BY_CODE,
  buildingText,
  campusTime,
  clock,
  matchesText,
  TEACHING,
} from "@/lib/discovery";
import { shiftDay, slots } from "@/lib/availability";
import { useGame } from "@/store/game";
import type { RoomAvailability } from "@/app/api/rooms/route";
import { PanelHeader, SegmentedControl } from "../ui";
import { libraryScope } from "@/lib/reportTargets";
import { Pulse } from "../Pulse";

type Grid = { rooms: RoomAvailability[]; updatedAt: string; date: string };
const calendarLabel = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Vancouver", weekday: "short", month: "short", day: "numeric",
});
const codes = Object.keys(ROOMS_BY_BUILDING);
const official = [
  ["Sauder", "https://booking.sauder.ubc.ca/"],
  ["AMS Nest", "https://amsubc.libcal.com/"],
  ["Allard", "https://law.library.ubc.ca/?p=3819"],
  ["Asian Library", "https://asian.library.ubc.ca/room-booking"],
] as const;

function useClock() {
  const [now, setNow] = useState(() => campusTime());
  useEffect(() => {
    const id = setInterval(() => setNow(campusTime()), 30000);
    return () => clearInterval(id);
  }, []);
  return now;
}

function useGrids(day: string, enabled: boolean) {
  const [grids, setGrids] = useState<Record<string, Grid | null>>({});
  const [nonce, refresh] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    const ctrl = new AbortController();
    function load() {
      for (const code of codes) {
        fetch("/api/rooms?building=" + code + "&date=" + day, { signal: ctrl.signal })
          .then(async (r) => {
            if (!r.ok) throw Error();
            const data: Grid = await r.json();
            if (data.date !== day || !Array.isArray(data.rooms)) throw Error();
            if (!ctrl.signal.aborted) setGrids((old) => ({ ...old, [code]: data }));
          })
          .catch(() => {
            if (!ctrl.signal.aborted) setGrids((old) => ({ ...old, [code]: null }));
          });
      }
    }
    load();
    const timer = setInterval(load, 120000);
    return () => {
      clearInterval(timer);
      ctrl.abort();
    };
  }, [day, nonce, enabled]);
  return {
    grids,
    retry: () => {
      setGrids({});
      refresh((n) => n + 1);
    },
  };
}

function Directions({ code }: { code: string }) {
  const building = BUILDING_BY_CODE.get(code);
  if (!building) return null;
  return (
    <button className="q-link" onClick={() => useGame.getState().openDirections(building.id)}>
      <Navigation size={13} /> Directions
    </button>
  );
}

export function RoomsPanel() {
  const query = useGame((s) => s.roomQuery);
  const [selection, choose] = useState<{ query: string; mode: string } | null>(null);
  const mode =
    selection?.query === query
      ? selection.mode
      : query &&
        TEACHING.some((r) => matchesText(buildingText(r.code) + " " + r.room, query)) &&
        !codes.some((c) => matchesText(buildingText(c), query))
      ? "class"
      : "library";
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [duration, setDuration] = useState(0);
  const [size, setSize] = useState(1);
  const [available, setAvailable] = useState(false);
  const [feature, setFeature] = useState("");
  const now = useClock();
  const day = date && date >= now.date ? date : now.date;
  const start = time ? Number(time) : day === now.date ? now.minute : 540;
  const past = day === now.date && start < now.minute;
  const library = mode === "library";
  const { grids, retry } = useGrids(day, library);
  const search = query.replace(/\brooms?\b/gi, "").trim();
  const rows = codes
    .flatMap((code) => {
      const grid = grids[code];
      const current = grid?.date === day ? grid : undefined;
      return ROOMS_BY_BUILDING[code]
        .filter(
          (r) =>
            r.capacity >= size && matchesText([buildingText(code), r.library, r.name, r.group].join(" "), search)
        )
        .map((room) => {
          const live = current?.rooms.find((r) => r.id === room.id);
          const ranges = live && !past ? slots(live, day, start, duration) : [];
          const free = ranges[0]?.a <= start;
          const soon = ranges[0];
          const status = !live
            ? grid === null
              ? "Check UBC"
              : "Checking…"
            : free
            ? "Free until " + clock(soon.b)
            : soon
            ? "Next " + clock(soon.a)
            : "No matching slot";
          return { code, room, free, ranges, status, updated: current?.updatedAt };
        });
    })
    .filter((r) => !available || r.free)
    .sort(
      (a, b) => Number(b.free) - Number(a.free) || (a.ranges[0]?.a ?? Infinity) - (b.ranges[0]?.a ?? Infinity)
    );

  const teaching = TEACHING.filter(
    (r) =>
      r.capacity >= size &&
      (!feature || r.features.includes(feature)) &&
      matchesText([buildingText(r.code), r.room, ...r.features].join(" "), search)
  );
  const links = official.filter(
    ([label]) =>
      !search ||
      matchesText(label, search) ||
      { Sauder: /^(angu|ha|dlam)$/i, "AMS Nest": /^nest$/i, Allard: /^alrd$/i, "Asian Library": /^acen$/i }[
        label
      ].test(search)
  );
  const counts: Record<string, number> = {};
  if (library) {
    for (const row of rows) {
      counts[row.code] = (counts[row.code] ?? 0) + Number(row.free);
    }
    for (const [label] of links) {
      const code = { Sauder: "DLAM", "AMS Nest": "NEST", Allard: "ALRD", "Asian Library": "ACEN" }[label];
      counts[code] = 0;
    }
  } else {
    for (const r of teaching) counts[r.code] = 0;
  }
  const pinKey = JSON.stringify(counts);
  useEffect(() => {
    useGame.setState({ roomPins: JSON.parse(pinKey) });
  }, [pinKey]);

  return (
    <div className="pb-8">
      <PanelHeader title="Find a room" subtitle="UBC Vancouver · Pacific time" />
      <div className="space-y-3 px-4">
        <SegmentedControl
          value={mode}
          onChange={(value) => choose({ query, mode: value })}
          className="w-full"
          options={[
            { label: "Bookable", value: "library" },
            { label: "Classrooms", value: "class" },
          ]}
        />
        <div className="relative">
          <Search size={16} className="absolute left-3 top-3 text-muted" />
          <input
            className="q-field pl-9!"
            aria-label="Building or room"
            type="search"
            placeholder="Building or room number"
            value={query}
            onChange={(e) => {
              choose({ query: e.target.value, mode });
              useGame.setState({ roomQuery: e.target.value });
            }}
          />
        </div>
        {library && (
          <div className="grid grid-cols-[1.25fr_1fr] gap-2">
            <label className="q-label">
              Date
              <select className="q-field" value={day} onChange={e => setDate(e.target.value)}>
                {Array.from({length: 15}, (_, i) => {
                  const value = shiftDay(now.date, i);
                  const label = i === 0 ? "Today" : i === 1 ? "Tomorrow" : calendarLabel.format(new Date(value + "T12:00Z"));
                  return <option key={value} value={value}>{label}</option>;
                })}
              </select>
            </label>
            <label className="q-label">
              Start
              <select className="q-field" value={time} onChange={e => setTime(e.target.value)}>
                <option value="">{day === now.date ? "Now" : "9:00 am"}</option>
                {Array.from({length:96}, (_, i) => i * 15)
                  .filter(t => (day !== now.date || t >= now.minute || time === String(t)) && (day === now.date || t !== 540 || time === "540"))
                  .map(t => <option value={t} key={t}>{clock(t)}</option>)}
              </select>
            </label>
          </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          <label className="q-label">
            Group size
            <select className="q-field" value={size} onChange={(e) => setSize(+e.target.value)}>
              {[1, 2, 4, 6, 8, 10, 12, 20, 40, 80].map((n) => (
                <option key={n} value={n}>
                  {n === 1 ? "Any size" : n + "+ seats"}
                </option>
              ))}
            </select>
          </label>
          {library ? (
            <label className="q-label">
              Length
              <select className="q-field" value={duration} onChange={(e) => setDuration(+e.target.value)}>
                {[0, 15, 30, 60, 90, 120, 180].map((n) => (
                  <option key={n} value={n}>
                    {n ? n + " min" : "Any length"}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <label className="q-label">
              Equipment
              <select className="q-field" value={feature} onChange={(e) => setFeature(e.target.value)}>
                <option value="">Any</option>
                {["Whiteboard", "AC Power", "Projector", "Wheelchair Accessible"].map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
            </label>
          )}
        </div>
        {library ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button className="q-chip" aria-pressed={available} onClick={() => setAvailable(!available)}>
                {!time && day === now.date ? "Free now" : "Free at " + clock(start)}
              </button>
              <button
                className="q-link"
                onClick={() => {
                  setDate("");
                  setTime("");
                }}
              >
                Now
              </button>
              <button aria-label="Refresh" className="q-link" onClick={retry}>
                <RefreshCw size={15} />
              </button>
            </div>
            {links.length > 0 && (
              <div className="flex flex-wrap gap-x-4 gap-y-2">
                {links.map(([label, url]) => (
                  <a className="q-link" href={url} key={label} target="_blank" rel="noreferrer">
                    {label} <ExternalLink size={12} />
                  </a>
                ))}
              </div>
            )}
            {past ? (
              <p className="q-note">Choose a later time or tap Now.</p>
            ) : (
              <>
                {codes.some((c) => grids[c] === null) && (
                  <p role="status" className="q-note">
                    Some schedules are unavailable. Refresh or check UBC directly.
                  </p>
                )}
                <p className="q-note" aria-live="polite">
                  {codes.some((c) => grids[c] !== null && grids[c]?.date !== day)
                    ? "Checking UBC Library…"
                    : rows.length
                    ? rows.length + (rows.length === 1 ? " room" : " rooms") + " · Select for times"
                    : "No matching library rooms. Try fewer seats or a different time."}
                </p>
                {rows.map(({ code, room, status, free, ranges, updated }) => (
                  <details className="q-card group" key={room.id}>
                    <summary className="flex cursor-pointer list-none items-center gap-2">
                      <span className="min-w-0 flex-1">
                        <strong className="block text-sm">
                          {code === "IBLC" ? "IKB" : code === "KLIB" ? "Koerner" : "Woodward"} {room.name}
                        </strong>
                        <span className="q-note">{room.capacity} seats</span>
                      </span>
                      <span className={free ? "text-xs font-semibold text-success" : "q-note"}>{status}</span>
                      <ChevronDown className="group-open:rotate-180" size={14} />
                    </summary>
                    <div className="mt-3 space-y-3">
                      {room.photo && (
                        <img
                          loading="lazy"
                          src={room.photo}
                          alt={room.library + " " + room.name}
                          className="max-h-36 w-full rounded-xl object-cover"
                        />
                      )}
                      <p className="q-note">
                        {room.group} {updated && "· Checked " + clock(campusTime(new Date(updated)).minute)}
                      </p>
                      {ranges.length > 0 && (
                        <>
                          <div className="relative h-2 rounded-full bg-surface-2">
                            {ranges.map((r) => (
                              <span
                                key={r.a}
                                className="absolute h-full rounded-full bg-success"
                                style={{ left: r.a / 14.4 + "%", width: (r.b - r.a) / 14.4 + "%" }}
                              />
                            ))}
                          </div>
                          <div className="flex justify-between text-[10px] text-muted">
                            <span>12 am</span>
                            <span>Noon</span>
                            <span>12 am</span>
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {ranges.map((r) => (
                              <button
                                key={r.a}
                                className="q-chip"
                                onClick={() => {
                                  if (r.a > start) setTime(String(r.a));
                                }}
                              >
                                {r.label}
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                      <div className="flex justify-between">
                        <Directions code={code} />
                        <a className="q-link" href={room.bookUrl} target="_blank" rel="noreferrer">
                          Book at UBC <ExternalLink size={13} />
                        </a>
                      </div>
                      <Pulse scope={libraryScope(code, room.name)} />
                    </div>
                  </details>
                ))}
              </>
            )}
          </>
        ) : (
          <>
            <p className="q-note">
              {teaching.length} {teaching.length === 1 ? "classroom" : "classrooms"} · Student reports expire in 45
              min. Scheduled classes have priority.
            </p>
            {teaching.map((r) => (
              <details key={r.url} className="q-card group">
                <summary className="flex cursor-pointer list-none items-center gap-2">
                  <span className="min-w-0 flex-1">
                    <strong className="text-sm">
                      {r.code} {r.room} · {r.capacity} seats
                    </strong>
                    <span className="q-note block truncate">
                      {BUILDING_BY_CODE.get(r.code)?.name} · Floor {r.floor}
                    </span>
                    <Pulse scope={r.code + ":room:" + r.room} compact />
                  </span>
                  <ChevronDown size={14} className="group-open:rotate-180" />
                </summary>
                <div className="mt-3 space-y-3">
                  <p className="q-note">{r.features.join(" · ")}</p>
                  <Pulse scope={r.code + ":room:" + r.room} />
                  <div className="flex justify-between">
                    <Directions code={r.code} />
                    <a className="q-link" href={r.url} target="_blank" rel="noreferrer">
                      UBC room details <ExternalLink size={13} />
                    </a>
                  </div>
                </div>
              </details>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
