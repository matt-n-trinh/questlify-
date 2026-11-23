"use client";

import clsx from "clsx";
import { useMemo, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import {
  ArrowLeft, Search, Lock, MapPin, Volume2, Plug, Wifi, Users, CalendarCheck, Utensils, Clock,
  Accessibility, Sparkles, Navigation, LogIn, LogOut, ExternalLink, Swords, DollarSign, CreditCard,
} from "lucide-react";
import { PLACES, PLACE_BY_ID, KIND_META, ZONES } from "@/data/places";
import { getEvents, eventStatus } from "@/data/events";
import { QUESTS } from "@/data/quests";
import { useGame } from "@/store/game";
import { CHECKIN_RADIUS_M, distanceMeters } from "@/lib/geo";
import { XP, formatMinutes } from "@/lib/game";
import type { Place, PlaceKind } from "@/lib/types";
import { Button, Card, PanelHeader, Pill, ProgressBar } from "@/components/ui";

function fmtDistance(m: number) {
  return m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`;
}

/** ~80 m/min walking pace */
function walkMinutes(m: number) {
  return Math.max(1, Math.round(m / 80));
}

export function ExplorePanel() {
  const selectedId = useGame((s) => s.selectedPlaceId);
  const focusGroup = useGame((s) => s.focusGroup);
  if (selectedId && PLACE_BY_ID[selectedId]) return <PlaceDetail place={PLACE_BY_ID[selectedId]} />;
  if (focusGroup?.length) return <GroupList ids={focusGroup} />;
  return <PlaceList />;
}

/** Several places share one pin (e.g. the IKB building) — list them. */
function GroupList({ ids }: { ids: string[] }) {
  const discovered = useGame((s) => s.discovered);
  const player = useGame((s) => s.player);
  const selectPlace = useGame((s) => s.selectPlace);
  const setFocusGroup = useGame((s) => s.setFocusGroup);
  const places = ids.map((id) => PLACE_BY_ID[id]).filter(Boolean);
  const building = places.find((p) => discovered[p.id])?.building;
  const known = places.filter((p) => discovered[p.id]).length;
  const d = player && places[0] ? distanceMeters(places[0], player) : null;

  return (
    <div className="pb-6">
      <div className="flex items-center gap-2 px-4 pt-4">
        <button onClick={() => setFocusGroup(null)} className="grid size-9 place-items-center rounded-xl text-muted hover:bg-surface-2 hover:text-fg" aria-label="Back">
          <ArrowLeft className="size-5" />
        </button>
        <span className="text-xs text-muted">Explore</span>
      </div>
      <PanelHeader
        title={building ?? `${places.length} places here`}
        subtitle={`${known} of ${places.length} discovered${d !== null ? ` · ${fmtDistance(d)} away` : ""}`}
      />
      <ul className="space-y-2 px-5">
        {places.map((p) => {
          const unlocked = !!discovered[p.id];
          return (
            <li key={p.id}>
              <button
                onClick={() => selectPlace(p.id, true)}
                className="flex w-full items-center gap-3 rounded-2xl border border-line bg-surface-2 p-3 text-left transition hover:border-accent/40 hover:bg-accent-soft"
              >
                <div
                  className="grid size-10 shrink-0 place-items-center rounded-xl text-lg"
                  style={{ background: unlocked ? `${KIND_META[p.kind].color}22` : "var(--surface-2)" }}
                >
                  {unlocked ? KIND_META[p.kind].emoji : <Lock className="size-4 text-muted" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{unlocked ? p.name : "Undiscovered place"}</div>
                  <div className="truncate text-xs text-muted">
                    {unlocked ? [p.floor ? `Floor ${p.floor}` : null, p.noiseLevel].filter(Boolean).join(" · ") || p.category : `Visit to reveal · +${XP.discover[p.rarity]} XP`}
                  </div>
                </div>
                {p.rarity !== "common" && (
                  <Pill tone={p.rarity === "legendary" ? "gold" : "xp"} className="shrink-0 capitalize">{p.rarity}</Pill>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function PlaceList() {
  const { discovered, player, kindFilter, search } = useGame(
    useShallow((s) => ({ discovered: s.discovered, player: s.player, kindFilter: s.kindFilter, search: s.search })),
  );
  const toggleKind = useGame((s) => s.toggleKind);
  const setSearch = useGame((s) => s.setSearch);
  const selectPlace = useGame((s) => s.selectPlace);
  const [show, setShow] = useState<"all" | "found" | "locked">("all");

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    return PLACES.filter((p) => kindFilter[p.kind])
      .filter((p) => !q || p.name.toLowerCase().includes(q) || (p.building ?? "").toLowerCase().includes(q) || p.tags.some((t) => t.includes(q)))
      .filter((p) => (show === "found" ? discovered[p.id] : show === "locked" ? !discovered[p.id] : true))
      .map((p) => ({ p, d: player ? distanceMeters(p, player) : null }))
      .sort((a, b) => (a.d ?? 0) - (b.d ?? 0) || a.p.name.localeCompare(b.p.name));
  }, [search, kindFilter, show, discovered, player]);

  const total = PLACES.length;
  const found = Object.keys(discovered).length;

  return (
    <div className="pb-6">
      <PanelHeader title="Explore UBC" subtitle={`${found} of ${total} places discovered`} />
      <div className="space-y-4 px-5">
        <Card className="bg-gradient-to-br from-accent/15 via-transparent to-xp/10">
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium">Campus revealed</span>
            <span className="font-display font-semibold">{Math.round((found / total) * 100)}%</span>
          </div>
          <ProgressBar value={found / total} tone="gold" className="mt-2" />
          <div className="mt-3 grid grid-cols-3 gap-2">
            {ZONES.map((z) => {
              const inZone = PLACES.filter((p) => p.zone === z.id);
              const n = inZone.filter((p) => discovered[p.id]).length;
              return (
                <div key={z.id} className="rounded-xl bg-surface-2 p-2" title={z.blurb}>
                  <div className="truncate text-[11px] font-medium">{z.name}</div>
                  <div className="text-[10px] text-muted">{n}/{inZone.length}</div>
                  <ProgressBar value={inZone.length ? n / inZone.length : 0} className="mt-1 h-1" />
                </div>
              );
            })}
          </div>
        </Card>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search places, buildings, tags…"
            className="h-11 w-full rounded-xl border border-line bg-surface-2 pl-9 pr-3 text-sm outline-none placeholder:text-muted focus:border-accent/50"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {(Object.keys(KIND_META) as PlaceKind[]).map((k) => (
            <button
              key={k}
              onClick={() => toggleKind(k)}
              className={clsx(
                "flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition",
                kindFilter[k] ? "border-transparent text-white" : "border-line text-muted hover:text-fg",
              )}
              style={kindFilter[k] ? { background: KIND_META[k].color } : undefined}
            >
              <span>{KIND_META[k].emoji}</span>
              {KIND_META[k].label}
            </button>
          ))}
        </div>

        <div className="flex gap-1 text-xs">
          {(["all", "found", "locked"] as const).map((v) => (
            <button
              key={v}
              onClick={() => setShow(v)}
              className={clsx("rounded-lg px-2.5 py-1 font-medium", show === v ? "bg-accent-soft text-accent" : "text-muted hover:text-fg")}
            >
              {v === "all" ? "All" : v === "found" ? "Discovered" : "Undiscovered"}
            </button>
          ))}
        </div>

        <ul className="space-y-2">
          {list.map(({ p, d }) => {
            const unlocked = !!discovered[p.id];
            return (
              <li key={p.id}>
                <button
                  onClick={() => selectPlace(p.id, true)}
                  className="flex w-full items-center gap-3 rounded-2xl border border-line bg-surface-2 p-3 text-left transition hover:border-accent/40 hover:bg-accent-soft"
                >
                  <div
                    className={clsx("grid size-10 shrink-0 place-items-center rounded-xl text-lg", !unlocked && "grayscale")}
                    style={{ background: unlocked ? `${KIND_META[p.kind].color}22` : "var(--surface-2)" }}
                  >
                    {unlocked ? KIND_META[p.kind].emoji : <Lock className="size-4 text-muted" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-medium">{p.name}</span>
                      {p.rarity !== "common" && (
                        <Pill tone={p.rarity === "legendary" ? "gold" : "xp"} className="shrink-0 capitalize">{p.rarity}</Pill>
                      )}
                    </div>
                    <div className="truncate text-xs text-muted">
                      {unlocked ? p.building ?? p.category : `Undiscovered · +${XP.discover[p.rarity]} XP for finding it`}
                    </div>
                  </div>
                  {d !== null && <div className="shrink-0 text-right text-[11px] text-muted">{fmtDistance(d)}</div>}
                </button>
              </li>
            );
          })}
          {list.length === 0 && <p className="py-6 text-center text-sm text-muted">No places match.</p>}
        </ul>
      </div>
    </div>
  );
}

function Attr({ icon: Icon, label, value }: { icon: typeof Wifi; label: string; value: string }) {
  return (
    <div className="flex items-center gap-2 rounded-xl bg-surface-2 px-3 py-2">
      <Icon className="size-4 shrink-0 text-muted" />
      <div className="min-w-0">
        <div className="text-[10px] uppercase tracking-wider text-muted">{label}</div>
        <div className="truncate text-xs font-medium capitalize">{value}</div>
      </div>
    </div>
  );
}

function yesNo(v: boolean | null | undefined) {
  return v === true ? "Yes" : v === false ? "No" : "Unknown";
}

function PlaceDetail({ place: p }: { place: Place }) {
  const { discovered, player, activeCheckIn, locationMode, claimedEvents } = useGame(
    useShallow((s) => ({
      discovered: s.discovered,
      player: s.player,
      activeCheckIn: s.activeCheckIn,
      locationMode: s.locationMode,
      claimedEvents: s.claimedEvents,
    })),
  );
  const selectPlace = useGame((s) => s.selectPlace);
  const checkIn = useGame((s) => s.checkIn);
  const checkOut = useGame((s) => s.checkOut);
  const setPlayer = useGame((s) => s.setPlayer);
  const setPanel = useGame((s) => s.setPanel);
  const [error, setError] = useState<string | null>(null);
  const [now] = useState(() => new Date());

  const unlocked = !!discovered[p.id];
  const d = player ? distanceMeters(p, player) : null;
  const inRange = d !== null && d <= CHECKIN_RADIUS_M;
  const checkedInHere = activeCheckIn?.placeId === p.id;
  const meta = KIND_META[p.kind];
  const events = getEvents().filter((e) => e.placeId === p.id && eventStatus(e, now) !== "ended");
  const quests = QUESTS.filter((q) => q.goal.type === "visit" && q.goal.placeIds.includes(p.id));
  const checkedInMinutes = checkedInHere && activeCheckIn ? Math.max(0, Math.round((now.getTime() - new Date(activeCheckIn.startedAt).getTime()) / 60000)) : 0;

  return (
    <div className="pb-6">
      <div className="flex items-center gap-2 px-4 pt-4">
        <button onClick={() => selectPlace(null)} className="grid size-9 place-items-center rounded-xl text-muted hover:bg-surface-2 hover:text-fg" aria-label="Back">
          <ArrowLeft className="size-5" />
        </button>
        <span className="text-xs text-muted">Explore</span>
      </div>

      <div className="relative mx-4 mt-2 overflow-hidden rounded-3xl p-5" style={{ background: `linear-gradient(135deg, ${meta.color}33, transparent 70%)` }}>
        <div className="text-4xl">{unlocked ? meta.emoji : "❔"}</div>
        <h2 className="mt-3 font-display text-2xl font-semibold leading-tight tracking-tight">{p.name}</h2>
        <div className="mt-1 text-sm text-muted">
          {[p.building, p.floor ? `Floor ${p.floor}` : null].filter(Boolean).join(" · ")}
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <Pill tone="accent">{meta.label.replace(/s$/, "")}</Pill>
          {p.rarity !== "common" && <Pill tone={p.rarity === "legendary" ? "gold" : "xp"} className="capitalize">{p.rarity}</Pill>}
          {unlocked ? <Pill tone="success"><Sparkles className="size-3" /> Discovered</Pill> : <Pill><Lock className="size-3" /> Undiscovered</Pill>}
        </div>
      </div>

      <div className="space-y-4 px-5 pt-4">
        {/* distance + actions */}
        <Card>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm">
              <Navigation className="size-4 text-accent" />
              {d === null ? (
                <span className="text-muted">Set your location to see distance</span>
              ) : (
                <span>
                  <b>{fmtDistance(d)}</b> <span className="text-muted">· ~{walkMinutes(d)} min walk</span>
                </span>
              )}
            </div>
            {inRange && <Pill tone="success">You’re here</Pill>}
          </div>

          <div className="mt-3 flex gap-2">
            {checkedInHere ? (
              <Button variant="outline" className="flex-1" onClick={checkOut}>
                <LogOut className="size-4" /> Check out {checkedInMinutes > 0 && `· ${formatMinutes(checkedInMinutes)}`}
              </Button>
            ) : (
              <Button
                className="flex-1"
                disabled={!inRange}
                onClick={() => {
                  const r = checkIn(p.id);
                  setError(r.ok ? null : r.error ?? null);
                }}
                title={inRange ? "Check in" : `Get within ${CHECKIN_RADIUS_M} m to check in`}
              >
                <LogIn className="size-4" /> Check in {inRange && `· +${XP.checkIn} XP`}
              </Button>
            )}
            {locationMode === "simulate" && !inRange && (
              <Button
                variant="gold"
                onClick={() => {
                  setPlayer({ lat: p.lat, lng: p.lng, source: "simulate" });
                  setError(null);
                }}
                title="Demo mode: teleport here"
              >
                <MapPin className="size-4" /> Go here
              </Button>
            )}
          </div>
          {!inRange && (
            <p className="mt-2 text-xs text-muted">
              {unlocked
                ? `Get within ${CHECKIN_RADIUS_M} m to check in and earn a ${XP.checkedInMultiplier}× study boost.`
                : `Walk here to clear the fog and earn +${XP.discover[p.rarity]} XP.`}
            </p>
          )}
          {error && <p className="mt-2 text-xs text-danger">{error}</p>}
          {checkedInHere && (
            <Button variant="ghost" size="sm" className="mt-2 w-full" onClick={() => setPanel("study")}>
              Start a focus session here →
            </Button>
          )}
        </Card>

        {/* events */}
        {events.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">Events here</h3>
            {events.map((ev) => {
              const live = eventStatus(ev, now) === "live";
              return (
                <Card key={ev.id} className={live ? "border-gold/40 bg-gold/10" : ""}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{ev.title}</span>
                    {claimedEvents[ev.id] ? <Pill tone="success">Done</Pill> : live ? <Pill tone="gold">LIVE · +{ev.xp} XP</Pill> : <Pill tone="xp">+{ev.xp} XP</Pill>}
                  </div>
                  <div className="mt-1 text-xs text-muted">
                    {new Intl.DateTimeFormat("en-CA", { weekday: "short", hour: "numeric", minute: "2-digit" }).format(new Date(ev.start))} · {ev.host}
                  </div>
                </Card>
              );
            })}
          </div>
        )}

        {/* about */}
        <div>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">About</h3>
          {unlocked ? (
            <p className="text-sm leading-relaxed">{p.description}</p>
          ) : (
            <Card className="border-dashed text-center">
              <Lock className="mx-auto size-5 text-muted" />
              <p className="mt-2 text-sm font-medium">Details hidden by the fog</p>
              <p className="text-xs text-muted">Visit this place to reveal its vibe, amenities and tips.</p>
            </Card>
          )}
        </div>

        {unlocked && (
          <>
            <div className="grid grid-cols-2 gap-2">
              {p.kind === "study" || p.kind === "landmark" ? (
                <>
                  {p.noiseLevel && <Attr icon={Volume2} label="Noise" value={p.noiseLevel} />}
                  {p.outlets && <Attr icon={Plug} label="Outlets" value={p.outlets} />}
                  <Attr icon={Wifi} label="Wi-Fi" value={yesNo(p.wifi)} />
                  {p.seating && <Attr icon={Users} label="Seating" value={p.seating} />}
                  <Attr icon={CalendarCheck} label="Bookable rooms" value={yesNo(p.bookable ?? p.groupRooms)} />
                  {p.food && <Attr icon={Utensils} label="Food" value={p.food.replace("-", " ")} />}
                  <Attr icon={Accessibility} label="Accessible" value={yesNo(p.accessible)} />
                </>
              ) : (
                <>
                  {p.priceLevel && <Attr icon={DollarSign} label="Price" value={p.priceLevel} />}
                  {p.cuisine && <Attr icon={Utensils} label="Cuisine" value={p.cuisine} />}
                  <Attr icon={CreditCard} label="Meal plan" value={yesNo(p.acceptsMealPlan)} />
                  <Attr icon={Users} label="Study friendly" value={yesNo(p.studyFriendly)} />
                </>
              )}
            </div>
            {p.hours && (
              <div className="flex gap-2 rounded-xl bg-surface-2 p-3 text-xs">
                <Clock className="size-4 shrink-0 text-muted" />
                <span className="text-muted">{p.hours}</span>
              </div>
            )}
            {p.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {p.tags.map((t) => (
                  <Pill key={t}>#{t}</Pill>
                ))}
              </div>
            )}
          </>
        )}

        {quests.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">Part of quests</h3>
            {quests.map((q) => (
              <Card key={q.id} onClick={() => setPanel("quests")} className="flex items-center gap-3 py-3">
                <Swords className="size-4 text-gold" />
                <div className="flex-1 text-sm font-medium">{q.title}</div>
                <Pill tone="xp">+{q.xp} XP</Pill>
              </Card>
            ))}
          </div>
        )}

        <div className="space-y-1 border-t border-line pt-3 text-[11px] text-muted">
          {p.coordsConfidence !== "high" && <p>📍 Map position is approximate and still being verified.</p>}
          {p.website && (
            <a href={p.website} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-accent hover:underline">
              Website <ExternalLink className="size-3" />
            </a>
          )}
          {p.sources.length > 0 && (
            <p>
              Sources:{" "}
              {p.sources.slice(0, 3).map((s, i) => (
                <a key={s} href={s} target="_blank" rel="noreferrer" className="hover:underline">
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
