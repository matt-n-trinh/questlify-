"use client";

import clsx from "clsx";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft, ArrowUp, ArrowUpLeft, ArrowUpRight, CornerUpLeft, CornerUpRight, Flag, Footprints, LocateFixed,
  MapPin, RefreshCw, RotateCcw, X,
} from "lucide-react";
import { PLACE_BY_ID } from "@/data/places";
import { useGame, type ActiveRoute } from "@/store/game";
import { START_POINTS, distanceToLine, formatDuration, type RouteStep } from "@/lib/directions";
import { distanceMeters, formatDistance } from "@/lib/geo";
import { Button } from "@/components/ui";

function StepIcon({ step, className }: { step: RouteStep; className?: string }) {
  if (step.type === "arrive") return <Flag className={className} />;
  if (step.type === "depart") return <Footprints className={className} />;
  const m = step.modifier ?? "";
  if (m === "uturn") return <RotateCcw className={className} />;
  if (m === "sharp left" || m === "left") return <CornerUpLeft className={className} />;
  if (m === "sharp right" || m === "right") return <CornerUpRight className={className} />;
  if (m === "slight left") return <ArrowUpLeft className={className} />;
  if (m === "slight right") return <ArrowUpRight className={className} />;
  return <ArrowUp className={className} />;
}

/** Follows the live GPS dot along the route: current step, arrival, re-route when off course. */
function useLiveProgress(route: ActiveRoute) {
  const userLocation = useGame((s) => s.userLocation);
  const lastReroute = useRef(0);
  const toasted = useRef(false);
  const live = route.from.live && userLocation && route.status === "ok" && route.data ? route.data : null;
  const dest = PLACE_BY_ID[route.destId];

  const progress = useMemo(() => {
    if (!live || !userLocation) return { stepIdx: 0, arrived: false, offBy: 0 };
    const arrived = distanceMeters(userLocation, route.to) < 35;
    // next step = one after the furthest manoeuvre we are near (within 20 m)
    let stepIdx = 0;
    live.steps.forEach((st, i) => {
      if (distanceMeters(userLocation, st.location) < 20) stepIdx = Math.min(i + 1, live.steps.length - 1);
    });
    const offBy = distanceToLine(userLocation, live.geometry.geometry.coordinates as [number, number][]);
    return { stepIdx, arrived, offBy };
  }, [live, userLocation, route.to]);

  useEffect(() => {
    if (progress.arrived && !toasted.current && dest) {
      toasted.current = true;
      useGame.getState().pushToast({ title: "You've arrived", body: dest.name, tone: "unlock" });
    }
    if (live && progress.offBy > 60 && Date.now() - lastReroute.current > 20_000) {
      lastReroute.current = Date.now();
      useGame.getState().openDirections(route.destId);
    }
  }, [progress, live, dest, route.destId]);

  return progress;
}

