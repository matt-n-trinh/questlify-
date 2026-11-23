"use client";

import { Flame, MapPin, Sparkles, LogOut } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { useGame, selectStats } from "@/store/game";
import { PLACES, PLACE_BY_ID } from "@/data/places";
import { TimerChip } from "./TimerChip";

export function TopHud() {
  const s = useGame(
    useShallow((s) => ({
      xp: s.xp,
      sessions: s.sessions,
      frozenDays: s.frozenDays,
      discovered: s.discovered,
      activeCheckIn: s.activeCheckIn,
      checkins: s.checkins,
      claimedQuests: s.claimedQuests,
      claimedEvents: s.claimedEvents,
      avatarColor: s.avatarColor,
      displayName: s.displayName,
    })),
  );
  const checkOut = useGame((st) => st.checkOut);
  const setPanel = useGame((st) => st.setPanel);
  const stats = selectStats(useGame.getState());
  const { level, streak } = stats;
  const discoveredCount = Object.keys(s.discovered).length;
  const checkedInPlace = s.activeCheckIn ? PLACE_BY_ID[s.activeCheckIn.placeId] : null;
  const ring = 2 * Math.PI * 18;

  return (
    <div className="pointer-events-none absolute right-4 top-4 z-30 flex flex-col items-end gap-2">
      <div className="pointer-events-auto flex items-center gap-2">
        <TimerChip />
        {checkedInPlace && (
          <div className="glass fade-in flex h-11 items-center gap-2 rounded-2xl pl-3 pr-1.5 text-sm">
            <MapPin className="size-4 text-success" />
            <span className="max-w-[180px] truncate font-medium">{checkedInPlace.name}</span>
            <button onClick={checkOut} className="grid size-8 place-items-center rounded-xl text-muted hover:bg-surface-2 hover:text-danger" aria-label="Check out">
              <LogOut className="size-4" />
            </button>
          </div>
        )}
        <div
          className={
            "flex h-11 items-center gap-1.5 rounded-2xl border px-3 text-sm font-semibold tabular-nums transition-colors " +
            (streak.todayDone
              ? "border-orange-500/40 bg-orange-500/15 text-orange-600 shadow-[0_0_18px_-2px_rgba(249,115,22,0.55)] dark:text-orange-400"
              : "glass text-fg")
          }
          title={`${streak.current}-day streak (best ${streak.best})${streak.todayDone ? " · today's goal done" : ""}`}
        >
          <Flame className={streak.todayDone ? "size-4 text-orange-500" : "size-4 text-muted"} fill={streak.todayDone ? "currentColor" : "none"} />
          {streak.current}
        </div>
        <div className="glass flex h-11 items-center gap-1.5 rounded-2xl px-3 text-sm font-semibold tabular-nums" title="Places discovered">
          <Sparkles className="size-4 text-gold" />
          {discoveredCount}
          <span className="font-medium text-muted">/{PLACES.length}</span>
        </div>
        <button onClick={() => setPanel("profile")} className="glass group flex h-11 items-center gap-3 rounded-2xl py-1 pl-1.5 pr-4 text-left transition hover:border-accent/40 active:scale-[0.98]">
          <div className="relative grid size-9 place-items-center">
            <svg viewBox="0 0 40 40" className="absolute inset-0 -rotate-90">
              <circle cx="20" cy="20" r="18" fill="none" stroke="var(--border)" strokeWidth="3" />
              <circle cx="20" cy="20" r="18" fill="none" stroke="var(--xp)" strokeWidth="3" strokeLinecap="round" strokeDasharray={ring} strokeDashoffset={ring * (1 - level.progress)} className="transition-all duration-700" style={{ filter: "drop-shadow(0 0 3px var(--xp))" }} />
            </svg>
            <div className="grid size-7 place-items-center rounded-full text-[11px] font-bold text-white shadow-inner" style={{ background: s.avatarColor }}>
              {level.level}
            </div>
          </div>
          <div className="leading-tight">
            <div className="text-xs font-semibold">{level.title}</div>
            <div className="text-[11px] tabular-nums text-muted">
              <span className="font-medium text-xp">{level.intoLevel}</span>/{level.levelSpan} XP
            </div>
          </div>
        </button>
      </div>
    </div>
  );
}
