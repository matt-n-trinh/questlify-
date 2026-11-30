"use client";

import { useSyncExternalStore } from "react";
import clsx from "clsx";
import { Coffee, Timer } from "lucide-react";
import { useGame } from "@/store/game";
import { fmtClock, timerDisplayMs, useNow, useTimer, useTimerTicker } from "@/store/timer";

const subscribe = () => () => {};

/** Compact running-timer pill for the top bar. Tap to open the Study panel. */
export function TimerChip() {
  useTimerTicker();
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  const t = useTimer();
  const now = useNow(t.kind !== null && t.running);

  if (!mounted || t.kind === null) return null;

  const isBreak = t.kind === "pomodoro" && t.phase === "break";
  const label = t.kind === "focus" ? "Focus" : isBreak ? "Break" : t.running ? "Focus" : "Paused";
  const Icon = isBreak ? Coffee : Timer;

  return (
    <button
      type="button"
      onClick={() => useGame.getState().setPanel("study")}
      aria-label={`${label} timer ${fmtClock(timerDisplayMs(t, now))}. Open study panel`}
      className="flex h-10 items-center gap-2 rounded-full border border-line bg-surface-solid px-3.5 text-sm shadow-sm transition active:scale-[0.97]"
    >
      <Icon className={clsx("size-4", isBreak ? "text-success" : "text-accent", !t.running && "opacity-50")} aria-hidden />
      <span className="font-display font-semibold tabular-nums">{fmtClock(timerDisplayMs(t, now))}</span>
      <span className="text-xs text-muted">{label}</span>
    </button>
  );
}
