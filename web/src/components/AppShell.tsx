"use client";

import clsx from "clsx";
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Compass, Swords, Timer, DoorOpen, UserRound, LocateFixed, Loader2, Moon, Sun, Flame, LogOut, X, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useTheme } from "next-themes";
import { useShallow } from "zustand/react/shallow";
import { CrowdReport } from "./CrowdReport";
import { MapView } from "./map/MapView";
import { Toasts } from "./Toasts";
import { Onboarding } from "./Onboarding";
import { LevelUpCelebration } from "./LevelUpCelebration";
import { TimerChip } from "./TimerChip";
import { ExplorePanel } from "./panels/ExplorePanel";
import { StudyPanel } from "./panels/StudyPanel";
import { QuestHub, XpChip } from "./QuestHub";
import { AccountSync } from "./Account";
import { RoomsPanel } from "./panels/RoomsPanel";
import { ProfilePanel } from "./panels/ProfilePanel";
import { useGame, selectStats, type PanelId, type SheetSize } from "@/store/game";
import { PLACE_BY_ID } from "@/data/places";
import { QUESTS } from "@/data/quests";
import { computeStreak, questPeriodKey, questProgress } from "@/lib/game";
import { useLocation } from "@/lib/useLocation";
import { useIsDesktop } from "@/lib/useMedia";

const PANELS: Record<PanelId, () => React.ReactNode> = {
  explore: ExplorePanel,
  study: StudyPanel,
  quests: QuestHub,
  rooms: RoomsPanel,
  profile: ProfilePanel,
};

const TABS: { id: PanelId; label: string; Icon: typeof Compass }[] = [
  { id: "explore", label: "Explore", Icon: Compass },
  { id: "rooms", label: "Rooms", Icon: DoorOpen },
  { id: "study", label: "Study", Icon: Timer },
  { id: "quests", label: "Quests", Icon: Swords },
  { id: "profile", label: "Me", Icon: UserRound },
];

function useClaimableCount() {
  const s = useGame(
    useShallow((s) => ({
      visited: s.visited,
      sessions: s.sessions,
      checkins: s.checkins,
      activeCheckIn: s.activeCheckIn,
      claimedQuests: s.claimedQuests,
      frozenDays: s.frozenDays,
    })),
  );
  const input = {
    visited: s.visited,
    sessions: s.sessions,
    checkins: s.activeCheckIn ? [s.activeCheckIn, ...s.checkins] : s.checkins,
    streak: computeStreak(s.sessions, s.frozenDays).current,
  };
  return QUESTS.filter((q) => !s.claimedQuests[questPeriodKey(q)] && questProgress(q, input).done).length;
}

/** Scroll a panel container back to the top whenever the user opens a different tab / place. */
function useScrollReset(ref: React.RefObject<HTMLDivElement | null>) {
  const key = useGame((s) => `${s.panel}|${s.selectedPlaceId}|${s.selectedGroup?.key}`);
  useEffect(() => {
    ref.current?.scrollTo({ top: 0 });
  }, [key, ref]);
}

function useShortcuts() {
  const { resolvedTheme, setTheme } = useTheme();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector("dialog[open]")) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable)) return;
      const st = useGame.getState();
      if (!st.onboarded || st.celebration) return;
      const idx = ["1", "2", "3", "4", "5"].indexOf(e.key);
      if (idx >= 0) st.setPanel(TABS[idx].id);
      else if (e.key === "Escape") {
        if (st.selectedPlaceId) st.selectPlace(null);
        else if (st.selectedGroup) st.selectGroup(null);
        else if (window.innerWidth >= 768) st.setPanel(null);
      } else if (e.key === "/") {
        e.preventDefault();
        st.selectPlace(null);
        st.selectGroup(null);
        st.setPanel("explore");
        requestAnimationFrame(() => document.getElementById("place-search")?.focus());
      } else if (e.key.toLowerCase() === "t") setTheme(resolvedTheme === "dark" ? "light" : "dark");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [resolvedTheme, setTheme]);
}

