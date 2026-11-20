"use client";

import clsx from "clsx";
import { Compass, Swords, Timer, Trophy, UserRound, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useGame, type PanelId } from "@/store/game";
import { useShallow } from "zustand/react/shallow";
import { QUESTS } from "@/data/quests";
import { computeStreak, questPeriodKey, questProgress } from "@/lib/game";

const ITEMS: { id: PanelId; label: string; Icon: typeof Compass }[] = [
  { id: "explore", label: "Explore", Icon: Compass },
  { id: "quests", label: "Quests", Icon: Swords },
  { id: "study", label: "Study", Icon: Timer },
  { id: "leaderboard", label: "Ranks", Icon: Trophy },
  { id: "profile", label: "Profile", Icon: UserRound },
];

function useClaimableCount() {
  const s = useGame(
    useShallow((s) => ({
      discovered: s.discovered,
      sessions: s.sessions,
      checkins: s.checkins,
      activeCheckIn: s.activeCheckIn,
      claimedQuests: s.claimedQuests,
      frozenDays: s.frozenDays,
    })),
  );
  const input = {
    discovered: s.discovered,
    sessions: s.sessions,
    checkins: s.activeCheckIn ? [s.activeCheckIn, ...s.checkins] : s.checkins,
    streak: computeStreak(s.sessions, s.frozenDays).current,
  };
  return QUESTS.filter((q) => !s.claimedQuests[questPeriodKey(q)] && questProgress(q, input).done).length;
}

export function NavRail() {
  const panel = useGame((s) => s.panel);
  const togglePanel = useGame((s) => s.togglePanel);
  const claimable = useClaimableCount();
  const { resolvedTheme, setTheme } = useTheme();
  const dark = resolvedTheme !== "light";

  return (
    <nav className="glass absolute bottom-4 left-4 top-4 z-30 flex w-[64px] flex-col items-center gap-1 rounded-3xl py-4">
      <div className="mb-3 grid size-10 place-items-center rounded-2xl bg-gradient-to-br from-accent to-xp font-display text-sm font-bold text-white shadow-lg shadow-accent/30">
        UQ
      </div>
      {ITEMS.map(({ id, label, Icon }) => (
        <button
          key={id}
          onClick={() => togglePanel(id)}
          aria-label={label}
          aria-pressed={panel === id}
          className={clsx(
            "group relative flex w-14 flex-col items-center gap-1 rounded-2xl py-2 text-[10px] font-medium transition",
            panel === id ? "bg-accent-soft text-accent" : "text-muted hover:bg-surface-2 hover:text-fg",
          )}
        >
          <Icon className="size-5" strokeWidth={2} />
          {label}
          {id === "quests" && claimable > 0 && (
            <span className="absolute right-1.5 top-1 grid size-4 place-items-center rounded-full bg-gold text-[9px] font-bold text-slate-950">
              {claimable}
            </span>
          )}
        </button>
      ))}
      <div className="flex-1" />
      <button
        onClick={() => setTheme(dark ? "light" : "dark")}
        aria-label="Toggle light/dark mode"
        className="grid size-10 place-items-center rounded-2xl text-muted transition hover:bg-surface-2 hover:text-fg"
      >
        {dark ? <Sun className="size-5" /> : <Moon className="size-5" />}
      </button>
    </nav>
  );
}
