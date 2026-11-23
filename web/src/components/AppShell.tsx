"use client";

import { useEffect } from "react";
import { X } from "lucide-react";
import { useTheme } from "next-themes";
import { MapView } from "./map/MapView";
import { MysteryCompass } from "./map/MysteryCompass";
import { NavRail } from "./NavRail";
import { TopHud } from "./TopHud";
import { LocationControls } from "./LocationControls";
import { Toasts } from "./Toasts";
import { Onboarding } from "./Onboarding";
import { LevelUpCelebration } from "./LevelUpCelebration";
import { ExplorePanel } from "./panels/ExplorePanel";
import { StudyPanel } from "./panels/StudyPanel";
import { QuestsPanel } from "./panels/QuestsPanel";
import { LeaderboardPanel } from "./panels/LeaderboardPanel";
import { ProfilePanel } from "./panels/ProfilePanel";
import { useGame, type PanelId } from "@/store/game";
import { useLocationTracking } from "@/lib/useLocationTracking";

const PANELS: Record<PanelId, () => React.ReactNode> = {
  explore: ExplorePanel,
  quests: QuestsPanel,
  study: StudyPanel,
  leaderboard: LeaderboardPanel,
  profile: ProfilePanel,
};

const KEY_PANELS: Record<string, PanelId> = {
  "1": "explore",
  "2": "quests",
  "3": "study",
  "4": "leaderboard",
  "5": "profile",
};

function useShortcuts() {
  const { resolvedTheme, setTheme } = useTheme();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable)) return;
      const st = useGame.getState();
      if (!st.onboarded) return;
      const k = e.key.toLowerCase();
      if (KEY_PANELS[k]) st.togglePanel(KEY_PANELS[k]);
      else if (k === "escape") {
        if (st.celebration) return;
        st.setPanel(null);
      } else if (k === "t") setTheme(resolvedTheme === "light" ? "dark" : "light");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [resolvedTheme, setTheme]);
}

export function AppShell() {
  const panel = useGame((s) => s.panel);
  const setPanel = useGame((s) => s.setPanel);
  useLocationTracking();
  useShortcuts();
  const Panel = panel ? PANELS[panel] : null;

  return (
    <main className="relative h-full w-full overflow-hidden bg-bg">
      <MapView />
      <NavRail />
      {Panel && (
        <aside
          key={panel}
          className="glass panel-in absolute bottom-4 left-[92px] top-4 z-20 w-[400px] overflow-hidden rounded-3xl"
        >
          <div className="scroll-thin h-full overflow-y-auto">
            <Panel />
          </div>
          <button
            onClick={() => setPanel(null)}
            aria-label="Close panel"
            title="Close (Esc)"
            className="absolute right-3 top-3 z-10 grid size-8 place-items-center rounded-xl border border-line bg-surface-solid/80 text-muted shadow-sm backdrop-blur transition hover:bg-surface-2 hover:text-fg active:scale-95"
          >
            <X className="size-4" />
          </button>
        </aside>
      )}
      <TopHud />
      <LocationControls />
      <MysteryCompass />
      <Toasts />
      <LevelUpCelebration />
      <Onboarding />
    </main>
  );
}