export function AppShell() {
  const isDesktop = useIsDesktop();
  const rawPanel = useGame((s) => s.panel);
  const panel = rawPanel ?? "explore";
  const collapsed = isDesktop && rawPanel === null;
  const { status, start } = useLocation();
  useShortcuts();
  const Panel = PANELS[panel];
  const sidebarScroll = useRef<HTMLDivElement>(null);
  useScrollReset(sidebarScroll);

  return (
    <main className="relative h-dvh w-full overflow-hidden bg-bg">
      <MapView />

      {isDesktop ? (
        <>
          {collapsed ? (
            <CollapsedRail />
          ) : (
          <aside className="glass panel-in absolute bottom-4 left-4 top-4 z-20 flex w-[372px] flex-col overflow-hidden rounded-3xl">
            <SidebarHeader />
            <DesktopTabs />
            <div ref={sidebarScroll} key={panel} className="panel-in scroll-thin min-h-0 flex-1 overflow-y-auto">
              <Panel />
            </div>
          </aside>
          )}
          <div className="pointer-events-none absolute right-4 top-4 z-20 flex items-start gap-2">
            <StatusChips />
            <MapButtons status={status} onLocate={start} />
          </div>
        </>
      ) : (
        <>
          <MobileTopBar />
          <div className="pointer-events-none absolute right-3 top-[calc(max(12px,env(safe-area-inset-top))+56px)] z-20 flex flex-col items-end gap-2">
            <MapButtons status={status} onLocate={start} vertical />
          </div>
          <BottomSheet>
            <div key={panel} className="panel-in">
              <Panel />
            </div>
          </BottomSheet>
          <MobileTabBar />
        </>
      )}

      <AccountSync />
      <Toasts />
      <LevelUpCelebration />
      <Onboarding />
    </main>
  );
}

/* ------------------------------------------------------------------ */

function LogoMark({ className }: { className?: string }) {
  return (
    <div className={clsx("grid shrink-0 place-items-center rounded-xl bg-accent text-white", className)}>
      <svg viewBox="0 0 24 24" className="size-[58%]" fill="none" aria-hidden>
        <path d="M4 6.5 12 3l8 3.5-8 3.5-8-3.5Z" fill="currentColor" />
        <path d="M7 9v5c0 1.6 2.2 3 5 3s5-1.4 5-3V9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="18.5" cy="17.5" r="2.5" fill="#e8a400" />
      </svg>
    </div>
  );
}

function AvatarButton({ size = 36 }: { size?: number }) {
  const { xp, avatarColor, displayName } = useGame(useShallow((s) => ({ xp: s.xp, avatarColor: s.avatarColor, displayName: s.displayName })));
  const setPanel = useGame((s) => s.setPanel);
  const level = selectStats(useGame.getState()).level;
  const r = size / 2 - 2;
  const c = 2 * Math.PI * r;
  return (
    <button
      onClick={() => setPanel("profile")}
      className="relative grid shrink-0 place-items-center rounded-full"
      style={{ width: size, height: size }}
      aria-label={`Profile: ${displayName}, level ${level.level}`}
      title={`Level ${level.level} · ${level.title} · ${xp} XP`}
    >
      <svg viewBox={`0 0 ${size} ${size}`} className="absolute inset-0 -rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--border)" strokeWidth="2.5" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--xp)"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - level.progress)}
          className="transition-[stroke-dashoffset] duration-700"
        />
      </svg>
      <span
        className="grid place-items-center rounded-full text-[11px] font-bold text-white"
        style={{ background: avatarColor, width: size - 9, height: size - 9 }}
      >
        {level.level}
      </span>
    </button>
  );
}

