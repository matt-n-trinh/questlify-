"use client";

import { useState } from "react";
import clsx from "clsx";
import {
  BookOpen,
  Coffee,
  Flame,
  MapPin,
  Pause,
  PenLine,
  Play,
  RotateCcw,
  SkipForward,
  Square,
  Timer as TimerIcon,
  Zap,
} from "lucide-react";
import { Button, Card, EmptyState, PanelHeader, Pill, ProgressBar, SectionTitle, SegmentedControl } from "@/components/ui";
import { PLACES, PLACE_BY_ID } from "@/data/places";
import { XP, computeStreak, dayKey, formatMinutes, startOfDay, studyXp } from "@/lib/game";
import type { StudyType } from "@/lib/types";
import { useGame } from "@/store/game";
import { fmtClock, timerDisplayMs, useNow, useTimer, useTimerTicker } from "@/store/timer";

type Mode = "pomodoro" | "focus" | "manual";

const STUDY_PLACES = PLACES.filter((p) => p.kind === "study" && p.type !== "building").sort((a, b) => a.name.localeCompare(b.name));

function relTime(iso: string, now: number) {
  const diff = Math.max(0, now - new Date(iso).getTime());
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return d === 1 ? "yesterday" : `${d}d ago`;
}

const TYPE_ICON: Record<StudyType, typeof TimerIcon> = { pomodoro: TimerIcon, focus: Zap, manual: PenLine };

function Chips({ value, options, onChange, suffix }: { value: number; options: number[]; onChange: (v: number) => void; suffix: string }) {
  return (
    <div className="flex gap-2">
      {options.map((o) => (
        <button
          key={o}
          type="button"
          onClick={() => onChange(o)}
          className={clsx(
            "h-10 min-w-12 rounded-lg border px-3 text-xs font-medium transition",
            value === o ? "border-accent/40 bg-accent-soft text-accent" : "border-line text-muted hover:text-fg",
          )}
        >
          {o}
          {suffix}
        </button>
      ))}
    </div>
  );
}

function Ring({ progress, children, tone }: { progress: number; children: React.ReactNode; tone: "accent" | "success" }) {
  const r = 92;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative mx-auto aspect-square w-full max-w-60">
      <svg viewBox="0 0 208 208" className="h-full w-full -rotate-90">
        <circle cx="104" cy="104" r={r} fill="none" strokeWidth="8" className="stroke-line" />
        <circle
          cx="104"
          cy="104"
          r={r}
          fill="none"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.max(0, Math.min(1, progress)))}
          className={clsx("transition-[stroke-dashoffset] duration-300", tone === "accent" ? "stroke-accent" : "stroke-success")}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
}

