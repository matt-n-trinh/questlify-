"use client";

import { useState } from "react";
import { Zap } from "lucide-react";
import { useGame } from "@/store/game";
import { dayKey, levelInfo, minutesByDay } from "@/lib/game";
import { QuestsPanel } from "./panels/QuestsPanel";
import { LeaderboardPanel } from "./panels/LeaderboardPanel";
import { SegmentedControl } from "./ui";

export function XpChip() {
  const xp = useGame((s) => s.xp);
  const level = levelInfo(xp);
  return (
    <button
      onClick={() => useGame.getState().setPanel("quests")}
      aria-label={xp + " XP · " + level.toNext + " to next level. Open quests"}
      className="glass flex h-10 items-center gap-2 rounded-full px-3 text-xs font-semibold tabular-nums"
    >
      <Zap size={16} className="fill-gold text-gold" />
      <span className="grid gap-1">
        Lv {level.level} · {xp.toLocaleString()} XP
        <span className="h-1 overflow-hidden rounded-full bg-surface-2">
          <span className="block h-full bg-xp transition-all" style={{ width: level.progress * 100 + "%" }} />
        </span>
      </span>
    </button>
  );
}

export function QuestHub() {
  const [tab, setTab] = useState("missions");
  const xp = useGame((s) => s.xp);
  const sessions = useGame((s) => s.sessions);
  const today = minutesByDay(sessions)[dayKey(new Date())] ?? 0;
  const level = levelInfo(xp);
  return (
    <>
      <div className="space-y-3 px-4 pt-4">
        <div className="rounded-2xl bg-linear-to-br from-[#142f70] to-[#5436b6] p-4 text-white">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span>
              LEVEL {level.level} · {level.title}
            </span>
            <span>{xp.toLocaleString()} XP</span>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/20">
            <div
              className="h-full rounded-full bg-[#ffcb54] transition-all"
              style={{ width: level.progress * 100 + "%" }}
            />
          </div>
          <p className="mt-1.5 text-xs">
            {level.toNext} XP to level {level.level + 1}
          </p>
          <div className="mt-4 flex items-baseline justify-between">
            <strong className="font-display text-base">Daily focus</strong>
            <span className="text-xs">{today} min today</span>
          </div>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {[25, 60, 120].map((goal) => (
              <div key={goal} className="rounded-xl bg-white/10 p-2 text-center text-xs">
                {goal} min
                <strong className="mt-1 block text-[#ffdb79]">
                  {today >= goal ? "✓ Done" : "+" + goal + " XP"}
                </strong>
              </div>
            ))}
          </div>
        </div>
        <SegmentedControl
          className="w-full"
          value={tab}
          onChange={setTab}
          options={[
            { value: "missions", label: "Quests" },
            { value: "ranks", label: "Leaderboard" },
          ]}
        />
      </div>
      {tab === "missions" ? <QuestsPanel /> : <LeaderboardPanel />}
    </>
  );
}
