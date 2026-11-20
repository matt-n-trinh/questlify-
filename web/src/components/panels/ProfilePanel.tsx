"use client";

import { useState } from "react";
import clsx from "clsx";
import { Compass, Flame, Gem, Library, type LucideIcon, Map, Moon, Timer, Utensils } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { Button, Card, PanelHeader, ProgressBar, Stat } from "@/components/ui";
import { PLACES, ZONES, placesInZone } from "@/data/places";
import { computeStreak, dayKey, formatMinutes, levelInfo, minutesByDay } from "@/lib/game";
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
        className="h-10 min-w-0 flex-1 rounded-xl border border-line bg-surface-solid px-3 text-sm outline-none transition focus:border-accent"
      />
      <Button type="submit" size="md" disabled={!dirty}>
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
        discovered: s.discovered,
        sessions: s.sessions,
        frozenDays: s.frozenDays,
        streakFreezes: s.streakFreezes,
        studyMinutes: stats.studyMinutes,
        minutesAtPlaces: stats.minutesAtPlaces,
        questsCompleted: stats.questsCompleted,
        placesDiscovered: stats.placesDiscovered,
        streakCurrent: stats.streak.current,
        streakBest: stats.streak.best,
      };
    }),
  );
  const setProfile = useGame((s) => s.setProfile);
  const applyStreakFreeze = useGame((s) => s.applyStreakFreeze);
  const resetProgress = useGame((s) => s.resetProgress);

  const level = levelInfo(p.xp);
  const discoveredSet = new Set(Object.keys(p.discovered));
  const discoveredPlaces = PLACES.filter((pl) => discoveredSet.has(pl.id));
  const countWhere = (pred: (pl: (typeof PLACES)[number]) => boolean) => discoveredPlaces.filter(pred).length;

  // Streak / freeze
  const yesterdayKey = dayKey(shiftDays(now, -1));
  const freezeUsedForYesterday = p.frozenDays.includes(yesterdayKey);
  const byDay = minutesByDay(p.sessions);
  const streak = computeStreak(p.sessions, p.frozenDays, now);
  const last14 = Array.from({ length: 14 }, (_, i) => {
    const d = shiftDays(now, i - 13);
    const key = dayKey(d);
    const minutes = byDay[key] ?? 0;
    return { key, minutes, label: d.toLocaleDateString(undefined, { weekday: "short" }) };
  });

  // Badges
  const libraryCount = countWhere((pl) => pl.category === "library");
  const foodCount = countWhere((pl) => pl.kind === "food");
  const legendaryCount = countWhere((pl) => pl.rarity === "legendary");
  const badges: BadgeDef[] = [
    { id: "first", title: "First Discovery", desc: "Find your first place", icon: Compass, earned: p.placesDiscovered >= 1 },
    {
      id: "owl",
      title: "Night Owl",
      desc: "Start a study session after 10pm",
      icon: Moon,
      earned: p.sessions.some((s) => new Date(s.startedAt).getHours() >= 22),
    },
    { id: "library", title: "Library Legend", desc: "Discover 4 libraries", icon: Library, earned: libraryCount >= 4 },
    { id: "streak7", title: "Week on Fire", desc: "Reach a 7-day streak", icon: Flame, earned: p.streakBest >= 7 },
    { id: "hours10", title: "10 Hours", desc: "Log 10 hours of study", icon: Timer, earned: p.studyMinutes >= 600 },
    { id: "explorer", title: "Explorer", desc: "Discover 25 places", icon: Map, earned: p.placesDiscovered >= 25 },
    { id: "legend", title: "Legendary Finder", desc: "Discover a legendary spot", icon: Gem, earned: legendaryCount >= 1 },
    { id: "foodie", title: "Foodie", desc: "Discover 8 food spots", icon: Utensils, earned: foodCount >= 8 },
  ];
  const badgesEarned = badges.filter((b) => b.earned).length;

  const recentXp = p.xpLog.slice(0, 10);

  return (
    <div className="flex flex-col gap-4 pb-6">
      <PanelHeader title="Profile" subtitle="Your campus record" />

      <div className="space-y-4 px-5">
        {/* Header */}
        <Card className="flex flex-col gap-4">
          <div className="flex items-center gap-4">
            <div
              aria-hidden
              className="grid h-16 w-16 shrink-0 place-items-center rounded-full font-display text-lg font-semibold text-white shadow-sm"
              style={{ background: p.avatarColor }}
            >
              {initials(p.displayName)}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate font-display text-lg font-semibold">{p.displayName}</div>
              <div className="text-xs text-muted">{level.title}</div>
            </div>
          </div>
          <NameEditor key={p.displayName} initial={p.displayName} onSave={(name) => setProfile(name, p.avatarColor)} />
          <div>
            <div className="mb-2 text-[11px] font-medium uppercase tracking-wider text-muted">Avatar colour</div>
            <div className="flex gap-2">
              {SWATCHES.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Use colour ${c}`}
                  aria-pressed={p.avatarColor === c}
                  onClick={() => setProfile(p.displayName, c)}
                  className={clsx(
                    "h-7 w-7 rounded-full transition hover:scale-110",
                    p.avatarColor === c && "ring-2 ring-fg ring-offset-2 ring-offset-surface-solid",
                  )}
                  style={{ background: c }}
                />
              ))}
            </div>
          </div>
        </Card>

        {/* Level */}
        <Card>
          <div className="flex items-end justify-between gap-3">
            <div>
              <div className="text-[11px] font-medium uppercase tracking-wider text-muted">Level {level.level}</div>
              <div className="font-display text-lg font-semibold">{level.title}</div>
            </div>
            <div className="text-right text-xs text-muted">{level.toNext.toLocaleString()} XP to next level</div>
          </div>
          <ProgressBar value={level.progress} tone="xp" className="mt-3" />
        </Card>

        {/* Stats */}
        <div className="grid grid-cols-2 gap-3">
          <Stat label="Total XP" value={p.xp.toLocaleString()} />
          <Stat label="Study time" value={formatMinutes(p.studyMinutes)} />
          <Stat label="Time at spots" value={formatMinutes(p.minutesAtPlaces)} />
          <Stat label="Places" value={`${p.placesDiscovered} / ${PLACES.length}`} hint="discovered" />
          <Stat label="Quests" value={p.questsCompleted} hint="completed" />
          <Stat label="Streak" value={`${p.streakCurrent}d`} hint={`best ${p.streakBest}d`} />
        </div>

        {/* Streak */}
        <Card className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 font-display text-lg font-semibold">
                <span aria-hidden>🔥</span>
                {streak.current}-day streak
              </div>
              <div className="text-xs text-muted">
                Freezes: <span className="font-semibold text-fg">{p.streakFreezes}</span> <span aria-hidden>❄️</span>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              disabled={p.streakFreezes <= 0 || freezeUsedForYesterday}
              onClick={() => applyStreakFreeze()}
            >
              Use freeze for yesterday
            </Button>
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {last14.map((day) => (
              <div key={day.key} className="flex flex-col items-center gap-1">
                <div
                  title={`${day.key}: ${day.minutes} min`}
                  className={clsx(
                    "aspect-square w-full rounded-md",
                    day.minutes >= 25 ? "bg-success" : day.minutes > 0 ? "bg-success/30" : "bg-surface-2 ring-1 ring-line",
                  )}
                />
                <span className="text-[9px] text-muted">{day.label.slice(0, 2)}</span>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-muted">Last 14 days. Green squares hit 25+ study minutes.</p>
        </Card>

        {/* Exploration by zone */}
        <Card className="space-y-3">
          <div className="font-display text-base font-semibold">Exploration by zone</div>
          {ZONES.map((z) => {
            const zonePlaces = placesInZone(z.id);
            const found = zonePlaces.filter((pl) => discoveredSet.has(pl.id)).length;
            return (
              <div key={z.id}>
                <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-medium">{z.name}</span>
                  <span className="tabular-nums text-muted">
                    {found} / {zonePlaces.length}
                  </span>
                </div>
                <ProgressBar value={zonePlaces.length ? found / zonePlaces.length : 0} />
              </div>
            );
          })}
        </Card>

        {/* Badges */}
        <div>
          <div className="mb-2 flex items-baseline justify-between">
            <div className="font-display text-base font-semibold">Badges</div>
            <div className="text-xs text-muted">
              {badgesEarned} / {badges.length} unlocked
            </div>
          </div>
          <ul className="grid grid-cols-2 gap-3">
            {badges.map((b) => {
              const Icon = b.icon;
              return (
                <li
                  key={b.id}
                  className={clsx(
                    "rounded-2xl border p-3 transition",
                    b.earned ? "border-gold/40 bg-gold/10" : "border-line bg-surface-2 opacity-50 grayscale",
                  )}
                >
                  <Icon className={clsx("h-5 w-5", b.earned ? "text-gold" : "text-muted")} aria-hidden />
                  <div className="mt-2 text-sm font-semibold leading-tight">{b.title}</div>
                  <div className="mt-0.5 text-[11px] leading-snug text-muted">{b.desc}</div>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Recent XP */}
        <Card className="space-y-2">
          <div className="font-display text-base font-semibold">Recent XP activity</div>
          {recentXp.length === 0 ? (
            <p className="text-sm text-muted">No XP yet. Check in somewhere to get started.</p>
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

        {/* Danger zone */}
        <Card className="space-y-3 border-danger/30">
          <div className="font-display text-base font-semibold text-danger">Danger zone</div>
          <p className="text-xs text-muted">Wipes XP, discoveries, sessions and streaks stored on this device.</p>
          <Button
            variant="danger"
            size="sm"
            onClick={() => {
              if (window.confirm("Reset all demo progress on this device? This cannot be undone.")) resetProgress();
            }}
          >
            Reset demo progress
          </Button>
        </Card>
      </div>
    </div>
  );
}
