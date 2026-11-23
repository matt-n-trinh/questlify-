"use client";

import { useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import { ArrowUp, MousePointerClick, Sparkles } from "lucide-react";
import { PLACES } from "@/data/places";
import { bearingDeg, compassLabel, distanceMeters } from "@/lib/geo";
import { XP } from "@/lib/game";
import { useGame } from "@/store/game";

/**
 * Floating hint at the top of the map that nudges the player toward the
 * nearest undiscovered place ("persuade you to go there").
 */
export function MysteryCompass() {
  const { player, discovered, locationMode, onboarded, kindFilter } = useGame(
    useShallow((s) => ({
      player: s.player,
      discovered: s.discovered,
      locationMode: s.locationMode,
      onboarded: s.onboarded,
      kindFilter: s.kindFilter,
    })),
  );
  const panelOpen = useGame((s) => s.panel !== null);
  const selectPlace = useGame((s) => s.selectPlace);
  const setPanel = useGame((s) => s.setPanel);
  const setTeleportArmed = useGame((s) => s.setTeleportArmed);

  const nearest = useMemo(() => {
    if (!player) return null;
    let best: { id: string; d: number; bearing: number; xp: number; rarity: string } | null = null;
    for (const p of PLACES) {
      if (discovered[p.id] || !kindFilter[p.kind]) continue;
      const d = distanceMeters(player, p);
      if (!best || d < best.d) best = { id: p.id, d, bearing: bearingDeg(player, p), xp: XP.discover[p.rarity], rarity: p.rarity };
    }
    return best;
  }, [player, discovered, kindFilter]);

  if (!onboarded) return null;

  // sits just right of the side panel (or nav rail) so it never collides with the top-right HUD
  const wrap = `pointer-events-none absolute top-4 z-20 transition-[left] duration-300 ${panelOpen ? "left-[508px]" : "left-[96px]"}`;

  if (!player) {
    return (
      <div className={wrap}>
        <button
          onClick={() => locationMode === "simulate" && setTeleportArmed(true)}
          className="glass pointer-events-auto flex h-11 items-center gap-2.5 rounded-2xl px-4 text-sm font-medium transition hover:border-accent/40"
        >
          <MousePointerClick className="size-4 text-accent" />
          {locationMode === "simulate" ? "Drop yourself on campus to start exploring" : "Waiting for your location…"}
        </button>
      </div>
    );
  }

  if (!nearest) {
    return (
      <div className={wrap}>
        <div className="glass pointer-events-auto flex h-11 items-center gap-2 rounded-2xl px-4 text-sm font-medium">
          <Sparkles className="size-4 text-gold" /> Every place discovered. Legend!
        </div>
      </div>
    );
  }

  const m = nearest.d < 1000 ? `${Math.round(nearest.d)} m` : `${(nearest.d / 1000).toFixed(1)} km`;
  return (
    <div className={wrap}>
      <button
        onClick={() => {
          selectPlace(nearest.id, true);
          setPanel("explore");
        }}
        className="glass group pointer-events-auto flex h-11 items-center gap-3 rounded-2xl pl-1.5 pr-4 text-sm transition hover:border-gold/50"
        title="Show the nearest undiscovered place"
      >
        <span className="grid size-8 place-items-center rounded-xl bg-gold/15 text-gold">
          <ArrowUp className="size-4 transition-transform duration-500" style={{ transform: `rotate(${nearest.bearing}deg)` }} />
        </span>
        <span className="font-medium">
          Nearest mystery <span className="text-muted">·</span> {m} {compassLabel(nearest.bearing)}
        </span>
        <span className={nearest.rarity === "common" ? "text-xs font-semibold text-xp" : "text-xs font-semibold text-gold"}>
          +{nearest.xp} XP
        </span>
      </button>
    </div>
  );
}
