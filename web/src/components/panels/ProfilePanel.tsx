"use client";

import { useEffect, useState } from "react";
import { Account } from "../Account";
import clsx from "clsx";
import { Coffee, Flame, Library, type LucideIcon, Map, MapPin, Moon, Sunrise, Timer } from "lucide-react";
import { useTheme } from "next-themes";
import { useShallow } from "zustand/react/shallow";
import { Button, Card, PanelHeader, ProgressBar, SectionTitle, SegmentedControl, Stat } from "@/components/ui";
import { KIND_META, PLACES, PLACE_BY_ID } from "@/data/places";
import type { PlaceKind } from "@/lib/types";
import { dayKey, formatMinutes, levelInfo, minutesByDay } from "@/lib/game";
import { selectStats, useGame } from "@/store/game";

const SWATCHES = ["#2563eb", "#f43f5e", "#f59e0b", "#10b981", "#8b5cf6", "#0ea5e9"];

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();
}

function shiftDays(d: Date, n: number) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

/** Keyed on the saved name so the draft resets whenever the saved name changes. */
function NameEditor({ initial, onSave }: { initial: string; onSave: (name: string) => void }) {
  const [draft, setDraft] = useState(initial);
  const trimmed = draft.trim();
  const dirty = trimmed.length > 0 && trimmed !== initial;

  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (dirty) onSave(trimmed.slice(0, 24));
      }}
    >
      <input
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        maxLength={24}
        aria-label="Display name"
        className="h-11 min-w-0 flex-1 rounded-xl border border-line bg-surface-2 px-3 text-base outline-none transition focus:border-accent"
      />
      <Button type="submit" className="h-11" disabled={!dirty}>
        Save
      </Button>
    </form>
  );
}

interface BadgeDef {
  id: string;
  title: string;
  desc: string;
  icon: LucideIcon;
  earned: boolean;
}

const THEMES = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "System" },
];

function Settings() {
  const demoMode = useGame((s) => s.demoMode);
  const setDemoMode = useGame((s) => s.setDemoMode);
  const resetProgress = useGame((s) => s.resetProgress);
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(id);
  }, []);

  return (
    <Card className="space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="text-sm font-medium">Demo mode</div>
          <p className="mt-0.5 text-xs leading-relaxed text-muted">
            Check in from anywhere. Handy for presenting. Turn off to require being within ~100 m (GPS).
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={demoMode}
          aria-label="Demo mode"
          onClick={() => setDemoMode(!demoMode)}
          className={clsx(
            "relative h-7 w-12 shrink-0 rounded-full transition",
            demoMode ? "bg-accent" : "bg-surface-2 ring-1 ring-line",
          )}
        >
          <span
            className={clsx(
              "absolute top-1 size-5 rounded-full bg-white shadow transition-all",
              demoMode ? "left-6" : "left-1",
            )}
          />
        </button>
      </div>
      <div>
        <div className="mb-1.5 text-sm font-medium">Theme</div>
        <SegmentedControl
          className="w-full"
          value={mounted ? (theme ?? "system") : "system"}
          options={THEMES}
          onChange={setTheme}
        />
      </div>
      <Button
        variant="outline"
        className="w-full text-danger"
        onClick={() => {
          if (window.confirm("Reset your progress, including your synced save if signed in? This cannot be undone.")) resetProgress();
        }}
      >
        Reset progress
      </Button>
    </Card>
  );
}