export function DirectionsPanel({ route }: { route: ActiveRoute }) {
  const dest = PLACE_BY_ID[route.destId];
  const clearRoute = useGame((s) => s.clearRoute);
  const openDirections = useGame((s) => s.openDirections);
  const routeStart = useGame((s) => s.routeStart);
  const setRouteStart = useGame((s) => s.setRouteStart);
  const userLocation = useGame((s) => s.userLocation);
  const requestFlyTo = useGame((s) => s.requestFlyTo);
  const checkIn = useGame((s) => s.checkIn);
  const activeCheckIn = useGame((s) => s.activeCheckIn);
  const { stepIdx, arrived } = useLiveProgress(route);
  const [now] = useState(() => new Date());

  if (!dest) return null;
  const data = route.data;
  const arriveAt = data ? new Date(now.getTime() + data.duration * 1000) : null;
  const here = activeCheckIn?.placeId === dest.id;

  return (
    <div className="pb-6">
      <div className="flex items-center justify-between px-2 pt-2">
        <button
          onClick={clearRoute}
          className="flex h-9 items-center gap-1 rounded-xl px-2 text-[13px] font-medium text-muted hover:bg-surface-2 hover:text-fg"
        >
          <ArrowLeft className="size-4" /> {dest.name.length > 28 ? "Back" : `Back to ${dest.name}`}
        </button>
        <button onClick={clearRoute} className="grid size-9 place-items-center rounded-xl text-muted hover:bg-surface-2 hover:text-fg" aria-label="End directions">
          <X className="size-4" />
        </button>
      </div>

      {/* from → to */}
      <div className="mx-4 mt-1 rounded-2xl border border-line bg-surface-solid">
        <div className="flex items-center gap-3 px-3.5 py-2.5">
          <span className="grid size-6 shrink-0 place-items-center">
            {route.from.live ? <LocateFixed className="size-4 text-accent" /> : <span className="size-3 rounded-full border-[3px] border-[#1a73e8] bg-white" />}
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] text-muted">From</div>
            {route.from.live ? (
              <div className="text-[13px] font-medium">Your location</div>
            ) : (
              <select
                value={routeStart}
                onChange={(e) => setRouteStart(e.target.value)}
                className="-ml-1 w-full bg-transparent text-[13px] font-medium outline-none"
                aria-label="Starting point"
              >
                {START_POINTS.map((p) => (
                  <option key={p.id} value={p.id}>{p.label}</option>
                ))}
              </select>
            )}
          </div>
        </div>
        <div className="ml-[26px] h-px bg-line" />
        <div className="flex items-center gap-3 px-3.5 py-2.5">
          <MapPin className="size-5 shrink-0 text-danger" />
          <div className="min-w-0 flex-1">
            <div className="text-[11px] text-muted">To</div>
            <div className="truncate text-[13px] font-medium">{dest.name}</div>
          </div>
        </div>
      </div>
      {!route.from.live && (
        <p className="mx-4 mt-2 text-[11px] text-muted">
          {userLocation ? "You seem to be off campus, so directions start from the place above." : "Turn on location (target button on the map) to start from where you are."}
        </p>
      )}

      {/* summary */}
      <div className="mx-4 mt-4">
        {route.status === "loading" && !data && (
          <div className="space-y-2">
            <div className="skeleton h-9 w-40 rounded-xl" />
            <div className="skeleton h-4 w-56 rounded-lg" />
          </div>
        )}
        {route.status === "error" && (
          <div className="rounded-2xl border border-line bg-surface-solid p-3.5 text-[13px]">
            <p className="font-medium">{route.error}</p>
            <Button variant="soft" size="sm" className="mt-2" onClick={() => openDirections(route.destId)}>
              <RefreshCw className="size-3.5" /> Try again
            </Button>
          </div>
        )}
        {data && (
          <>
            <div className="flex items-baseline gap-2">
              <span className="font-display text-3xl font-semibold tracking-tight text-success">{formatDuration(data.duration)}</span>
              <span className="text-[13px] text-muted">walk · {formatDistance(data.distance)}</span>
            </div>
            {arriveAt && (
              <p className="mt-0.5 text-[13px] text-muted">
                Arrive around {arriveAt.toLocaleTimeString("en-CA", { hour: "numeric", minute: "2-digit" })}
                {route.status === "loading" && " · updating…"}
              </p>
            )}
            {(arrived || (route.from.live && userLocation && distanceMeters(userLocation, route.to) < 80)) && !here && (
              <Button className="mt-3 w-full" onClick={() => checkIn(dest.id)}>
                You&apos;re here — check in
              </Button>
            )}
          </>
        )}
      </div>

      {/* steps */}
      {data && (
        <ol className="mx-2 mt-4">
          {data.steps.map((st, i) => {
            const current = route.from.live && i === stepIdx;
            return (
              <li key={`${i}-${st.location.lat}`}>
                <button
                  onClick={() => requestFlyTo(st.location, 18)}
                  className={clsx(
                    "flex w-full items-start gap-3 rounded-2xl px-2 py-2.5 text-left transition hover:bg-surface-2",
                    current && "bg-accent-soft",
                    route.from.live && i < stepIdx && "opacity-50",
                  )}
                >
                  <span className={clsx("mt-0.5 grid size-8 shrink-0 place-items-center rounded-full", current ? "bg-accent text-white" : "bg-surface-2 text-fg")}>
                    <StepIcon step={st} className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-medium leading-snug">{st.instruction}</span>
                    {st.distance > 0 && <span className="text-xs text-muted">{formatDistance(st.distance)}</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      )}
      {data && <p className="mx-4 mt-3 text-[11px] text-muted">Walking route by Mapbox. Indoor paths and building entrances may differ.</p>}
    </div>
  );
}