function StreakBadge() {
  const { sessions, frozenDays } = useGame(useShallow((s) => ({ sessions: s.sessions, frozenDays: s.frozenDays })));
  const streak = computeStreak(sessions, frozenDays);
  return (
    <div
      className={clsx(
        "flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-semibold tabular-nums",
        streak.todayDone ? "bg-orange-500/12 text-orange-600 dark:text-orange-400" : "bg-surface-2 text-muted",
      )}
      title={`${streak.current}-day streak · ${streak.todayDone ? "today's 25 min done" : "study 25 min today to keep it"}`}
    >
      <Flame className="size-3.5" fill={streak.todayDone ? "currentColor" : "none"} />
      {streak.current}
    </div>
  );
}

function SidebarHeader() {
  return (
    <div className="flex items-center gap-3 border-b border-line px-4 py-3">
      <LogoMark className="size-9" />
      <div className="min-w-0 flex-1 leading-tight">
        <div className="font-display text-[15px] font-semibold tracking-tight">Questlify</div>
        <div className="text-[11px] text-muted">Study spots · food · rooms</div>
      </div>
      <StreakBadge />
      <AvatarButton />
      <button
        onClick={() => useGame.getState().setPanel(null)}
        className="grid size-8 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-fg"
        aria-label="Minimize panel"
        title="Minimize panel (Esc)"
      >
        <PanelLeftClose className="size-4" />
      </button>
    </div>
  );
}

/** Minimized sidebar: a slim vertical bar of icons; any icon reopens the panel. */
function CollapsedRail() {
  const setPanel = useGame((s) => s.setPanel);
  const claimable = useClaimableCount();
  return (
    <nav className="glass fade-in absolute left-4 top-4 z-20 flex w-14 flex-col items-center gap-1 rounded-2xl py-2" aria-label="Sections">
      <button onClick={() => setPanel("explore")} className="mb-1 grid size-10 place-items-center rounded-xl text-muted hover:bg-surface-2 hover:text-fg" aria-label="Expand panel" title="Expand panel">
        <PanelLeftOpen className="size-5" />
      </button>
      {TABS.map(({ id, label, Icon }) => (
        <button key={id} onClick={() => setPanel(id)} title={label} aria-label={label} className="relative grid size-10 place-items-center rounded-xl text-muted hover:bg-surface-2 hover:text-fg">
          <Icon className="size-5" />
          {id === "quests" && claimable > 0 && <span className="absolute right-1 top-1 size-2 rounded-full bg-gold" />}
        </button>
      ))}
    </nav>
  );
}

function DesktopTabs() {
  const panel = useGame((s) => s.panel) ?? "explore";
  const setPanel = useGame((s) => s.setPanel);
  const claimable = useClaimableCount();
  return (
    <nav className="flex gap-1 border-b border-line px-3 py-2" aria-label="Sections">
      {TABS.filter((t) => t.id !== "profile").map(({ id, label, Icon }, i) => (
        <button
          key={id}
          onClick={() => setPanel(id)}
          aria-current={panel === id ? "page" : undefined}
          title={`${label} (${i + 1})`}
          className={clsx(
            "relative flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl text-[13px] font-medium transition",
            panel === id ? "bg-accent-soft text-accent" : "text-muted hover:bg-surface-2 hover:text-fg",
          )}
        >
          <Icon className="size-4" />
          {label}
          {id === "quests" && claimable > 0 && (
            <span className="grid size-4 place-items-center rounded-full bg-gold text-[9px] font-bold text-slate-950">{claimable}</span>
          )}
        </button>
      ))}
    </nav>
  );
}

