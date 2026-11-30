"use client";

import { useEffect, useMemo, useState, type ComponentType } from "react";
import clsx from "clsx";
import {
  Brain, Check, Clock, Coffee, Compass, Flame, Footprints, Gem, Landmark, Library, MapPin,
  Map as MapIcon, Shuffle, Sparkles, Timer, Trophy, Utensils, CalendarDays, Navigation,
  type LucideProps,
} from "lucide-react";
import { Button, Card, EmptyState, PanelHeader, Pill, ProgressBar, SectionTitle, SegmentedControl } from "@/components/ui";
import { useGame } from "@/store/game";
import { QUESTS } from "@/data/quests";
import { getEvents, eventStatus } from "@/data/events";
import { PLACE_BY_ID } from "@/data/places";
import { computeStreak, questPeriodKey, questProgress, startOfDay, startOfWeek } from "@/lib/game";
import type { CampusEvent, Quest, QuestCadence } from "@/lib/types";

type IconType = ComponentType<LucideProps>;

const ICONS: Record<string, IconType> = {
  timer: Timer, clock: Clock, "map-pin": MapPin, trophy: Trophy, shuffle: Shuffle, coffee: Coffee,
  footprints: Footprints, library: Library, map: MapIcon, landmark: Landmark, gem: Gem,
  compass: Compass, utensils: Utensils, flame: Flame, brain: Brain,
};

function formatCountdown(ms: number) {
  const mins = Math.max(0, Math.floor(ms / 60000));
  const d = Math.floor(mins / 1440);
  const h = Math.floor((mins % 1440) / 60);
  const m = mins % 60;
  return d > 0 ? `${d}d ${h}h` : `${h}h ${m}m`;
}

function resetLabel(cadence: QuestCadence, now: Date) {
  if (cadence === "daily") {
    const next = startOfDay(now);
    next.setDate(next.getDate() + 1);
    return `resets in ${formatCountdown(next.getTime() - now.getTime())}`;
  }
  if (cadence === "weekly") {
    const next = startOfWeek(now);
    next.setDate(next.getDate() + 7);
    return `resets in ${formatCountdown(next.getTime() - now.getTime())}`;
  }
  return "one-time";
}

const dateFmt = new Intl.DateTimeFormat("en-CA", { weekday: "short", month: "short", day: "numeric" });
const timeFmt = new Intl.DateTimeFormat("en-CA", { hour: "numeric", minute: "2-digit" });

