"use client";

import { MapView } from "./map/MapView";
import { NavRail } from "./NavRail";
import { TopHud } from "./TopHud";
import { LocationControls } from "./LocationControls";
import { Toasts } from "./Toasts";
import { Onboarding } from "./Onboarding";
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

export function AppShell() {
  const panel = useGame((s) => s.panel);
  useLocationTracking();
  const Panel = panel ? PANELS[panel] : null;

  return (
    <main className="relative h-full w-full overflow-hidden bg-bg">
      <MapView />
      <NavRail />
      {Panel && (
        <aside
          key={panel}
          className="glass panel-in scroll-thin absolute bottom-4 left-[92px] top-4 z-20 w-[400px] overflow-y-auto rounded-3xl"
        >
          <Panel />
        </aside>
      )}
      <TopHud />
      <LocationControls />
      <Toasts />
      <Onboarding />
    </main>
  );
}
