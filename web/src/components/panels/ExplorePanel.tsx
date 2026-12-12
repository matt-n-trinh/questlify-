"use client";

import { campusTime, hoursAt, matchesPlace, TEACHING } from "@/lib/discovery";
import { Pulse } from "../Pulse";
import { byBuilding } from "@/lib/reportTargets";
import { PlaceExtras, SavedButton, Shelf } from "../PlaceExtras";
import clsx from "clsx";
import { useEffect, useMemo, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import {
  ArrowLeft, Search, X, Navigation, LogIn, LogOut, ThumbsUp, ThumbsDown, Volume2, Users, Plug, Wifi,
  Armchair, Utensils, Clock, Lock, ExternalLink, CalendarDays, BookOpen, Coffee, Info, DoorOpen, RefreshCw,
  CheckCircle2, Star,
} from "lucide-react";
import { PLACES, PLACE_BY_ID, KIND_META, NOISE_LABEL, CROWD_LABEL, ROOMS_BY_BUILDING, logoUrl } from "@/data/places";
import { getEvents, eventStatus } from "@/data/events";
import { QUESTS } from "@/data/quests";
import { useGame } from "@/store/game";
import { distanceMeters, formatDistance, walkMinutes } from "@/lib/geo";
import { PIN_GROUP_BY_KEY } from "@/lib/pins";
import { XP, formatMinutes } from "@/lib/game";
import type { Place, PlaceKind } from "@/lib/types";
import type { RoomAvailability } from "@/app/api/rooms/route";
import { Button, EmptyState, PanelHeader, Pill, SectionTitle } from "@/components/ui";
import { useIsDesktop } from "@/lib/useMedia";
import { buildingBadge } from "@/lib/badges";
import { DirectionsPanel } from "./DirectionsPanel";
import { START_POINTS } from "@/lib/directions";
import { CAMPUS_BOUNDS } from "@/lib/geo";

function onCampus(p: { lat: number; lng: number }) {
  const [w, s, e, n] = CAMPUS_BOUNDS;
  return p.lng >= w && p.lng <= e && p.lat >= s && p.lat <= n;
}

export function ExplorePanel() {
  const selectedId = useGame((s) => s.selectedPlaceId);
  const group = useGame((s) => s.selectedGroup);
  const route = useGame((s) => s.route);
  if (route && PLACE_BY_ID[route.destId]) return <DirectionsPanel key={route.destId} route={route} />;
  if (selectedId && PLACE_BY_ID[selectedId]) return <PlaceDetail key={selectedId} place={PLACE_BY_ID[selectedId]} />;
  if (group && group.ids.length) return <GroupView key={group.key} groupKey={group.key} ids={group.ids} />;
  return <PlaceList />;
}

/* ---------------------------------------------------------------- helpers */

function KindIcon({ kind, className }: { kind: PlaceKind; className?: string }) {
  const Icon = kind === "study" ? BookOpen : kind === "cafe" ? Coffee : Utensils;
  return <Icon className={className} />;
}

function PlaceAvatar({ place, size = 40 }: { place: Place; size?: number }) {
  const [broken, setBroken] = useState(false);
  const meta = KIND_META[place.kind];
  const badge = place.kind === "study" ? buildingBadge(place.buildingCode) : null;
  if (badge) {
    return (
      <span
        className="grid shrink-0 place-items-center rounded-xl border-2 font-extrabold leading-none tracking-wide"
        style={{ width: size, height: size, background: badge.bg, color: badge.fg, borderColor: badge.border ?? badge.bg, fontSize: Math.max(8, size / (badge.text.length > 4 ? 5.2 : 3.8)) }}
      >
        {badge.text}
      </span>
    );
  }
  if (place.logoDomain && !broken) {
    return (
      <span className="grid shrink-0 place-items-center overflow-hidden rounded-xl border border-line bg-white" style={{ width: size, height: size }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={logoUrl(place.logoDomain, 64)}
          alt=""
          width={size - 12}
          height={size - 12}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setBroken(true)}
          className="object-contain"
        />
      </span>
    );
  }
  return (
    <span className="grid shrink-0 place-items-center rounded-xl text-white" style={{ width: size, height: size, background: meta.color }}>
      <KindIcon kind={place.kind} className="size-[45%]" />
    </span>
  );
}

function placeMeta(p: Place) {
  if (p.kind !== "study") return p.building ?? (p.kind === "cafe" ? "Café" : "Food");
  return [p.floor ? `Floor ${p.floor}` : null, p.noise ? NOISE_LABEL[p.noise] ?? p.noise : null, p.crowd ? CROWD_LABEL[p.crowd] : null]
    .filter(Boolean)
    .join(" · ");
}

/** "2026-11-30 16:30:00" -> "4:30 pm" */
function fmtSlot(s: string) {
  const [h, m] = s.slice(11, 16).split(":").map(Number);
  const hh = ((h + 11) % 12) + 1;
  return `${hh}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`;
}
function slotMinutes(s: string) {
  const [h, m] = s.slice(11, 16).split(":").map(Number);
  return h * 60 + m;
}

function useNow(ms = 30_000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

/* ---------------------------------------------------------------- list */

const FILTERS: { id: PlaceKind | "all"; label: string }[] = [
  { id: "all", label: "All" },
  { id: "study", label: "Study" },
  { id: "cafe", label: "Coffee" },
  { id: "food", label: "Food" },
];

function PlaceList() {
  const { kindFilter, search, userLocation, visited } = useGame(
    useShallow((s) => ({ kindFilter: s.kindFilter, search: s.search, userLocation: s.userLocation, visited: s.visited })),
  );
  const setSearch = useGame((s) => s.setSearch);
  const setOnlyKind = useGame((s) => s.setOnlyKind);
  const selectPlace = useGame((s) => s.selectPlace);
  const selectGroup = useGame((s) => s.selectGroup);
  const isDesktop = useIsDesktop();
  const now = useNow();
  const openOnly = useGame(s => s.openOnly);
  const [quiet, setQuiet] = useState(false);
  const [rooms, setRooms] = useState(false);

  const active: PlaceKind | "all" =
    kindFilter.study && kindFilter.cafe && kindFilter.food ? "all" : kindFilter.study ? "study" : kindFilter.cafe ? "cafe" : "food";

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    return PLACES.filter((p) => kindFilter[p.kind])
      .filter(p => (q || p.type !== "building") && matchesPlace(p, q))
      .filter(p => !openOnly || hoursAt(p, campusTime(now))?.open)
      .filter((p) => !quiet || p.noise === "silent" || p.noise === "quiet")
      .filter((p) => !rooms || p.bookableRooms)
      .map((p) => ({ p, d: userLocation ? distanceMeters(p, userLocation) : null }))
      .sort((a, b) => {
        if (q) {
          const rank = (p: Place) => p.name.toLowerCase() === q || p.buildingCode?.toLowerCase() === q ? 0 :
            p.name.toLowerCase().includes(q) ? 1 : 2;
          const delta = rank(a.p) - rank(b.p);
          if (delta) return delta;
        }
        if (a.d !== null && b.d !== null) return a.d - b.d;
        // study spots first, best-documented first, then alphabetical
        const k = (x: Place) => (x.kind === "study" ? 0 : 1);
        const c = (x: Place) => (x.confidence === "sourced" ? 0 : x.confidence === "partial" ? 1 : 2);
        return k(a.p) - k(b.p) || c(a.p) - c(b.p) || a.p.name.localeCompare(b.p.name);
      });
  }, [search, kindFilter, userLocation, quiet, rooms, openOnly, now]);

  return (
    <div className="pb-6">
      <PanelHeader
        title="Explore campus"
        subtitle={`${PLACES.filter((p) => p.kind === "study" && p.type !== "building").length} study spots · ${PLACES.filter((p) => p.kind !== "study").length} places to eat`}
      />
      <div className="space-y-3 px-4">
        {/* search (phones use the top search bar) */}
        {isDesktop && <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <input
            id="place-search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search rooms, food, buildings…  ( / )"
            className="h-10 w-full rounded-xl border border-line bg-surface-2 pl-9 pr-9 text-sm outline-none placeholder:text-muted focus:border-accent/50 focus:bg-surface-solid"
          />
          {search && (
            <button onClick={() => setSearch("")} className="absolute right-2 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-lg text-muted hover:bg-surface-2" aria-label="Clear search">
              <X className="size-4" />
            </button>
          )}
        </div>}

        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              onClick={() => setOnlyKind(f.id === "all" ? null : f.id)}
              className={clsx(
                "h-8 shrink-0 rounded-full px-3.5 text-[13px] font-medium transition",
                active === f.id ? "bg-fg text-bg" : "bg-surface-2 text-muted hover:text-fg",
              )}
            >
              {f.label}
            </button>
          ))}
          <span className="mx-1 w-px shrink-0 bg-line" />
          <button className="q-chip shrink-0" aria-pressed={openOnly} onClick={() => useGame.getState().setOpenOnly(!openOnly)}>Open now</button>
          <button
            onClick={() => setQuiet((v) => !v)}
            className={clsx("h-8 shrink-0 rounded-full px-3.5 text-[13px] font-medium transition", quiet ? "bg-accent text-white" : "bg-surface-2 text-muted hover:text-fg")}
          >
            Quiet
          </button>
          <button
            onClick={() => setRooms((v) => !v)}
            className={clsx("h-8 shrink-0 rounded-full px-3.5 text-[13px] font-medium transition", rooms ? "bg-accent text-white" : "bg-surface-2 text-muted hover:text-fg")}
          >
            Bookable rooms
          </button>
        </div>

        {(active === "food" || active === "cafe") && <div className="flex flex-wrap gap-2">
          {["Flex Dollars","5% off","Plant-based","Pizza","Bubble tea"].map(tag =>
            <button className="q-chip" key={tag} aria-pressed={search === tag} onClick={() => setSearch(search === tag ? "" : tag)}>{tag}</button>)}
        </div>}
        {!search && active === "all" && !quiet && !rooms && !openOnly && <Shelf/>}
        {search && list.some(({p}) => p.buildingCode && (p.bookableRooms || TEACHING.some(r => r.code === p.buildingCode))) &&
          <button className="q-link" onClick={() => useGame.getState().openRooms(search)}>Search rooms for “{search}” →</button>}
        {(active === "food" || active === "cafe") && list.length > 0 &&
          <button className="q-link" onClick={() => selectPlace(list[Math.floor(Math.random()*list.length)].p.id)}>Surprise me →</button>}
        {!search && !openOnly && active !== "cafe" && active !== "food" && !quiet && !rooms && (
          <RoomsShortcut onOpen={(code) => {
            const g = PIN_GROUP_BY_KEY[`study:${code}`];
            if (g) {
              selectGroup({ key: g.key, ids: g.places.filter(p => p.type !== "building").map((p) => p.id) });
              useGame.getState().requestFlyTo(g, 17.2);
            }
          }} />
        )}

        {!search && active === "all" && !openOnly && <QuickRoutes />}

        <div className="flex items-center justify-between pt-1 text-xs text-muted">
          <span>{list.length} {list.length === 1 ? "place" : "places"}</span>
          <span>{userLocation ? "Nearest first" : "Best documented first"}</span>
        </div>

        {list.length === 0 ? (
          <EmptyState icon={<Search className="size-5" />} title="Nothing matches" body="Try a different search or filter." />
        ) : (
          <ul className="-mx-2">
            {list.map(({ p, d }) => (
              <li key={p.id}>
                <button
                  onClick={() => selectPlace(p.id, true)}
                  className="flex w-full items-center gap-3 rounded-2xl px-2 py-2.5 text-left transition hover:bg-surface-2 active:bg-surface-2"
                >
                  <PlaceAvatar place={p} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-[14px] font-medium">{p.name}</span>
                      {visited[p.id] && <CheckCircle2 className="size-3.5 shrink-0 text-success" aria-label="Visited" />}
                      {p.hiddenGem && <Star className="size-3.5 shrink-0 fill-gold text-gold" aria-label="Hidden gem" />}
                    </div>
                    <div className="truncate text-xs text-muted">
                      {p.kind === "study" ? `${p.building ?? ""}${placeMeta(p) ? ` · ${placeMeta(p)}` : ""}` : placeMeta(p)}
                    </div>
                  </div>
                  {hoursAt(p, campusTime(now)) && <span className="max-w-24 text-right text-xs text-muted">{hoursAt(p, campusTime(now))?.label}</span>}
                  {d !== null && <span className="shrink-0 text-xs tabular-nums text-muted">{formatDistance(d)}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function RoomsShortcut({ onOpen }: { onOpen: (code: string) => void }) {
  const libs = [
    { code: "IBLC", name: "IKB", n: ROOMS_BY_BUILDING.IBLC?.length ?? 0 },
    { code: "KLIB", name: "Koerner", n: ROOMS_BY_BUILDING.KLIB?.length ?? 0 },
    { code: "WLIB", name: "Woodward", n: ROOMS_BY_BUILDING.WLIB?.length ?? 0 },
  ];
  return (
    <div className="rounded-2xl border border-line bg-surface-solid p-3">
      <div className="flex items-center gap-2 text-[13px] font-medium">
        <DoorOpen className="size-4 text-accent" /> Library group rooms · live availability
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {libs.map((l) => (
          <button
            key={l.code}
            onClick={() => onOpen(l.code)}
            className="rounded-xl bg-surface-2 px-2 py-2 text-left transition hover:bg-accent-soft"
          >
            <div className="text-[13px] font-semibold">{l.name}</div>
            <div className="text-[11px] text-muted">{l.n} rooms</div>
          </button>
        ))}
      </div>
    </div>
  );
}

/** One-tap walking directions to the nearest spot of a kind. */
function QuickRoutes() {
  const userLocation = useGame((s) => s.userLocation);
  const routeStart = useGame((s) => s.routeStart);
  const openDirections = useGame((s) => s.openDirections);
  const origin =
    userLocation && onCampus(userLocation) ? userLocation : START_POINTS.find((p) => p.id === routeStart) ?? START_POINTS[0];
  const nearest = (ok: (p: Place) => boolean) =>
    PLACES.filter(ok).reduce<Place | null>((best, p) => (!best || distanceMeters(origin, p) < distanceMeters(origin, best) ? p : best), null);
  const items = [
    { label: "Nearest quiet spot", Icon: Volume2, place: nearest((p) => p.kind === "study" && (p.noise === "silent" || p.noise === "quiet") && p.access !== "residents-only") },
    { label: "Nearest coffee", Icon: Coffee, place: nearest((p) => p.kind === "cafe") },
  ];
  return (
    <div className="grid grid-cols-2 gap-2">
      {items.map(({ label, Icon, place }) =>
        place ? (
          <button
            key={label}
            onClick={() => openDirections(place.id)}
            className="flex items-center gap-2 rounded-xl bg-surface-2 px-3 py-2.5 text-left transition hover:bg-accent-soft"
          >
            <Icon className="size-4 shrink-0 text-accent" />
            <span className="min-w-0">
              <span className="block text-[13px] font-medium leading-tight">{label}</span>
              <span className="block truncate text-[11px] text-muted">{place.name}</span>
            </span>
          </button>
        ) : null,
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- building group */

function GroupView({ groupKey, ids }: { groupKey: string; ids: string[] }) {
  const selectGroup = useGame((s) => s.selectGroup);
  const selectPlace = useGame((s) => s.selectPlace);
  const visited = useGame((s) => s.visited);
  const userLocation = useGame((s) => s.userLocation);
  const g = PIN_GROUP_BY_KEY[groupKey];
  const all = ids.map((id) => PLACE_BY_ID[id]).filter(Boolean);
  const places = all.length>1 ? all.filter(p=>p.type!=="building"):all;
  const building=g?.kind==="study" && g.buildingCode ? byBuilding.get(g.buildingCode):undefined;
  if (!g || !places.length) return null;
  const d = userLocation ? distanceMeters(g, userLocation) : null;
  const rooms = g.kind === "study" && g.buildingCode ? ROOMS_BY_BUILDING[g.buildingCode] : undefined;

  return (
    <div className="pb-6">
      <BackBar onBack={() => selectGroup(null)} label="All places" />
      <div className="px-4 pb-3 pt-1">
        <h2 className="font-display text-xl font-semibold leading-tight tracking-tight">{places.some(p => p.buildingCode !== g.buildingCode) ? "Nearby food & coffee" : building?.title ?? g.building ?? places[0].name}</h2>
        <p className="mt-1 text-[13px] text-muted">
          {places.length} {g.kind === "study" ? "study spots" : "places to eat"}
          {d !== null && ` · ${formatDistance(d)} · ${walkMinutes(d)} min walk`}
        </p>
      </div>
      {building && <div className="q-card mx-4 mb-3">
        <div className="mb-1 text-xs font-bold text-accent">Whole building</div>
        <Pulse key={building.scope} scope={building.scope} />
      </div>}
      <ul className="-mx-0 px-2">
        {places.map((p) => (
          <li key={p.id}>
            <button
              onClick={() => selectPlace(p.id, false)}
              className="flex w-full items-center gap-3 rounded-2xl px-2 py-2.5 text-left transition hover:bg-surface-2"
            >
              <PlaceAvatar place={p} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-[14px] font-medium">{p.name}</span>
                  {visited[p.id] && <CheckCircle2 className="size-3.5 shrink-0 text-success" />}
                </div>
                <div className="truncate text-xs text-muted">{p.kind === "study" ? placeMeta(p) || p.type : p.hours ?? placeMeta(p)}</div>
              </div>
            </button>
          </li>
        ))}
      </ul>
      {rooms && (
        <div className="mt-3 px-4">
          <RoomsSection buildingCode={g.buildingCode!} />
        </div>
      )}
    </div>
  );
}

function BackBar({ onBack, label }: { onBack: () => void; label: string }) {
  return (
    <div className="flex items-center gap-1 px-2 pt-2">
      <button onClick={onBack} className="flex h-9 items-center gap-1 rounded-xl px-2 text-[13px] font-medium text-muted hover:bg-surface-2 hover:text-fg">
        <ArrowLeft className="size-4" /> {label}
      </button>
    </div>
  );
}

/* ---------------------------------------------------------------- detail */

function PlaceDetail({ place: p }: { place: Place }) {
  const { activeCheckIn, visited, demoMode, claimedEvents, userLocation } = useGame(
    useShallow((s) => ({
      activeCheckIn: s.activeCheckIn,
      visited: s.visited,
      demoMode: s.demoMode,
      claimedEvents: s.claimedEvents,
      userLocation: s.userLocation,
    })),
  );
  const selectPlace = useGame((s) => s.selectPlace);
  const selectedGroup = useGame((s) => s.selectedGroup);
  const checkIn = useGame((s) => s.checkIn);
  const checkOut = useGame((s) => s.checkOut);
  const canCheckIn = useGame((s) => s.canCheckIn);
  const setPanel = useGame((s) => s.setPanel);
  const [error, setError] = useState<string | null>(null);
  const now = useNow();

  const here = activeCheckIn?.placeId === p.id;
  const allowed = canCheckIn(p.id);
  const d = userLocation ? distanceMeters(p, userLocation) : null;
  const meta = KIND_META[p.kind];
  const events = getEvents().filter((e) => e.placeId === p.id && eventStatus(e, now) !== "ended");
  const quests = QUESTS.filter((q) => q.goal.type === "visit" && q.goal.placeIds.includes(p.id));
  const rooms = p.kind === "study" && p.buildingCode ? ROOMS_BY_BUILDING[p.buildingCode] : undefined;
  const minutesHere = here && activeCheckIn ? Math.max(0, Math.round((now.getTime() - new Date(activeCheckIn.startedAt).getTime()) / 60000)) : 0;
  const openDirections = useGame((s) => s.openDirections);

  const facts: { icon: typeof Volume2; label: string; value: string }[] = [];
  if (p.kind === "study") {
    if (p.noise) facts.push({ icon: Volume2, label: "Noise", value: NOISE_LABEL[p.noise] ?? p.noise });
    if (p.crowd) facts.push({ icon: Users, label: "Crowds", value: CROWD_LABEL[p.crowd] ?? p.crowd });
    if (p.outlets && p.outlets !== "unknown") facts.push({ icon: Plug, label: "Outlets", value: p.outlets[0].toUpperCase() + p.outlets.slice(1) });
    if (p.wifi !== null && p.wifi !== undefined) facts.push({ icon: Wifi, label: "Wi-Fi", value: p.wifi ? "Yes (ubcsecure / eduroam)" : "No" });
    if (p.seating) facts.push({ icon: Armchair, label: "Seating", value: p.seating[0].toUpperCase() + p.seating.slice(1) });
    if (p.food) facts.push({ icon: Utensils, label: "Food", value: p.food === "in-building" ? "In the building" : p.food === "nearby" ? "Nearby" : "None close" });
    if (p.access && p.access !== "public") facts.push({ icon: Lock, label: "Access", value: p.access.replace("-", " ") });
  }

  return (
    <div className="pb-6">
      <BackBar onBack={() => selectPlace(null)} label={selectedGroup ? "Back" : "All places"} />

      <div className="flex items-start gap-3 px-4 pt-1">
        <SavedButton place={p} />
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-xl font-semibold leading-tight tracking-tight">{p.name}</h2>
          <p className="mt-0.5 text-[13px] text-muted">
            {[p.building, p.floor ? `Floor ${p.floor}` : null].filter(Boolean).join(" · ") || meta.label}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Pill tone="accent">{p.type === "building" ? "Building" : meta.short}</Pill>
            {visited[p.id] && <Pill tone="success"><CheckCircle2 className="size-3" /> Visited</Pill>}
            {p.hiddenGem && <Pill tone="gold"><Star className="size-3" /> Hidden gem</Pill>}
            {p.open24h && <Pill tone="xp">24 h</Pill>}
            {d !== null && <Pill><Navigation className="size-3" /> {formatDistance(d)} · {walkMinutes(d)} min</Pill>}
          </div>
        </div>
      </div>

      {/* actions */}
      <div className="mt-4 flex gap-2 px-4">
        {p.type !== "building" && (here ? (
          <Button variant="outline" className="flex-1" onClick={checkOut}>
            <LogOut className="size-4" /> Check out{minutesHere > 0 && ` · ${formatMinutes(minutesHere)}`}
          </Button>
        ) : (
          <Button
            className="flex-1"
            disabled={!allowed.ok}
            onClick={() => {
              const r = checkIn(p.id);
              setError(r.ok ? null : r.error ?? null);
            }}
          >
            <LogIn className="size-4" /> Check in · +{XP.checkIn + (visited[p.id] ? 0 : XP.newPlace)} XP
          </Button>
        ))}
        <Button variant="outline" onClick={() => openDirections(p.id)}>
          <Navigation className="size-4" /> Directions
        </Button>
      </div>
      <div className="px-4">
        {p.type !== "building" && !allowed.ok && <p className="mt-2 text-xs text-muted">{allowed.reason}</p>}
        {p.type !== "building" && allowed.ok && demoMode && !here && (d === null || (allowed.distance ?? 0) > 200) && (
          <p className="mt-2 text-xs text-muted">Demo mode is on, so you can check in from anywhere (change in Me → Settings).</p>
        )}
        {error && <p className="mt-2 text-xs text-danger">{error}</p>}
        {here && p.kind === "study" && (
          <button onClick={() => setPanel("study")} className="mt-2 text-xs font-medium text-accent hover:underline">
            Start a focus timer here → {XP.checkedInMultiplier}× XP
          </button>
        )}
      </div>

      <div className="mt-5 space-y-5 px-4">
        <PlaceExtras place={p} now={now}/>
        {p.type === "building" && PLACES.filter(v => v.type !== "building" && v.buildingCode === p.buildingCode).map(v =>
          <button key={v.id} className="q-link block! text-left" onClick={() => selectPlace(v.id)}>{v.name} →</button>)}
        {p.summary && <p className="text-[14px] leading-relaxed">{p.summary}</p>}

        {(p.pros.length > 0 || p.cons.length > 0) && (
          <div className="grid gap-3">
            {p.pros.length > 0 && (
              <div className="rounded-2xl bg-success/8 p-3.5">
                <div className="mb-1.5 flex items-center gap-1.5 text-[13px] font-semibold text-success">
                  <ThumbsUp className="size-4" /> Pros
                </div>
                <ul className="space-y-1 text-[13px] leading-snug">
                  {p.pros.map((x) => (
                    <li key={x} className="flex gap-2"><span className="mt-[7px] size-1 shrink-0 rounded-full bg-success" />{x}</li>
                  ))}
                </ul>
              </div>
            )}
            {p.cons.length > 0 && (
              <div className="rounded-2xl bg-danger/8 p-3.5">
                <div className="mb-1.5 flex items-center gap-1.5 text-[13px] font-semibold text-danger">
                  <ThumbsDown className="size-4" /> Cons
                </div>
                <ul className="space-y-1 text-[13px] leading-snug">
                  {p.cons.map((x) => (
                    <li key={x} className="flex gap-2"><span className="mt-[7px] size-1 shrink-0 rounded-full bg-danger" />{x}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {facts.length > 0 && (
          <div>
            <SectionTitle>At a glance</SectionTitle>
            <dl className="divide-y divide-line rounded-2xl border border-line bg-surface-solid">
              {facts.map((f) => (
                <div key={f.label} className="flex items-center gap-3 px-3.5 py-2.5">
                  <f.icon className="size-4 shrink-0 text-muted" />
                  <dt className="w-20 shrink-0 text-[13px] text-muted">{f.label}</dt>
                  <dd className="min-w-0 flex-1 text-[13px] font-medium capitalize">{f.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}

        {p.bestFor && p.bestFor.length > 0 && (
          <div>
            <SectionTitle>Best for</SectionTitle>
            <div className="flex flex-wrap gap-1.5">
              {p.bestFor.map((b) => (
                <span key={b} className="rounded-full bg-surface-2 px-2.5 py-1 text-xs capitalize">{b}</span>
              ))}
            </div>
          </div>
        )}

        {p.hours && (
          <div className="flex gap-2.5 rounded-2xl border border-line bg-surface-solid p-3.5 text-[13px]">
            <Clock className="mt-0.5 size-4 shrink-0 text-muted" />
            <span className="leading-snug">{p.hours}</span>
          </div>
        )}

        {rooms && p.buildingCode && <RoomsSection buildingCode={p.buildingCode} />}

        {p.bookingUrl && !rooms && <a className="q-link" href={p.bookingUrl} target="_blank" rel="noreferrer">Official booking <ExternalLink size={14}/></a>}

        {events.length > 0 && (
          <div>
            <SectionTitle>Events here</SectionTitle>
            <div className="space-y-2">
              {events.map((ev) => {
                const live = eventStatus(ev, now) === "live";
                return (
                  <div key={ev.id} className="rounded-2xl border border-line bg-surface-solid p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-[13px] font-semibold">{ev.title}</span>
                      {claimedEvents[ev.id] ? <Pill tone="success">Done</Pill> : live ? <Pill tone="gold">Live · +{ev.xp} XP</Pill> : <Pill tone="xp">+{ev.xp} XP</Pill>}
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-xs text-muted">
                      <CalendarDays className="size-3.5" />
                      {new Intl.DateTimeFormat("en-CA", { weekday: "short", hour: "numeric", minute: "2-digit" }).format(new Date(ev.start))} · {ev.host}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {quests.length > 0 && (
          <div>
            <SectionTitle>Part of a quest</SectionTitle>
            {quests.map((q) => (
              <button key={q.id} onClick={() => setPanel("quests")} className="flex w-full items-center justify-between rounded-2xl border border-line bg-surface-solid p-3.5 text-left text-[13px] hover:bg-surface-2">
                <span className="font-medium">{q.title}</span>
                <Pill tone="xp">+{q.xp} XP</Pill>
              </button>
            ))}
          </div>
        )}

        <div className="space-y-1.5 border-t border-line pt-3 text-[11px] leading-relaxed text-muted">
          {p.kind === "study" && p.confidence !== "sourced" && (
            <p className="flex gap-1.5">
              <Info className="mt-px size-3.5 shrink-0" />
              {p.confidence === "inferred"
                ? "Details for this spot are based on general info about the building and haven't been confirmed by students yet."
                : "Some details (outlets, hours, floors) are still being verified."}
            </p>
          )}
          {p.kind === "study" && p.website && (
            <a href={p.website} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-accent hover:underline">
              Website <ExternalLink className="size-3" />
            </a>
          )}
          {p.sources.length > 0 && (
            <p>
              Sources:{" "}
              {p.sources.slice(0, 4).map((s, i) => (
                <a key={s} href={s} target="_blank" rel="noreferrer" className="underline-offset-2 hover:underline">
                  [{i + 1}]{" "}
                </a>
              ))}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- rooms */

const DAY_START = 8 * 60;
const DAY_END = 24 * 60;

function RoomsSection({ buildingCode }: { buildingCode: string }) {
  const [state, setState] = useState<
    { status: "loading" } | { status: "error"; message: string } | { status: "ok"; rooms: RoomAvailability[]; now: string; updatedAt: string }
  >({ status: "loading" });
  const [nonce, setNonce] = useState(0);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    const ctrl = new AbortController();
    const poll = setInterval(() => setNonce(n => n + 1), 120000);
    fetch(`/api/rooms?building=${encodeURIComponent(buildingCode)}`, { signal: ctrl.signal })
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error ?? "Couldn't load rooms");
        setState({ status: "ok", rooms: j.rooms, now: j.now, updatedAt: j.updatedAt });
      })
      .catch((e: Error) => {
        if (e.name !== "AbortError") setState({ status: "error", message: e.message });
      });
    return () => { clearInterval(poll); ctrl.abort(); };
  }, [buildingCode, nonce]);

  const refresh = () => {
    setState({ status: "loading" });
    setNonce((n) => n + 1);
  };

  const header = (
    <SectionTitle
      right={
        <button onClick={refresh} className="flex items-center gap-1 text-[11px] font-medium text-muted hover:text-fg" aria-label="Refresh room availability">
          <RefreshCw className={clsx("size-3", state.status === "loading" && "animate-spin")} /> Refresh
        </button>
      }
    >
      <button className="q-link" onClick={() => useGame.getState().openRooms(buildingCode)}>Rooms · choose date →</button>
    </SectionTitle>
  );

  if (state.status === "loading") {
    return (
      <div>
        {header}
        <div className="space-y-2">
          {[0, 1, 2].map((i) => <div key={i} className="skeleton h-14 rounded-2xl" />)}
        </div>
      </div>
    );
  }
  if (state.status === "error") {
    return (
      <div>
        {header}
        <div className="rounded-2xl border border-line bg-surface-solid p-3.5 text-[13px]">
          <p className="font-medium">Live availability isn’t available right now.</p>
          <p className="mt-1 text-xs text-muted">{state.message}</p>
          <a href="https://libcal.library.ubc.ca/reserve" target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline">
            Open UBC Library booking <ExternalLink className="size-3" />
          </a>
        </div>
      </div>
    );
  }

  const nowMin = slotMinutes(state.now);
  const sorted = [...state.rooms].sort(
    (a, b) => Number(b.freeNow) - Number(a.freeNow) || (a.nextChange ?? "z").localeCompare(b.nextChange ?? "z") || a.name.localeCompare(b.name),
  );
  const freeNow = sorted.filter((r) => r.freeNow).length;
  const shown = showAll ? sorted : sorted.slice(0, 5);

  return (
    <div>
      {header}
      <p className="mb-2 text-[13px]">
        <span className={clsx("font-semibold", freeNow ? "text-success" : "text-muted")}>{freeNow} of {sorted.length}</span> rooms free right now
      </p>
      <ul className="space-y-2">
        {shown.map((r) => (
          <li key={r.id} className="rounded-2xl border border-line bg-surface-solid p-3">
            <div className="flex items-center justify-between gap-2">
              {r.photo && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={r.photo.startsWith("//") ? `https:${r.photo}` : r.photo}
                  alt={`Room ${r.name}`}
                  loading="lazy"
                  className="size-12 shrink-0 rounded-xl object-cover"
                  onError={(e) => (e.currentTarget.style.display = "none")}
                />
              )}
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13px] font-semibold">
                  Room {r.name} <span className="font-normal text-muted">· {r.capacity} seats</span>
                </div>
                <div className={clsx("text-xs", r.freeNow ? "text-success" : "text-muted")}>
                  {r.freeNow
                    ? r.nextChange ? `Free now until ${fmtSlot(r.nextChange)}` : "Free now"
                    : r.nextChange ? `Next free at ${fmtSlot(r.nextChange)}` : "Fully booked today"}
                  <span className="text-muted"> · {r.library}</span>
                </div>
              </div>
              <a href={r.bookUrl} target="_blank" rel="noreferrer" className="shrink-0 rounded-lg bg-accent-soft px-2.5 py-1.5 text-xs font-semibold text-accent hover:brightness-95">
                Book
              </a>
            </div>
            <Timeline free={r.free} nowMin={nowMin} />
          </li>
        ))}
      </ul>
      {sorted.length > 5 && (
        <button onClick={() => setShowAll((v) => !v)} className="mt-2 w-full rounded-xl py-2 text-xs font-medium text-muted hover:bg-surface-2">
          {showAll ? "Show fewer" : `Show all ${sorted.length} rooms`}
        </button>
      )}
      <p className="mt-2 text-[11px] text-muted">
        Live from UBC Library bookings (updated {new Date(state.updatedAt).toLocaleTimeString("en-CA", { hour: "numeric", minute: "2-digit" })}). Booking requires your CWL.
      </p>
    </div>
  );
}

function Timeline({ free, nowMin }: { free: { start: string; end: string }[]; nowMin: number }) {
  const span = DAY_END - DAY_START;
  const pct = (m: number) => `${(Math.max(0, Math.min(span, m - DAY_START)) / span) * 100}%`;
  return (
    <div className="mt-2">
      <div className="relative h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden>
        {/* past = dim */}
        <div className="absolute inset-y-0 left-0 bg-line/70" style={{ width: pct(nowMin) }} />
        {free.map((f) => {
          const a = slotMinutes(f.start);
          const b = f.end.slice(11, 16) === "00:00" ? DAY_END : slotMinutes(f.end);
          return <div key={f.start} className="absolute inset-y-0 rounded-full bg-success/80" style={{ left: pct(a), width: `calc(${pct(b)} - ${pct(a)})` }} />;
        })}
        <div className="absolute inset-y-[-2px] w-0.5 bg-fg" style={{ left: pct(nowMin) }} />
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-muted">
        <span>8am</span><span>12pm</span><span>4pm</span><span>8pm</span><span>12am</span>
      </div>
    </div>
  );
}