export function StudyPanel() {
  useTimerTicker();
  const t = useTimer();
  const sessions = useGame((s) => s.sessions);
  const frozenDays = useGame((s) => s.frozenDays);
  const activeCheckIn = useGame((s) => s.activeCheckIn);
  const [mode, setMode] = useState<Mode>(t.kind === "focus" ? "focus" : "pomodoro");

  const active = t.kind !== null && t.running;
  const now = useNow(true, active ? 250 : 15000);

  const todayKey = dayKey(new Date(now));
  const pomosToday = sessions.filter((s) => s.type === "pomodoro" && dayKey(s.startedAt) === todayKey).length;
  const streak = computeStreak(sessions, frozenDays, new Date(now));
  const todayMin = streak.todayMinutes;
  const place = activeCheckIn ? PLACE_BY_ID[activeCheckIn.placeId] : undefined;
  const boosted = !!place && place.kind === "study";

  const pomoActive = t.kind === "pomodoro";
  const phaseMs = (t.phase === "focus" ? t.focusMin : t.breakMin) * 60000;
  const displayMs = pomoActive ? timerDisplayMs(t, now) : t.focusMin * 60000;
  const isBreak = pomoActive && t.phase === "break";
  const progress = pomoActive ? 1 - displayMs / phaseMs : 0;
  const otherBusy = t.kind === "focus";

  return (
    <div className="pb-6">
      <PanelHeader
        title="Study"
        subtitle="Focus, log, and earn XP"
        right={
          <Pill tone={streak.current > 0 ? "gold" : "default"}>
            <Flame className="size-3" aria-hidden /> {streak.current}d
          </Pill>
        }
      />

      <div className="space-y-3 px-4">
        <SegmentedControl<Mode>
          className="w-full"
          value={mode}
          onChange={setMode}
          options={[
            { value: "pomodoro", label: "Pomodoro" },
            { value: "focus", label: "Focus" },
            { value: "manual", label: "Log" },
          ]}
        />

        {place ? (
          <div className="flex items-center gap-3 rounded-2xl bg-success/10 px-4 py-3 text-sm">
            <MapPin className="size-4 shrink-0 text-success" aria-hidden />
            <span className="min-w-0 truncate">
              Checked in at <span className="font-medium">{place.name}</span>
              {boosted && <span className="text-muted"> · {XP.checkedInMultiplier}× XP</span>}
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-3 rounded-2xl bg-surface-2 px-4 py-2">
            <span className="min-w-0 flex-1 text-sm text-muted">Check in at a study spot for {XP.checkedInMultiplier}× XP</span>
            <Button size="sm" variant="outline" className="h-10 shrink-0" onClick={() => useGame.getState().setPanel("explore")}>
              Find a study spot
            </Button>
          </div>
        )}

        {mode === "pomodoro" && (
          <Card className="px-4 py-6">
            <Ring progress={progress} tone={isBreak ? "success" : "accent"}>
              <div className="flex items-center gap-1.5 text-xs font-medium text-muted">
                {isBreak ? <Coffee className="size-3.5" aria-hidden /> : <BookOpen className="size-3.5" aria-hidden />}
                {pomoActive ? (isBreak ? "Break" : t.running ? "Focus" : "Paused") : "Ready"}
              </div>
              <div className="mt-1 font-display text-5xl font-semibold tabular-nums tracking-tight">{fmtClock(displayMs)}</div>
              <div className="mt-1 text-xs text-muted">
                {pomosToday} pomodoro{pomosToday === 1 ? "" : "s"} today
              </div>
            </Ring>

            <div className="mt-6 flex items-center justify-center gap-3">
              {!pomoActive ? (
                <Button size="lg" className="h-14 min-w-44 rounded-2xl text-base" disabled={otherBusy} onClick={() => t.startPomodoro()}>
                  <Play className="size-5" aria-hidden /> Start focus
                </Button>
              ) : (
                <>
                  <Button variant="outline" className="size-12 rounded-full p-0" aria-label="Reset" onClick={() => t.reset()}>
                    <RotateCcw className="size-4" aria-hidden />
                  </Button>
                  <Button
                    size="lg"
                    className="h-14 min-w-36 rounded-2xl text-base"
                    onClick={() => (t.running ? t.pause() : t.resume())}
                  >
                    {t.running ? <Pause className="size-5" aria-hidden /> : <Play className="size-5" aria-hidden />}
                    {t.running ? "Pause" : "Resume"}
                  </Button>
                  <Button variant="outline" className="size-12 rounded-full p-0" aria-label="Skip" onClick={() => t.skip()}>
                    <SkipForward className="size-4" aria-hidden />
                  </Button>
                </>
              )}
            </div>
            {otherBusy && <p className="mt-3 text-center text-xs text-muted">Stop your focus stopwatch to start a pomodoro.</p>}

            <div className="mt-6 space-y-3 border-t border-line pt-4">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-muted">Focus</span>
                <Chips value={t.focusMin} options={[15, 25, 50]} suffix="m" onChange={(v) => !pomoActive && t.setDurations(v, undefined)} />
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-muted">Break</span>
                <Chips value={t.breakMin} options={[5, 10]} suffix="m" onChange={(v) => !pomoActive && t.setDurations(undefined, v)} />
              </div>
            </div>
          </Card>
        )}

        {mode === "focus" && (
          <Card className="px-4 py-6 text-center">
            <div className="text-xs font-medium text-muted">Stopwatch</div>
            <div className="my-3 font-display text-6xl font-semibold tabular-nums tracking-tight">
              {fmtClock(t.kind === "focus" ? timerDisplayMs(t, now) : 0)}
            </div>
            <p className="mb-5 text-xs text-muted">Open-ended deep work. Minutes are logged when you stop.</p>
            {t.kind === "focus" ? (
              <Button size="lg" variant="danger" className="h-14 min-w-44 rounded-2xl text-base" onClick={() => t.stopFocus()}>
                <Square className="size-4" aria-hidden /> Stop &amp; log
              </Button>
            ) : (
              <Button size="lg" className="h-14 min-w-44 rounded-2xl text-base" disabled={pomoActive} onClick={() => t.startFocus()}>
                <Play className="size-5" aria-hidden /> Start
              </Button>
            )}
            {pomoActive && <p className="mt-3 text-xs text-muted">Reset your pomodoro first.</p>}
          </Card>
        )}

        {mode === "manual" && <ManualLog />}

        <Card>
          <div className="flex items-baseline justify-between">
            <div className="text-sm font-medium">Today</div>
            <div className="text-xs text-muted">
              <span className="font-display text-base font-semibold text-fg">{formatMinutes(todayMin)}</span> / {XP.minStreakMinutes}m goal
            </div>
          </div>
          <ProgressBar className="mt-3" value={todayMin / XP.minStreakMinutes} tone={todayMin >= XP.minStreakMinutes ? "success" : "accent"} />
          <p className="mt-2.5 text-xs text-muted">
            {todayMin >= XP.minStreakMinutes
              ? "Streak secured for today."
              : `${XP.minStreakMinutes - todayMin} more min keeps your streak alive.`}
            {" "}25 min = {studyXp(25, boosted, false)} XP{boosted ? " boosted" : ""}.
          </p>
        </Card>

        <div>
          <SectionTitle>Recent sessions</SectionTitle>
          {sessions.length === 0 ? (
            <EmptyState title="No sessions yet" body="Start a timer or log time to see it here." />
          ) : (
            <div className="space-y-2">
              {sessions.slice(0, 6).map((s) => {
                const I = TYPE_ICON[s.type];
                const pl = s.placeId ? PLACE_BY_ID[s.placeId] : undefined;
                return (
                  <div key={s.id} className="flex items-center gap-3 rounded-2xl border border-line bg-surface-solid px-3 py-2.5">
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
                      <I className="size-4" aria-hidden />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">
                        {formatMinutes(s.minutes)}
                        <span className="ml-1.5 text-xs font-normal capitalize text-muted">{s.type}</span>
                      </div>
                      <div className="truncate text-xs text-muted">{pl?.name ?? s.note ?? "Anywhere"}</div>
                    </div>
                    <div className="shrink-0 text-xs text-muted">{relTime(s.startedAt, now)}</div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ManualLog() {
  const [minutes, setMinutes] = useState("30");
  const [note, setNote] = useState("");
  const [placeId, setPlaceId] = useState("");
  const [day, setDay] = useState<"today" | "yesterday">("today");

  const n = Number(minutes);
  const valid = Number.isFinite(n) && n >= 5 && n <= 600;
  const field = "h-11 w-full rounded-xl border border-line bg-surface-2 px-3 text-base outline-none transition focus:border-accent/60";

  const submit = () => {
    if (!valid) return;
    const mins = Math.round(n);
    let start: Date;
    if (day === "today") {
      start = new Date(Math.max(startOfDay().getTime(), Date.now() - mins * 60000));
    } else {
      start = new Date();
      start.setDate(start.getDate() - 1);
      start.setHours(12, 0, 0, 0);
    }
    useGame.getState().addStudySession({
      type: "manual",
      startedAt: start.toISOString(),
      minutes: mins,
      placeId: placeId || undefined,
      note: note.trim() || undefined,
    });
    setNote("");
  };

  return (
    <Card className="space-y-3.5 p-4">
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-muted">Minutes (5–600)</span>
        <input type="number" min={5} max={600} value={minutes} onChange={(e) => setMinutes(e.target.value)} className={field} />
      </label>
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-muted">Note (optional)</span>
        <input type="text" value={note} onChange={(e) => setNote(e.target.value)} placeholder="CPSC 221 problem set" className={field} />
      </label>
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-muted">Where (optional)</span>
        <select value={placeId} onChange={(e) => setPlaceId(e.target.value)} className={field}>
          <option value="">Somewhere else</option>
          {STUDY_PLACES.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <div>
        <span className="mb-1 block text-xs font-medium text-muted">When</span>
        <SegmentedControl<"today" | "yesterday">
          value={day}
          onChange={setDay}
          options={[
            { value: "today", label: "Today" },
            { value: "yesterday", label: "Yesterday" },
          ]}
        />
      </div>
      <Button className="w-full" disabled={!valid} onClick={submit}>
        <PenLine className="h-4 w-4" /> Log session
      </Button>
      {!valid && <p className="text-xs text-danger">Enter between 5 and 600 minutes.</p>}
    </Card>
  );
}
