"use client";

import { useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import { useShallow } from "zustand/react/shallow";
import { PanelHeader, SegmentedControl } from "@/components/ui";
import { auth, database, useCloud } from "@/lib/cloud";
import type { LeaderboardEntry } from "@/data/mockUsers";
import { formatMinutes, levelInfo } from "@/lib/game";
import { selectStats, useGame } from "@/store/game";

type Category = "xp" | "quests" | "spots" | "study";

const CATEGORIES: { value: Category; label: string }[] = [
  { value: "xp", label: "XP" },
  { value: "quests", label: "Quests" },
  { value: "spots", label: "At spots" },
  { value: "study", label: "Study time" },
];

const METRIC: Record<Category, { get: (e: LeaderboardEntry) => number; format: (n: number) => string }> = {
  xp: { get: (e) => e.xp, format: (n) => `${n.toLocaleString()} XP` },
  quests: { get: (e) => e.questsCompleted, format: (n) => `${n} ${n === 1 ? "quest" : "quests"}` },
  spots: { get: (e) => e.minutesAtPlaces, format: formatMinutes },
  study: { get: (e) => e.studyMinutes, format: formatMinutes },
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
        size === "lg" ? "h-14 w-14 text-base" : "size-9 text-xs",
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

function RankRow({ entry, rank, category }: { entry: LeaderboardEntry; rank: number; category: Category }) {
  return (
    <li
      className={clsx(
        "flex min-h-14 items-center gap-3 rounded-2xl border px-3 py-2",
        entry.isYou ? "border-accent/50 bg-accent-soft" : "border-line bg-surface-solid",
      )}
    >
      <span className={clsx("w-5 text-center text-sm font-semibold tabular-nums", rank <= 3 ? "text-gold" : "text-muted")}>{rank}</span>
      <Avatar name={entry.isYou ? "You" : entry.name} color={entry.avatarColor} size="sm" />
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium">
          {entry.name}
          {entry.isYou && <span className="ml-1.5 text-xs font-normal text-accent">You</span>}
        </div>
        <div className="truncate text-xs text-muted">{secondaryLine(entry, category)}</div>
      </div>
      <div className="shrink-0 text-sm font-semibold tabular-nums">{METRIC[category].format(METRIC[category].get(entry))}</div>
    </li>
  );
}

export function LeaderboardPanel() {
  const ready = useCloud(s => s.ready);
  const [others, setOthers] = useState<LeaderboardEntry[]>([]);
  const [listed,setListed] = useState(false);
  const [error,setError] = useState(false);
  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    async function load() {
      const {data,error} = await database().rpc("quest_ranks");
      if (cancelled) return;
      if (error) { setError(true); return; }
      const rows = data as LeaderboardEntry[];
      setListed(rows.some(r => r.isYou));
      setOthers(rows.filter(r => !r.isYou));
    }
    void load();
    return () => { cancelled = true; };
  }, [ready]);
  async function changeListing() {
    const {error} = await database().from("quest_saves").update({listed:!listed}).eq("owner",useCloud.getState().session!.user.id);
    setError(!!error);
    if (!error) setListed(!listed);
  }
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
        placesDiscovered: stats.placesVisited,
        streak: stats.streak.current,
      };
    }),
  );

  const entries = useMemo<LeaderboardEntry[]>(
    () => [
      ...(ready ? others : []),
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
    [me, others, ready],
  );

  const ranked = useMemo(() => {
    const get = METRIC[category].get;
    return [...entries].sort((a, b) => get(b) - get(a));
  }, [entries, category]);

  const top = ranked.slice(0, VISIBLE_ROWS);
  const myIndex = ranked.findIndex((e) => e.isYou);
  const pinned = myIndex >= VISIBLE_ROWS ? ranked[myIndex] : undefined;

  return (
    <div className="pb-6">
      <PanelHeader title="Leaderboard" subtitle={ready ? "Your standing among participating students" : "Personal stats · guest view"} />

      <div className="space-y-3 px-4">
        <SegmentedControl<Category> className="w-full" value={category} options={CATEGORIES} onChange={setCategory} />

        {ready && <button className="q-link" onClick={changeListing}>{listed ? "Leave leaderboard" : "Join leaderboard"}</button>}
        <ol className="space-y-2">
          {top.map((e, i) => (
            <RankRow key={e.id} entry={e} rank={i + 1} category={category} />
          ))}
        </ol>

        {pinned && (
          <>
            <div className="text-center text-xs text-muted">...</div>
            <ol>
              <RankRow entry={pinned} rank={myIndex + 1} category={category} />
            </ol>
          </>
        )}

        <p className="pt-2 text-center text-[11px] text-muted">{error ? "Ranking service unavailable" : ready ? "Participation shares your display name and totals with signed-in students." : auth ? "Sign in to join the leaderboard." : "Online rankings are offline."}</p>
      </div>
    </div>
  );
}