export function ProfilePanel() {
  // Fixed at mount; avoids calling Date.now() during render.
  const [now] = useState(() => new Date());

  const p = useGame(
    useShallow((s) => {
      const stats = selectStats(s);
      return {
        displayName: s.displayName,
        avatarColor: s.avatarColor,
        xp: s.xp,
        xpLog: s.xpLog,
        reports: s.reports,
        visited: s.visited,
        sessions: s.sessions,
        frozenDays: s.frozenDays,
        streakFreezes: s.streakFreezes,
        studyMinutes: stats.studyMinutes,
        minutesAtPlaces: stats.minutesAtPlaces,
        questsCompleted: stats.questsCompleted,
        placesVisited: stats.placesVisited,
        streakCurrent: stats.streak.current,
        streakBest: stats.streak.best,
      };
    }),
  );
  const setProfile = useGame((s) => s.setProfile);
  const applyStreakFreeze = useGame((s) => s.applyStreakFreeze);

  const level = levelInfo(p.xp);
  const visitedPlaces = Object.keys(p.visited)
    .map((id) => PLACE_BY_ID[id])
    .filter((pl): pl is (typeof PLACES)[number] => !!pl);
  const countKind = (k: PlaceKind) => visitedPlaces.filter((pl) => pl.kind === k).length;
  const totalKind = (k: PlaceKind) => PLACES.filter((pl) => pl.kind === k && pl.type !== "building").length;

  const yesterdayKey = dayKey(shiftDays(now, -1));
  const freezeUsedForYesterday = p.frozenDays.includes(yesterdayKey);
  const byDay = minutesByDay(p.sessions);
  const last14 = Array.from({ length: 14 }, (_, i) => {
    const d = shiftDays(now, i - 13);
    const key = dayKey(d);
    return { key, minutes: byDay[key] ?? 0, label: d.toLocaleDateString(undefined, { weekday: "short" }) };
  });

  const libraryCount = visitedPlaces.filter((pl) => pl.kind === "study" && pl.type === "library").length;
  const badges: BadgeDef[] = [
    { id:"scout", title:"Campus scout", desc:"Share a campus report",icon:MapPin,earned:p.reports >= 1 },
    { id:"guide", title:"Local guide", desc:"Share 25 campus reports",icon:Map,earned:p.reports >= 25 },
    { id:"hero", title:"Community hero", desc:"Share 100 campus reports",icon:Flame,earned:p.reports >= 100 },
    { id: "first", title: "First check-in", desc: "Visit your first spot", icon: MapPin, earned: p.placesVisited >= 1 },
    {
      id: "owl",
      title: "Night owl",
      desc: "Study after 10pm",
      icon: Moon,
      earned: p.sessions.some((s) => new Date(s.startedAt).getHours() >= 22),
    },
    {
      id: "early",
      title: "Early bird",
      desc: "Study before 8am",
      icon: Sunrise,
      earned: p.sessions.some((s) => new Date(s.startedAt).getHours() < 8),
    },
    { id: "library", title: "Library regular", desc: "Visit 3 libraries", icon: Library, earned: libraryCount >= 3 },
    { id: "streak7", title: "7-day streak", desc: "Study 7 days in a row", icon: Flame, earned: p.streakBest >= 7 },
    { id: "hours10", title: "10 hours", desc: "Study 10 hours total", icon: Timer, earned: p.studyMinutes >= 600 },
    { id: "explorer", title: "25 places", desc: "Visit 25 places", icon: Map, earned: p.placesVisited >= 25 },
    { id: "coffee", title: "Coffee lover", desc: "Visit 5 cafés", icon: Coffee, earned: countKind("cafe") >= 5 },
  ];
  const badgesEarned = badges.filter((b) => b.earned).length;
  const recentXp = p.xpLog.slice(0, 6);

  return (
    <div className="pb-6">
      <PanelHeader title="Profile" subtitle={level.title} />
      <div className="mb-3 px-4"><Account/></div>

      <div className="space-y-3 px-4">
        <Card className="space-y-4">
          <div className="flex items-center gap-3">
            <div
              aria-hidden
              className="grid size-14 shrink-0 place-items-center rounded-full font-display text-lg font-semibold text-white"
              style={{ background: p.avatarColor }}
            >
              {initials(p.displayName)}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate font-display text-base font-semibold">{p.displayName}</div>
              <div className="text-xs text-muted">
                Level {level.level} · {p.xp.toLocaleString()} XP
              </div>
            </div>
          </div>
          <div>
            <ProgressBar value={level.progress} tone="xp" />
            <div className="mt-1.5 text-xs text-muted">{level.toNext.toLocaleString()} XP to level {level.level + 1}</div>
          </div>
          <NameEditor key={p.displayName} initial={p.displayName} onSave={(name) => setProfile(name, p.avatarColor)} />
          <div className="flex flex-wrap gap-2.5">
            {SWATCHES.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Use colour ${c}`}
                aria-pressed={p.avatarColor === c}
                onClick={() => setProfile(p.displayName, c)}
                className={clsx(
                  "size-8 rounded-full transition",
                  p.avatarColor === c && "ring-2 ring-fg ring-offset-2 ring-offset-surface-solid",
                )}
                style={{ background: c }}
              />
            ))}
          </div>
        </Card>

        <div className="grid grid-cols-2 gap-3">
          <Stat label="Study time" value={formatMinutes(p.studyMinutes)} />
          <Stat label="Time at spots" value={formatMinutes(p.minutesAtPlaces)} />
          <Stat label="Places visited" value={`${p.placesVisited} / ${PLACES.filter(pl => pl.type !== "building").length}`} />
          <Stat label="Quests done" value={p.questsCompleted} />
        </div>

        <Card className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5 font-display text-base font-semibold">
                <Flame className="size-4 text-gold" aria-hidden /> {p.streakCurrent}-day streak
              </div>
              <div className="text-xs text-muted">
                Best {p.streakBest}d · {p.streakFreezes} freeze{p.streakFreezes === 1 ? "" : "s"}
              </div>
            </div>
            <Button
              variant="outline"
              className="h-10"
              disabled={p.streakFreezes <= 0 || freezeUsedForYesterday}
              onClick={() => applyStreakFreeze()}
            >
              Freeze yesterday
            </Button>
          </div>
          <div className="grid gap-1" style={{ gridTemplateColumns: "repeat(14, minmax(0, 1fr))" }}>
            {last14.map((day) => (
              <div
                key={day.key}
                title={`${day.key}: ${day.minutes} min`}
                className={clsx(
                  "aspect-square rounded-[4px]",
                  day.minutes >= 25 ? "bg-success" : day.minutes > 0 ? "bg-success/30" : "bg-surface-2",
                )}
              />
            ))}
          </div>
          <p className="text-[11px] text-muted">Last 14 days. Solid green = 25+ study minutes.</p>
        </Card>

        <Card className="space-y-3">
          <div className="text-sm font-medium">Visited by type</div>
          {(["study", "cafe", "food"] as const).map((k) => (
            <div key={k}>
              <div className="mb-1 flex items-baseline justify-between text-xs">
                <span className="font-medium">{KIND_META[k].label}</span>
                <span className="tabular-nums text-muted">
                  {countKind(k)} / {totalKind(k)}
                </span>
              </div>
              <ProgressBar value={totalKind(k) ? countKind(k) / totalKind(k) : 0} />
            </div>
          ))}
        </Card>

        <div>
          <SectionTitle right={<span className="text-[11px] text-muted">{badgesEarned} / {badges.length}</span>}>Badges</SectionTitle>
          <ul className="grid grid-cols-2 gap-2">
            {badges.map((b) => {
              const Icon = b.icon;
              return (
                <li
                  key={b.id}
                  className={clsx(
                    "rounded-2xl border p-3",
                    b.earned ? "border-gold/40 bg-gold/10" : "border-line bg-surface-solid opacity-50",
                  )}
                >
                  <Icon className={clsx("size-5", b.earned ? "text-amber-700 dark:text-gold" : "text-muted")} aria-hidden />
                  <div className="mt-2 text-sm font-medium leading-tight">{b.title}</div>
                  <div className="mt-0.5 text-[11px] leading-snug text-muted">{b.desc}</div>
                </li>
              );
            })}
          </ul>
        </div>

        <Card className="space-y-1">
          <div className="text-sm font-medium">Recent XP</div>
          {recentXp.length === 0 ? (
            <p className="pt-1 text-xs text-muted">No XP yet. Check in somewhere to get started.</p>
          ) : (
            <ul className="divide-y divide-line">
              {recentXp.map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-3 py-2">
                  <div className="min-w-0">
                    <div className="truncate text-sm">{e.reason}</div>
                    <div className="text-[11px] text-muted">
                      {new Date(e.at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                    </div>
                  </div>
                  <span className="shrink-0 text-sm font-semibold tabular-nums text-xp">+{e.amount}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div>
          <SectionTitle>Settings</SectionTitle>
          <Settings />
        </div>
      </div>
    </div>
  );
}
