"use client";

import { useMemo, useState } from "react";
import clsx from "clsx";
import { useShallow } from "zustand/react/shallow";
import { PanelHeader, Pill, SegmentedControl } from "@/components/ui";
import { MOCK_USERS, type LeaderboardEntry } from "@/data/mockUsers";
import { formatMinutes, levelInfo } from "@/lib/game";
import { selectStats, useGame } from "@/store/game";

type Category = "xp" | "quests" | "spots" | "study";

const CATEGORIES: { value: Category; label: string }[] = [
  { value: "xp", label: "XP" },
  { value: "quests", label: "Quests" },
  { value: "spots", label: "Time at spots" },
  { value: "study", label: "Study time" },
];

const METRIC: Record<Category, { get: (e: LeaderboardEntry) => number; format: (n: number) => string }> = {
  xp: { get: (e) => e.xp, format: (n) => `${n.toLocaleString()} XP` },
  quests: { get: (e) => e.questsCompleted, format: (n) => `${n} ${n === 1 ? "quest" : "quests"}` },
  spots: { get: (e) => e.minutesAtPlaces, format: formatMinutes },
  study: { get: (e) => e.studyMinutes, format: formatMinutes },
};

/** Podium medal colours and column heights, keyed by rank. */
const MEDALS: Record<1 | 2 | 3, { color: string; height: number }> = {
  1: { color: "#f2a900", height: 96 },
  2: { color: "#94a3b8", height: 72 },
  3: { color: "#cd7f32", height: 56 },
};

const VISIBLE_ROWS = 10;

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();
}

function Avatar({ name, color, size, ring }: { name: string; color: string; size: "sm" | "lg"; ring?: boolean }) {
  return (
    <div
      aria-hidden
      className={clsx(
        "grid shrink-0 place-items-center rounded-full font-display font-semibold text-white shadow-sm",
        size === "lg" ? "h-14 w-14 text-base" : "h-9 w-9 text-xs",
        ring && "ring-2 ring-accent ring-offset-2 ring-offset-surface-solid",
      )}
      style={{ background: color }}
    >
      {initials(name)}
    </div>
  );
}

function secondaryLine(entry: LeaderboardEntry, category: Category) {
  return category === "xp" ? `${entry.faculty} · Lv ${levelInfo(entry.xp).level}` : entry.faculty;
}

function PodiumSlot({
  entry,
  rank,
  category,
}: {
  entry: LeaderboardEntry;
  rank: 1 | 2 | 3;
  category: Category;
}) {
  const medal = MEDALS[rank];
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center">
      <div className="relative">
        <Avatar name={entry.isYou ? "You" : entry.name} color={entry.avatarColor} size="lg" ring={entry.isYou} />
        <span
          className="absolute -bottom-1 -right-1 grid h-6 w-6 place-items-center rounded-full text-[11px] font-bold text-slate-950 shadow"
          style={{ background: medal.color }}
        >
          {rank}
        </span>
      </div>
      <div className="mt-2 w-full truncate text-center text-sm font-semibold">{entry.isYou ? "You" : entry.name}</div>
      <div className="w-full truncate text-center text-[11px] text-muted">{secondaryLine(entry, category)}</div>
      <div className="text-xs font-semibold tabular-nums text-fg">{METRIC[category].format(METRIC[category].get(entry))}</div>
      <div
        className="mt-2 w-full rounded-t-xl border-t-4 bg-gradient-to-b from-surface-2 to-transparent"
        style={{ height: medal.height, borderColor: medal.color }}
      />
    </div>
  );
}

function RankRow({ entry, rank, category }: { entry: LeaderboardEntry; rank: number; category: Category }) {
  return (
    <li
      className={clsx(
        "flex items-center gap-3 rounded-xl border px-3 py-2",
        entry.isYou ? "border-accent bg-accent-soft ring-2 ring-accent/40" : "border-line bg-surface-2",
      )}
    >
      <span className="w-6 text-center text-xs font-semibold tabular-nums text-muted">{rank}</span>
      <Avatar name={entry.isYou ? "You" : entry.name} color={entry.avatarColor} size="sm" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 truncate text-sm font-medium">
          <span className="truncate">{entry.name}</span>
          {entry.isYou && <Pill tone="accent">You</Pill>}
        </div>
        <div className="truncate text-xs text-muted">{secondaryLine(entry, category)}</div>
      </div>
      <div className="shrink-0 text-sm font-semibold tabular-nums">{METRIC[category].format(METRIC[category].get(entry))}</div>
    </li>
  );
}

export function LeaderboardPanel() {
  const [category, setCategory] = useState<Category>("xp");

  // Primitive fields only, so useShallow can bail out of re-renders correctly.
  const me = useGame(
    useShallow((s) => {
      const stats = selectStats(s);
      return {
        name: s.displayName,
        color: s.avatarColor,
        xp: s.xp,
        questsCompleted: stats.questsCompleted,
        minutesAtPlaces: stats.minutesAtPlaces,
        studyMinutes: stats.studyMinutes,
        placesDiscovered: stats.placesDiscovered,
        streak: stats.streak.current,
      };
    }),
  );

  const entries = useMemo<LeaderboardEntry[]>(
    () => [
      ...MOCK_USERS,
      {
        id: "you",
        name: me.name,
        faculty: "Explorer",
        avatarColor: me.color,
        xp: me.xp,
        questsCompleted: me.questsCompleted,
        minutesAtPlaces: me.minutesAtPlaces,
        studyMinutes: me.studyMinutes,
        placesDiscovered: me.placesDiscovered,
        streak: me.streak,
        isYou: true,
      },
    ],
    [me],
  );

  const ranked = useMemo(() => {
    const get = METRIC[category].get;
    return [...entries].sort((a, b) => get(b) - get(a));
  }, [entries, category]);

  const [first, second, third] = ranked;
  const listRows = ranked.slice(3, VISIBLE_ROWS);
  const myIndex = ranked.findIndex((e) => e.isYou);
  const pinned = myIndex >= VISIBLE_ROWS ? ranked[myIndex] : undefined;

  return (
    <div className="flex flex-col pb-2">
      <PanelHeader title="Leaderboard" subtitle="Campus classmates, ranked" />

      <div className="px-5 pb-4">
        <SegmentedControl<Category> value={category} options={CATEGORIES} onChange={setCategory} />
      </div>

      <div className="px-5">
        {first && second && third && (
          <div className="flex items-end gap-2 rounded-2xl border border-line bg-surface-2 px-3 pb-0 pt-5">
            <PodiumSlot entry={second} rank={2} category={category} />
            <PodiumSlot entry={first} rank={1} category={category} />
            <PodiumSlot entry={third} rank={3} category={category} />
          </div>
        )}

        <ol className="mt-4 space-y-2">
          {listRows.map((e, i) => (
            <RankRow key={e.id} entry={e} rank={i + 4} category={category} />
          ))}
        </ol>

        {pinned && (
          <div className="mt-3">
            <div className="mb-2 flex items-center gap-2 text-[11px] text-muted">
              <span className="h-px flex-1 bg-line" />
              your rank
              <span className="h-px flex-1 bg-line" />
            </div>
            <ol>
              <RankRow entry={pinned} rank={myIndex + 1} category={category} />
            </ol>
          </div>
        )}
      </div>

      <p className="px-5 pb-4 pt-5 text-center text-[11px] leading-relaxed text-muted">
        Demo leaderboard with sample classmates — goes live when accounts launch.
      </p>
    </div>
  );
}
