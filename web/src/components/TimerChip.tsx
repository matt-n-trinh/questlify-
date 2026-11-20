"use client";

import { useSyncExternalStore } from "react";
import clsx from "clsx";
import { Coffee, Pause, Play, Square, Timer } from "lucide-react";
import { useGame } from "@/store/game";
import { fmtClock, timerDisplayMs, useNow, useTimer, useTimerTicker } from "@/store/timer";

const subscribe = () => () => {};

/** Compact running-timer indicator shown in the top HUD. */
export function TimerChip() {
  useTimerTicker();
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  const t = useTimer();
  const now = useNow(t.kind !== null && t.running);

  if (!mounted || t.kind === null) return null;

  const isBreak = t.kind === "pomodoro" && t.phase === "break";
  const label = t.kind === "focus" ? "Focus" : isBreak ? "Break" : "Pomodoro";
  const Icon = isBreak ? Coffee : Timer;

  return (
    <div
      onClick={() => useGame.getState().setPanel("study")}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter") useGame.getState().setPanel("study");
      }}
      className={clsx(
        "glass flex cursor-pointer items-center gap-2 rounded-full py-1 pl-3 pr-1 text-sm transition hover:border-accent/40",
        isBreak ? "text-success" : "text-fg",
      )}
    >
      <Icon className={clsx("h-4 w-4", isBreak ? "text-success" : "text-accent")} />
      <span className="font-display font-semibold tabular-nums">{fmtClock(timerDisplayMs(t, now))}</span>
      <span className="hidden text-xs text-muted sm:inline">{label}</span>
      <button
        aria-label={t.kind === "focus" ? "Stop focus" : t.running ? "Pause timer" : "Resume timer"}
        onClick={(e) => {
          e.stopPropagation();
          if (t.kind === "focus") t.stopFocus();
          else if (t.running) t.pause();
          else t.resume();
        }}
        className="flex h-7 w-7 items-center justify-center rounded-full bg-accent text-white transition hover:brightness-110"
      >
        {t.kind === "focus" ? <Square className="h-3 w-3" /> : t.running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
      </button>
    </div>
  );
}