export function QuestsPanel() {
  const [tab, setTab] = useState<"quests" | "events">("quests");
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(t);
  }, []);

  const visited = useGame((s) => s.visited);
  const sessions = useGame((s) => s.sessions);
  const checkins = useGame((s) => s.checkins);
  const activeCheckIn = useGame((s) => s.activeCheckIn);
  const frozenDays = useGame((s) => s.frozenDays);
  const claimedQuests = useGame((s) => s.claimedQuests);
  const claimedEvents = useGame((s) => s.claimedEvents);

  const rows = useMemo(() => {
    const input = {
      visited,
      sessions,
      checkins: activeCheckIn ? [activeCheckIn, ...checkins] : checkins,
      streak: computeStreak(sessions, frozenDays, now).current,
    };
    return QUESTS.map((quest) => ({
      quest,
      progress: questProgress(quest, input, now),
      claimed: Boolean(claimedQuests[questPeriodKey(quest, now)]),
    }));
  }, [visited, sessions, checkins, activeCheckIn, frozenDays, claimedQuests, now]);

  const readyCount = rows.filter((r) => r.progress.done && !r.claimed).length;

  const sections: { cadence: QuestCadence; title: string }[] = [
    { cadence: "daily", title: "Daily" },
    { cadence: "weekly", title: "Weekly" },
    { cadence: "story", title: "Milestones" },
  ];

  return (
    <div className="pb-6">
      <PanelHeader
        title="Quests"
        subtitle={readyCount > 0 ? `${readyCount} ready to claim` : "Complete goals to earn XP"}
      />
      <div className="px-4 pb-3">
        <SegmentedControl
          className="w-full"
          value={tab}
          onChange={setTab}
          options={[
            { value: "quests", label: "Quests" },
            { value: "events", label: "Events" },
          ]}
        />
      </div>

      {tab === "quests" ? (
        <div className="space-y-4 px-4">
          {sections.map((sec) => (
            <section key={sec.cadence}>
              <SectionTitle right={<span className="text-[11px] text-muted">{resetLabel(sec.cadence, now)}</span>}>
                {sec.title}
              </SectionTitle>
              <div className="space-y-2">
                {rows
                  .filter((r) => r.quest.cadence === sec.cadence)
                  .map((r) => (
                    <QuestCard key={r.quest.id} {...r} visited={visited} />
                  ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <EventsTab now={now} claimedEvents={claimedEvents} />
      )}
    </div>
  );
}

function QuestCard({
  quest,
  progress,
  claimed,
  visited,
}: {
  quest: Quest;
  progress: { current: number; target: number; done: boolean; ratio: number };
  claimed: boolean;
  visited: Record<string, string>;
}) {
  const Icon = ICONS[quest.icon] ?? Sparkles;
  const ready = progress.done && !claimed;
  const unit = quest.goal.type === "studyMinutes" ? " min" : "";
  const goal = quest.goal;

  return (
    <Card className={clsx("space-y-3", claimed && "opacity-60", ready && "border-gold/60")}>
      <div className="flex items-start gap-3">
        <div
          className={clsx(
            "flex size-10 shrink-0 items-center justify-center rounded-xl",
            claimed ? "bg-success/12 text-success" : ready ? "bg-gold/20 text-amber-700 dark:text-gold" : "bg-accent-soft text-accent",
          )}
        >
          {claimed ? <Check size={18} aria-hidden /> : <Icon size={18} aria-hidden />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h4 className="text-sm font-semibold leading-snug">{quest.title}</h4>
            <span className="shrink-0 text-xs font-medium tabular-nums text-xp">+{quest.xp} XP</span>
          </div>
          <p className="mt-0.5 text-xs leading-relaxed text-muted">{quest.description}</p>
        </div>
      </div>

      {goal.type === "visit" && (
        <div className="flex flex-wrap gap-1.5">
          {goal.placeIds.map((id) => {
            const p = PLACE_BY_ID[id];
            if (!p) return null;
            const seen = Boolean(visited[id]);
            return (
              <button
                key={id}
                type="button"
                onClick={() => useGame.getState().selectPlace(id)}
                className={clsx(
                  "inline-flex h-8 max-w-full items-center gap-1 rounded-full px-3 text-xs font-medium transition active:scale-[0.97]",
                  seen ? "bg-success/12 text-success" : "bg-surface-2 text-fg hover:text-accent",
                )}
              >
                {seen ? <Check size={12} aria-hidden /> : <Navigation size={12} aria-hidden />}
                <span className="truncate">{p.name}</span>
              </button>
            );
          })}
        </div>
      )}

      {!claimed && (
        <div className="flex items-center gap-3">
          <ProgressBar value={progress.ratio} tone={ready ? "gold" : "accent"} className="flex-1" />
          <span className="text-xs font-medium tabular-nums text-muted">
            {progress.current}/{progress.target}
            {unit}
          </span>
        </div>
      )}

      {ready && (
        <Button variant="gold" className="h-11 w-full" onClick={() => useGame.getState().claimQuest(quest.id)}>
          Claim +{quest.xp} XP
        </Button>
      )}
      {claimed && (
        <div className="flex items-center gap-1 text-xs font-medium text-success">
          <Check size={12} aria-hidden /> Claimed
        </div>
      )}
    </Card>
  );
}

function EventsTab({ now, claimedEvents }: { now: Date; claimedEvents: Record<string, string> }) {
  const events = useMemo(
    () =>
      getEvents()
        .filter((e) => eventStatus(e, now) !== "ended")
        .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime()),
    [now],
  );
  const live = events.filter((e) => eventStatus(e, now) === "live");
  const upcoming = events.filter((e) => eventStatus(e, now) === "upcoming");

  const group = (title: string, list: CampusEvent[]) =>
    list.length > 0 && (
      <section>
        <SectionTitle>{title}</SectionTitle>
        <div className="space-y-2">
          {list.map((ev) => (
            <EventCard key={ev.id} ev={ev} isLive={eventStatus(ev, now) === "live"} done={Boolean(claimedEvents[ev.id])} />
          ))}
        </div>
      </section>
    );

  return (
    <div className="space-y-4 px-4">
      {events.length === 0 && (
        <EmptyState icon={<CalendarDays size={22} />} title="No events right now" body="Check back soon." />
      )}
      {group("Live now", live)}
      {group("Upcoming", upcoming)}
      <p className="text-center text-[11px] text-muted">Sample events. Real ones will come from UBC Events and AMS clubs.</p>
    </div>
  );
}

function EventCard({ ev, isLive, done }: { ev: CampusEvent; isLive: boolean; done: boolean }) {
  const place = PLACE_BY_ID[ev.placeId];
  const start = new Date(ev.start);
  const end = new Date(ev.end);

  return (
    <Card className={clsx("space-y-2", done && "opacity-70")}>
      <div className="flex items-start justify-between gap-2">
        <h4 className="text-sm font-semibold leading-snug">{ev.title}</h4>
        {isLive && !done && <Pill tone="danger">Live</Pill>}
        {done && (
          <Pill tone="success">
            <Check size={11} aria-hidden /> Done
          </Pill>
        )}
      </div>
      <p className="text-xs leading-relaxed text-muted">{ev.description}</p>
      <div className="space-y-1 text-xs text-muted">
        <div className="flex items-center gap-1.5">
          <CalendarDays size={13} aria-hidden />
          {dateFmt.format(start)}, {timeFmt.format(start)} – {timeFmt.format(end)}
        </div>
        <div className="flex items-center gap-1.5">
          <MapPin size={13} aria-hidden />
          <span className="truncate">{place?.name ?? "Campus"}</span>
          <span className="ml-auto shrink-0 font-medium text-xp">+{ev.xp} XP</span>
        </div>
      </div>
      {!done && <p className="text-[11px] text-muted">Check in there while it is live to complete it.</p>}
      <Button variant="outline" className="h-10 w-full" onClick={() => useGame.getState().selectPlace(ev.placeId)}>
        <Navigation size={14} aria-hidden /> Show on map
      </Button>
    </Card>
  );
}
