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

function Tip({ label, kbd }: { label: string; kbd: string }) {
  return (
    <span className="pointer-events-none absolute left-full top-1/2 z-50 ml-3 flex -translate-y-1/2 translate-x-[-4px] items-center gap-2 whitespace-nowrap rounded-xl border border-line bg-surface-solid px-2.5 py-1.5 text-xs font-medium text-fg opacity-0 shadow-lg transition duration-150 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100">
      {label}
      <kbd className="grid min-w-5 place-items-center rounded-md border border-line bg-surface-2 px-1 font-sans text-[10px] font-semibold text-muted">{kbd}</kbd>
    </span>
  );
}

export function NavRail() {
  const panel = useGame((s) => s.panel);
  const togglePanel = useGame((s) => s.togglePanel);
  const claimable = useClaimableCount();
  const { resolvedTheme, setTheme } = useTheme();
  const dark = resolvedTheme !== "light";
  const activeIdx = ITEMS.findIndex((i) => i.id === panel);

  return (
    <nav className="glass absolute bottom-4 left-4 top-4 z-30 flex w-[64px] flex-col items-center rounded-3xl py-3">
      <div className="mb-3 grid size-10 place-items-center rounded-2xl bg-gradient-to-br from-accent via-accent to-xp shadow-lg shadow-accent/30 ring-1 ring-white/20" title="UBC Quest">
        <svg viewBox="0 0 24 24" className="size-5" fill="none" aria-hidden>
          <circle cx="12" cy="12" r="7.5" stroke="white" strokeWidth="2" opacity="0.95" />
          <path d="M12 6.5l1.6 3.9 3.9 1.6-3.9 1.6L12 17.5l-1.6-3.9-3.9-1.6 3.9-1.6z" fill="#f2a900" />
        </svg>
      </div>
      <div className="relative flex flex-col gap-1">
        {/* animated active indicator */}
        <div
          aria-hidden
          className="absolute left-0 top-0 h-[54px] w-14 rounded-2xl bg-accent-soft ring-1 ring-accent/25 transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{ transform: `translateY(${Math.max(activeIdx, 0) * 58}px)`, opacity: activeIdx < 0 ? 0 : 1 }}
        />
        <div
          aria-hidden
          className="absolute -left-[3px] top-0 h-[54px] w-[3px] transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{ transform: `translateY(${Math.max(activeIdx, 0) * 58}px)`, opacity: activeIdx < 0 ? 0 : 1 }}
        >
          <div className="mt-[14px] h-[26px] w-[3px] rounded-full bg-accent" />
        </div>
        {ITEMS.map(({ id, label, Icon }, i) => (
          <button
            key={id}
            onClick={() => togglePanel(id)}
            aria-label={label}
            aria-pressed={panel === id}
            className={clsx(
              "group relative flex h-[54px] w-14 flex-col items-center justify-center gap-1 rounded-2xl text-[10px] font-medium transition-colors",
              panel === id ? "text-accent" : "text-muted hover:bg-surface-2 hover:text-fg",
            )}
          >
            <Icon className="size-5" strokeWidth={panel === id ? 2.3 : 2} />
            {label}
            {id === "quests" && claimable > 0 && (
              <span className="absolute right-1.5 top-1 grid size-4 place-items-center rounded-full bg-gold text-[9px] font-bold text-slate-950 shadow ring-2 ring-surface-solid">
                {claimable}
              </span>
            )}
            <Tip label={label} kbd={String(i + 1)} />
          </button>
        ))}
      </div>
      <div className="flex-1" />
      <button
        onClick={() => setTheme(dark ? "light" : "dark")}
        aria-label="Toggle light/dark mode"
        className="group relative grid size-10 place-items-center rounded-2xl text-muted transition hover:bg-surface-2 hover:text-fg"
      >
        {dark ? <Sun className="size-5" /> : <Moon className="size-5" />}
        <Tip label={dark ? "Light mode" : "Dark mode"} kbd="T" />
      </button>
    </nav>
  );
}