function StatusChips() {
  const active = useGame((s) => s.activeCheckIn);
  const checkOut = useGame((s) => s.checkOut);
  const selectPlace = useGame((s) => s.selectPlace);
  const place = active ? PLACE_BY_ID[active.placeId] : null;
  return (
    <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-2">
      <XpChip />
      <TimerChip />
      {place && (
        <div className="glass fade-in flex h-10 max-w-[260px] items-center gap-1 rounded-full pl-3 pr-1 text-sm">
          <span className="size-2 shrink-0 rounded-full bg-success" />
          <button onClick={() => selectPlace(place.id)} className="min-w-0 truncate px-1 font-medium" title="Show on map">
            {place.name}
          </button>
          <button
            onClick={checkOut}
            className="grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-danger"
            aria-label="Check out"
            title="Check out"
          >
            <LogOut className="size-4" />
          </button>
        </div>
      )}
    </div>
  );
}

function MapButtons({ status, onLocate, vertical }: { status: string; onLocate: () => void; vertical?: boolean }) {
  const { resolvedTheme, setTheme } = useTheme();
  const userLocation = useGame((s) => s.userLocation);
  const requestFlyTo = useGame((s) => s.requestFlyTo);
  const pushToast = useGame((s) => s.pushToast);
  const dark = resolvedTheme === "dark";
  const btn = "glass pointer-events-auto grid size-10 place-items-center rounded-full text-fg transition hover:text-accent active:scale-95";
  return (
    <div className={clsx("flex items-center gap-2", vertical && "flex-col items-end!")}>
      <CrowdReport status={status} onLocate={onLocate} />
      <button
        className={clsx(btn, status === "on" && "text-accent")}
        aria-label="Show my location"
        title="My location"
        onClick={() => {
          if (status === "denied") {
            pushToast({ title: "Location is blocked", body: "Allow location for this site in your browser settings.", tone: "warn" });
            return;
          }
          if (userLocation) requestFlyTo(userLocation, 17.2);
          else onLocate();
        }}
      >
        {status === "locating" ? <Loader2 className="size-[18px] animate-spin" /> : <LocateFixed className="size-[18px]" />}
      </button>
      <button className={btn} aria-label="Toggle dark mode" title="Theme (T)" onClick={() => setTheme(dark ? "light" : "dark")}>
        {dark ? <Sun className="size-[18px]" /> : <Moon className="size-[18px]" />}
      </button>
    </div>
  );
}

/* ---------------- phone ---------------- */

function MobileTopBar() {
  const search = useGame((s) => s.search);
  const setSearch = useGame((s) => s.setSearch);
  const setPanel = useGame((s) => s.setPanel);
  const setSheet = useGame((s) => s.setSheet);
  const selectPlace = useGame((s) => s.selectPlace);
  const selectGroup = useGame((s) => s.selectGroup);
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-30 px-3 pt-[max(12px,env(safe-area-inset-top))]">
      <div className="pointer-events-auto flex items-center gap-2">
        <div className="glass flex h-11 min-w-0 flex-1 items-center gap-2 rounded-full pl-1.5 pr-2">
          <LogoMark className="size-8 rounded-full" />
          <input
            id="place-search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onFocus={() => {
              setPanel("explore");
              selectPlace(null);
              selectGroup(null);
              setSheet("full");
            }}
            placeholder="Search rooms, food, buildings"
            className="h-full min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted"
            enterKeyHint="search"
          />
          {search && (
            <button onClick={() => setSearch("")} className="grid size-7 place-items-center rounded-full text-muted" aria-label="Clear search">
              <X className="size-4" />
            </button>
          )}
        </div>
        <div className="glass grid size-11 place-items-center rounded-full">
          <AvatarButton size={36} />
        </div>
      </div>
      <div className="mt-2 flex justify-start">
        <StatusChips />
      </div>
    </div>
  );
}

const SNAP: Record<SheetSize, number> = { peek: 0.24, half: 0.52, full: 0.88 };
/** Collapsed sheet shows the panel title + filter chips. */
const PEEK_PX = 178;

