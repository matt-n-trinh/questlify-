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
  Sparkles,
  Square,
  Timer as TimerIcon,
  Zap,
} from "lucide-react";
import { Button, Card, PanelHeader, Pill, ProgressBar, SegmentedControl } from "@/components/ui";
import { PLACES, PLACE_BY_ID } from "@/data/places";
import { XP, computeStreak, dayKey, formatMinutes, startOfDay, studyXp } from "@/lib/game";
import type { StudyType } from "@/lib/types";
import { useGame } from "@/store/game";
import { fmtClock, timerDisplayMs, useNow, useTimer, useTimerTicker } from "@/store/timer";

type Mode = "pomodoro" | "focus" | "manual";

const STUDY_PLACES = PLACES.filter((p) => p.kind === "study").sort((a, b) => a.name.localeCompare(b.name));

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
    <div className="flex gap-1.5">
      {options.map((o) => (
        <button
          key={o}
          onClick={() => onChange(o)}
          className={clsx(
            "rounded-lg border px-2.5 py-1 text-xs font-medium transition",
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
    <div className="relative mx-auto h-56 w-56">
      <svg viewBox="0 0 208 208" className="h-full w-full -rotate-90">
        <circle cx="104" cy="104" r={r} fill="none" strokeWidth="10" className="stroke-line" />
        <circle
          cx="104"
          cy="104"
          r={r}
          fill="none"
          strokeWidth="10"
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

  // ----- derived -----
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
          pomosToday > 0 ? (
            <Pill tone="accent">
              <TimerIcon className="h-3 w-3" /> {pomosToday} today
            </Pill>
          ) : undefined
        }
      />

      <div className="space-y-4 px-5">
        <SegmentedControl<Mode>
          value={mode}
          onChange={setMode}
          options={[
            { value: "pomodoro", label: "Pomodoro" },
            { value: "focus", label: "Focus" },
            { value: "manual", label: "Log manually" },
          ]}
        />

        {/* Context */}
        {place ? (
          <div className="flex items-center gap-3 rounded-2xl border border-success/25 bg-gradient-to-br from-success/15 to-transparent p-3.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-success/20 text-success">
              <Sparkles className="h-4 w-4" />
            </div>
            <div className="min-w-0 text-sm">
              <div className="truncate font-medium">Checked in at {place.name}</div>
              <div className="text-xs text-muted">
                {boosted ? `${XP.checkedInMultiplier}× XP boost active` : "Study at a study spot for the XP boost"}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface-2 p-3.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <MapPin className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1 text-xs text-muted">
              Check in at a study spot on the map for {XP.checkedInMultiplier}× XP
            </div>
            <Button size="sm" variant="outline" onClick={() => useGame.getState().setPanel("explore")}>
              Explore
            </Button>
          </div>
        )}

        {mode === "pomodoro" && (
          <Card className="bg-gradient-to-b from-accent-soft/60 to-surface-2 py-6">
            <Ring progress={progress} tone={isBreak ? "success" : "accent"}>
              <div className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-muted">
                {isBreak ? <Coffee className="h-3.5 w-3.5" /> : <BookOpen className="h-3.5 w-3.5" />}
                {pomoActive ? (isBreak ? "Break" : "Focus") : "Ready"}
              </div>
              <div className="mt-1 font-display text-5xl font-semibold tabular-nums tracking-tight">{fmtClock(displayMs)}</div>
              <div className="mt-1 text-xs text-muted">
                {pomoActive && !t.running ? "Paused" : `${pomosToday} pomodoro${pomosToday === 1 ? "" : "s"} today`}
              </div>
            </Ring>

            <div className="mt-5 flex items-center justify-center gap-2">
              {!pomoActive ? (
                <Button size="lg" disabled={otherBusy} onClick={() => t.startPomodoro()}>
                  <Play className="h-4 w-4" /> Start focus
                </Button>
              ) : (
                <>
                  <Button variant="outline" size="md" aria-label="Reset" onClick={() => t.reset()}>
                    <RotateCcw className="h-4 w-4" />
                  </Button>
                  {t.running ? (
                    <Button size="lg" onClick={() => t.pause()}>
                      <Pause className="h-4 w-4" /> Pause
                    </Button>
                  ) : (
                    <Button size="lg" onClick={() => t.resume()}>
                      <Play className="h-4 w-4" /> Resume
                    </Button>
                  )}
                  <Button variant="outline" size="md" aria-label="Skip" onClick={() => t.skip()}>
                    <SkipForward className="h-4 w-4" />
                  </Button>
                </>
              )}
            </div>
            {otherBusy && <p className="mt-3 text-center text-xs text-muted">Stop your focus stopwatch to start a pomodoro.</p>}

            <div className="mt-5 grid grid-cols-2 gap-3 border-t border-line pt-4">
              <div>
                <div className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-muted">Focus</div>
                <Chips value={t.focusMin} options={[15, 25, 50]} suffix="m" onChange={(v) => !pomoActive && t.setDurations(v, undefined)} />
              </div>
              <div>
                <div className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-muted">Break</div>
                <Chips value={t.breakMin} options={[5, 10]} suffix="m" onChange={(v) => !pomoActive && t.setDurations(undefined, v)} />
              </div>
            </div>
          </Card>
        )}

        {mode === "focus" && (
          <Card className="bg-gradient-to-b from-accent-soft/60 to-surface-2 py-6 text-center">
            <div className="text-xs font-medium uppercase tracking-wider text-muted">Stopwatch</div>
            <div className="my-3 font-display text-6xl font-semibold tabular-nums tracking-tight">
              {fmtClock(t.kind === "focus" ? timerDisplayMs(t, now) : 0)}
            </div>
            <p className="mb-5 text-xs text-muted">Open-ended deep work. Minutes are logged when you stop.</p>
            {t.kind === "focus" ? (
              <Button size="lg" variant="danger" onClick={() => t.stopFocus()}>
                <Square className="h-4 w-4" /> Stop &amp; log
              </Button>
            ) : (
              <Button size="lg" disabled={pomoActive} onClick={() => t.startFocus()}>
                <Play className="h-4 w-4" /> Start
              </Button>
            )}
            {pomoActive && t.kind !== "focus" && <p className="mt-3 text-xs text-muted">Reset your pomodoro first.</p>}
          </Card>
        )}

        {mode === "manual" && <ManualLog />}

        {/* Today summary */}
        <Card>
          <div className="flex items-center justify-between">
            <div className="text-sm font-medium">Today</div>
            <Pill tone={streak.current > 0 ? "gold" : "default"}>
              <Flame className="h-3 w-3" /> {streak.current}-day streak
            </Pill>
          </div>
          <div className="mt-3 flex items-baseline justify-between text-xs text-muted">
            <span>
              <span className="font-display text-lg font-semibold text-fg">{formatMinutes(todayMin)}</span> studied
            </span>
            <span>Goal {XP.minStreakMinutes}m</span>
          </div>
          <ProgressBar className="mt-2" value={todayMin / XP.minStreakMinutes} tone={todayMin >= XP.minStreakMinutes ? "success" : "accent"} />
          <p className="mt-3 text-xs text-muted">
            {todayMin >= XP.minStreakMinutes ? "Streak secured for today." : `${XP.minStreakMinutes - todayMin} more min keeps your streak alive.`}
          </p>
          <div className="mt-3 rounded-xl bg-xp/10 px-3 py-2 text-xs text-xp">
            <Zap className="mr-1 inline h-3 w-3" />
            25 min {boosted ? "boosted" : "of study"} = {studyXp(25, boosted, false)} XP
            {" · "}pomodoro = {studyXp(t.focusMin, boosted, true)} XP
          </div>
        </Card>

        {/* Recent */}
        <div>
          <div className="mb-2 text-sm font-medium">Recent sessions</div>
          {sessions.length === 0 ? (
            <Card className="text-center text-sm text-muted">No sessions yet. Start your first one!</Card>
          ) : (
            <div className="space-y-2">
              {sessions.slice(0, 8).map((s) => {
                const I = TYPE_ICON[s.type];
                const pl = s.placeId ? PLACE_BY_ID[s.placeId] : undefined;
                return (
                  <div key={s.id} className="flex items-center gap-3 rounded-2xl border border-line bg-surface-2 px-3 py-2.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
                      <I className="h-4 w-4" />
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
  const field = "h-10 w-full rounded-xl border border-line bg-surface-2 px-3 text-sm outline-none transition focus:border-accent/60";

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
    <Card className="space-y-3.5">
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
