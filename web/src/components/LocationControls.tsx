"use client";

import clsx from "clsx";
import { Crosshair, LocateFixed, MousePointerClick, Navigation, Keyboard } from "lucide-react";
import { useGame } from "@/store/game";
import { useGpsStatus } from "@/lib/useLocationTracking";
import { UBC_CENTER } from "@/lib/geo";

export function LocationControls() {
  const mode = useGame((s) => s.locationMode);
  const setMode = useGame((s) => s.setLocationMode);
  const armed = useGame((s) => s.teleportArmed);
  const setArmed = useGame((s) => s.setTeleportArmed);
  const player = useGame((s) => s.player);
  const requestFlyTo = useGame((s) => s.requestFlyTo);
  const panelOpen = useGame((s) => s.panel !== null);
  const { status, error } = useGpsStatus();

  return (
    <div className={clsx("pointer-events-none absolute bottom-4 left-1/2 z-30 flex -translate-x-1/2 flex-col items-center gap-2 transition-[padding] duration-300", panelOpen ? "pl-[400px]" : "pl-[64px]")}>
      {mode === "simulate" && (
        <div className="glass pointer-events-auto flex items-center gap-2 rounded-xl px-3 py-1.5 text-[11px] text-muted">
          <Keyboard className="size-3.5" />
          {player ? "Walk with WASD / arrow keys (hold Shift to run)" : "Click “Teleport” then click the map to drop yourself on campus"}
        </div>
      )}
      {mode === "gps" && (status !== "ok" || error) && (
        <div className="glass pointer-events-auto rounded-xl px-3 py-1.5 text-[11px] text-muted">
          {status === "locating" && "Finding your location…"}
          {status === "denied" && "Location permission denied — allow it in your browser or switch to Demo mode."}
          {status === "unavailable" && (error ?? "Location unavailable.")}
          {status === "ok" && error}
        </div>
      )}
      <div className="glass pointer-events-auto flex items-center gap-1 rounded-2xl p-1.5">
        <div className="flex rounded-xl bg-surface-2 p-1">
          {(["simulate", "gps"] as const).map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={clsx(
                "whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition",
                mode === m ? "bg-surface-solid text-fg shadow-sm" : "text-muted hover:text-fg",
              )}
            >
              {m === "simulate" ? "Demo mode" : "Real GPS"}
            </button>
          ))}
        </div>
        {mode === "simulate" && (
          <button
            onClick={() => setArmed(!armed)}
            className={clsx(
              "flex h-9 items-center gap-2 rounded-xl px-3 text-xs font-semibold transition",
              armed ? "bg-gold text-slate-950" : "bg-accent text-white hover:brightness-110",
            )}
          >
            <MousePointerClick className="size-4" />
            {armed ? "Click the map…" : "Teleport"}
          </button>
        )}
        <button
          onClick={() => requestFlyTo(player ?? UBC_CENTER, player ? 17.3 : 15.4)}
          className="grid size-9 place-items-center rounded-xl text-muted transition hover:bg-surface-2 hover:text-fg"
          aria-label="Recenter"
          title={player ? "Center on me" : "Center on campus"}
        >
          {player ? <LocateFixed className="size-4" /> : <Crosshair className="size-4" />}
        </button>
        {player && (
          <div className="flex items-center gap-1.5 whitespace-nowrap pr-2 text-[11px] text-muted">
            <Navigation className="size-3.5 text-accent" />
            {player.lat.toFixed(4)}, {player.lng.toFixed(4)}
          </div>
        )}
      </div>
    </div>
  );
}