function BottomSheet({ children }: { children: React.ReactNode }) {
  const sheet = useGame((s) => s.sheet);
  const setSheet = useGame((s) => s.setSheet);
  const [drag, setDrag] = useState<number | null>(null);
  const start = useRef<{ y: number; h: number } | null>(null);
  const last = useRef<number | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  useScrollReset(scrollRef);
  const [vh, setVh] = useState(() => window.innerHeight);

  useEffect(() => {
    const on = () => setVh(window.innerHeight);
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);

  const tabBar = 64;
  const target = sheet === "peek" ? PEEK_PX : Math.round((vh - tabBar) * SNAP[sheet]);
  const height = drag ?? target;

  const onDown = (e: ReactPointerEvent) => {
    start.current = { y: e.clientY, h: height };
    last.current = height;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: ReactPointerEvent) => {
    if (!start.current) return;
    const next = Math.min(vh - tabBar - 40, Math.max(90, start.current.h + (start.current.y - e.clientY)));
    last.current = next;
    setDrag(next);
  };
  const onUp = () => {
    if (!start.current) return;
    const h = last.current ?? start.current.h;
    const moved = Math.abs(h - start.current.h) > 6;
    start.current = null;
    last.current = null;
    setDrag(null);
    if (!moved) {
      // tap on the handle cycles sizes
      setSheet(sheet === "peek" ? "half" : sheet === "half" ? "full" : "half");
      return;
    }
    const ratio = h / (vh - tabBar);
    const best = (Object.keys(SNAP) as SheetSize[]).reduce((a, b) => (Math.abs(SNAP[b] - ratio) < Math.abs(SNAP[a] - ratio) ? b : a));
    setSheet(best);
  };

  return (
    <section
      className={clsx(
        "glass absolute inset-x-0 z-20 flex flex-col rounded-t-3xl border-b-0",
        drag === null && "transition-[height] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
      )}
      style={{ bottom: `calc(${tabBar}px + env(safe-area-inset-bottom))`, height }}
      aria-label="Panel"
    >
      <div
        className="flex h-8 shrink-0 cursor-grab touch-none items-center justify-center active:cursor-grabbing"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        role="slider"
        aria-label="Resize panel"
        aria-valuetext={sheet}
        aria-valuenow={Math.round(SNAP[sheet] * 100)}
        aria-valuemin={20}
        aria-valuemax={88}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp") setSheet(sheet === "peek" ? "half" : "full");
          if (e.key === "ArrowDown") setSheet(sheet === "full" ? "half" : "peek");
        }}
      >
        <span className="h-1.5 w-10 rounded-full bg-line" />
      </div>
      <div ref={scrollRef} className={clsx("scroll-thin min-h-0 flex-1 overscroll-contain", sheet === "peek" ? "overflow-hidden" : "overflow-y-auto")}>
        {children}
      </div>
    </section>
  );
}

function MobileTabBar() {
  const panel = useGame((s) => s.panel) ?? "explore";
  const setPanel = useGame((s) => s.setPanel);
  const sheet = useGame((s) => s.sheet);
  const setSheet = useGame((s) => s.setSheet);
  const claimable = useClaimableCount();
  return (
    <nav
      className="absolute inset-x-0 bottom-0 z-30 flex h-[calc(64px+env(safe-area-inset-bottom))] items-stretch border-t border-line bg-surface-solid pb-[env(safe-area-inset-bottom)]"
      aria-label="Sections"
    >
      {TABS.map(({ id, label, Icon }) => {
        const active = panel === id;
        return (
          <button
            key={id}
            onClick={() => {
              if (active) setSheet(sheet === "peek" ? "half" : "peek");
              else setPanel(id);
            }}
            aria-current={active ? "page" : undefined}
            className={clsx("relative flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium", active ? "text-accent" : "text-muted")}
          >
            <Icon className="size-5" strokeWidth={active ? 2.4 : 2} />
            {label}
            {id === "quests" && claimable > 0 && (
              <span className="absolute right-[calc(50%-18px)] top-2 grid size-4 place-items-center rounded-full bg-gold text-[9px] font-bold text-slate-950">
                {claimable}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}
