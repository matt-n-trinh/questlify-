"use client";

import { useEffect, useState } from "react";
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { useGame } from "@/store/game";


/** Longest focus stopwatch session that gets logged (minutes). */
const MAX_FOCUS_MIN = 180;
/** A pomodoro that ended more than this long ago (app closed) is not logged. */
const STALE_GRACE_MS = 10 * 60_000;

export type TimerKind = "pomodoro" | "focus";
export type PomoPhase = "focus" | "break";

interface TimerState {
  focusMin: number;
  breakMin: number;
  /** Active timer, or null when idle. */
  kind: TimerKind | null;
  phase: PomoPhase;
  running: boolean;
  /** ms epoch when the current session/phase began (never changes while paused) */
  startedAt: number;
  /** ms epoch when a running pomodoro phase ends */
  endsAt: number;
  /** ms left in a paused pomodoro phase */
  remainingMs: number;
  /** startedAt of the last focus phase already recorded: guards double-recording */
  lastRecordedStart: number;

  setDurations: (focusMin?: number, breakMin?: number) => void;
  startPomodoro: () => void;
  pause: () => void;
  resume: () => void;
  reset: () => void;
  skip: () => void;
  startFocus: () => void;
  stopFocus: () => void;
  tick: () => void;
}

export function beep(double = false) {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const tone = (at: number, freq: number) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + at);
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + 0.35);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + at);
      o.stop(ctx.currentTime + at + 0.4);
    };
    tone(0, 880);
    if (double) tone(0.25, 1175);
    setTimeout(() => void ctx.close(), 1200);
  } catch {
    /* audio unavailable */
  }
}

export const useTimer = create<TimerState>()(
  persist(
    (set, get) => ({
      focusMin: 25,
      breakMin: 5,
      kind: null,
      phase: "focus",
      running: false,
      startedAt: 0,
      endsAt: 0,
      remainingMs: 0,
      lastRecordedStart: 0,

      setDurations: (focusMin, breakMin) =>
        set({ focusMin: focusMin ?? get().focusMin, breakMin: breakMin ?? get().breakMin }),

      startPomodoro: () => {
        const now = Date.now();
        set({
          kind: "pomodoro",
          phase: "focus",
          running: true,
          startedAt: now,
          endsAt: now + get().focusMin * 60000,
          remainingMs: 0,
        });
      },

      pause: () => {
        const s = get();
        if (s.kind !== "pomodoro" || !s.running) return;
        set({ running: false, remainingMs: Math.max(0, s.endsAt - Date.now()) });
      },

      resume: () => {
        const s = get();
        if (s.kind !== "pomodoro" || s.running) return;
        set({ running: true, endsAt: Date.now() + s.remainingMs });
      },

      reset: () => set({ kind: null, running: false, phase: "focus", remainingMs: 0 }),

      skip: () => {
        const s = get();
        if (s.kind !== "pomodoro") return;
        if (s.phase === "focus") {
          const now = Date.now();
          set({ phase: "break", running: true, startedAt: now, endsAt: now + s.breakMin * 60000 });
        } else {
          set({ kind: null, running: false, phase: "focus" });
        }
      },

      startFocus: () => set({ kind: "focus", running: true, startedAt: Date.now() }),

      stopFocus: () => {
        const s = get();
        if (s.kind !== "focus") return;
        const raw = Math.floor((Date.now() - s.startedAt) / 60000);
        // A stopwatch left running for hours is almost certainly forgotten: cap what gets logged.
        const minutes = Math.min(raw, MAX_FOCUS_MIN);
        set({ kind: null, running: false });
        if (raw > MAX_FOCUS_MIN) {
          useGame.getState().pushToast({ title: "Capped at 3 hours", body: "Long sessions are capped. Log extra time manually if you really studied.", tone: "info" });
        }
        if (minutes >= 1) {
          useGame.getState().addStudySession({ type: "focus", startedAt: new Date(s.startedAt).toISOString(), minutes });
        } else {
          useGame.getState().pushToast({ title: "Session too short", body: "Focus for at least a minute to log it.", tone: "info" });
        }
      },

      tick: () => {
        const s = get();
        if (s.kind !== "pomodoro" || !s.running) return;
        const now = Date.now();
        if (now < s.endsAt) return;
        if (s.phase === "focus") {
          // Guard first (synchronously), then record: safe against double calls.
          if (s.lastRecordedStart === s.startedAt) return;
          // Finished long ago while the app was closed: we can't know you studied, so don't award it.
          if (now - s.endsAt > STALE_GRACE_MS) {
            set({ lastRecordedStart: s.startedAt, kind: null, running: false, phase: "focus" });
            useGame.getState().pushToast({ title: "Pomodoro expired", body: "It ended while the app was closed, so it wasn't logged.", tone: "info" });
            return;
          }
          const breakEnd = s.endsAt + s.breakMin * 60000;
          set({
            lastRecordedStart: s.startedAt,
            phase: "break",
            startedAt: s.endsAt,
            endsAt: breakEnd,
            running: breakEnd > now,
            ...(breakEnd > now ? {} : { kind: null, phase: "focus" as PomoPhase }),
          });
          const g = useGame.getState();
          g.addStudySession({ type: "pomodoro", startedAt: new Date(s.startedAt).toISOString(), minutes: s.focusMin });
          g.pushToast({ title: "Focus complete!", body: `Take a ${s.breakMin} min break.`, tone: "unlock" });
          beep(true);
        } else {
          set({ kind: null, running: false, phase: "focus" });
          useGame.getState().pushToast({ title: "Break over", body: "Ready for another round?", tone: "info" });
          beep();
        }
      },
    }),
    {
      name: "ubc-quest-timer",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        focusMin: s.focusMin,
        breakMin: s.breakMin,
        kind: s.kind,
        phase: s.phase,
        running: s.running,
        startedAt: s.startedAt,
        endsAt: s.endsAt,
        remainingMs: s.remainingMs,
        lastRecordedStart: s.lastRecordedStart,
      }),
    },
  ),
);

/** Drives completion detection. Safe to mount in several places; recording is guarded in the store. */
export function useTimerTicker() {
  const active = useTimer((s) => s.kind !== null && s.running);
  useEffect(() => {
    if (!active) return;
    const tick = () => useTimer.getState().tick();
    tick();
    const id = setInterval(tick, 500);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [active]);
}

/** Current time in ms, refreshed on an interval while `enabled`. */
export function useNow(enabled: boolean, intervalMs = 250) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!enabled) return;
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [enabled, intervalMs]);
  return now;
}

/** ms to display: remaining for pomodoro, elapsed for focus. */
export function timerDisplayMs(s: Pick<TimerState, "kind" | "running" | "endsAt" | "remainingMs" | "startedAt">, now: number) {
  if (s.kind === "pomodoro") return s.running ? Math.max(0, s.endsAt - now) : s.remainingMs;
  if (s.kind === "focus") return Math.max(0, now - s.startedAt);
  return 0;
}

export function fmtClock(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(sec).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}
