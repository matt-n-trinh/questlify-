"use client";

import { useEffect, useMemo, useState, type ComponentType } from "react";
import clsx from "clsx";
import {
  Brain, Check, Clock, Coffee, Compass, Flame, Footprints, Gem, Landmark, Library, MapPin,
  Map as MapIcon, Shuffle, Sparkles, Timer, Trophy, Utensils, CalendarDays, Navigation, Users,
  type LucideProps,
} from "lucide-react";
import { Button, Card, PanelHeader, Pill, ProgressBar, SegmentedControl } from "@/components/ui";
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

const CATEGORY_TONE: Record<CampusEvent["category"], "default" | "accent" | "gold" | "success" | "xp" | "danger"> = {
  club: "accent", academic: "xp", social: "gold", sports: "danger", wellness: "success", food: "gold",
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
    return `resets Monday (${formatCountdown(next.getTime() - now.getTime())})`;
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

  const discovered = useGame((s) => s.discovered);
  const sessions = useGame((s) => s.sessions);
  const checkins = useGame((s) => s.checkins);
  const activeCheckIn = useGame((s) => s.activeCheckIn);
  const frozenDays = useGame((s) => s.frozenDays);
  const claimedQuests = useGame((s) => s.claimedQuests);
  const claimedEvents = useGame((s) => s.claimedEvents);

  const rows = useMemo(() => {
    const streak = computeStreak(sessions, frozenDays, now).current;
    const input = {
      discovered,
      sessions,
      checkins: activeCheckIn ? [activeCheckIn, ...checkins] : checkins,
      streak,
    };
    return QUESTS.map((quest) => {
      const progress = questProgress(quest, input, now);
      const claimed = Boolean(claimedQuests[questPeriodKey(quest, now)]);
      return { quest, progress, claimed };
    });
  }, [discovered, sessions, checkins, activeCheckIn, frozenDays, claimedQuests, now]);

  const readyCount = rows.filter((r) => r.progress.done && !r.claimed).length;

  const sections: { cadence: QuestCadence; title: string }[] = [
    { cadence: "daily", title: "Daily" },
    { cadence: "weekly", title: "Weekly" },
    { cadence: "story", title: "Story" },
  ];

  return (
    <div className="pb-6">
      <PanelHeader
        title="Quests"
        subtitle={readyCount > 0 ? `${readyCount} ready to claim` : "Complete goals to earn XP"}
        right={
          readyCount > 0 ? (
            <Pill tone="gold" className="animate-pulse">
              <Sparkles size={12} /> {readyCount} ready
            </Pill>
          ) : undefined
        }
      />
      <div className="px-5 pb-4">
        <SegmentedControl
          value={tab}
          onChange={setTab}
          options={[
            { value: "quests", label: "Quests" },
            { value: "events", label: "Events" },
          ]}
        />
      </div>

      {tab === "quests" ? (
        <div className="space-y-6 px-5">
          {sections.map((sec) => (
            <section key={sec.cadence}>
              <div className="mb-2 flex items-baseline justify-between">
                <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-muted">{sec.title}</h3>
                <span className="text-xs text-muted">{resetLabel(sec.cadence, now)}</span>
              </div>
              <div className="space-y-3">
                {rows
                  .filter((r) => r.quest.cadence === sec.cadence)
                  .map((r) => (
                    <QuestCard key={r.quest.id} {...r} discovered={discovered} />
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
  discovered,
}: {
  quest: Quest;
  progress: { current: number; target: number; done: boolean; ratio: number };
  claimed: boolean;
  discovered: Record<string, string>;
}) {
  const Icon = ICONS[quest.icon] ?? Sparkles;
  const ready = progress.done && !claimed;
  const unit = quest.goal.type === "studyMinutes" ? " min" : "";
  const goal = quest.goal;

  const goToPlace = (id: string) => {
    const g = useGame.getState();
    g.selectPlace(id, true);
    g.setPanel("explore");
  };

  return (
    <Card
      className={clsx(
        "relative overflow-hidden transition",
        claimed && "opacity-60",
        ready && "border-gold/60 shadow-[0_0_24px_-6px] shadow-gold/50",
      )}
    >
      <div className="flex items-start gap-3">
        <div
          className={clsx(
            "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
            claimed ? "bg-success/12 text-success" : ready ? "bg-gold/20 text-gold" : "bg-accent-soft text-accent",
          )}
        >
          {claimed ? <Check size={20} /> : <Icon size={20} />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h4 className="font-display text-[15px] font-semibold leading-tight">{quest.title}</h4>
            <Pill tone="xp" className="shrink-0">+{quest.xp} XP</Pill>
          </div>
          <p className="mt-1 text-xs text-muted">{quest.description}</p>
        </div>
      </div>

      {goal.type === "visit" && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {goal.placeIds.map((id) => {
            const p = PLACE_BY_ID[id];
            if (!p) return null;
            const seen = Boolean(discovered[id]);
            return (
              <button
                key={id}
                onClick={() => goToPlace(id)}
                title={`Show ${p.name} on the map`}
                className={clsx(
                  "inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[11px] font-medium transition hover:-translate-y-px",
                  seen
                    ? "border-success/30 bg-success/10 text-success"
                    : "border-line bg-surface text-fg hover:border-accent/50 hover:text-accent",
                )}
              >
                {seen ? <Check size={11} /> : <Navigation size={11} />}
                {p.name}
              </button>
            );
          })}
        </div>
      )}

      <div className="mt-3 flex items-center gap-3">
        <ProgressBar value={progress.ratio} tone={claimed ? "success" : ready ? "gold" : "accent"} className="flex-1" />
        <span className="text-xs font-medium tabular-nums text-muted">
          {progress.current}/{progress.target}
          {unit}
        </span>
      </div>

      {ready && (
        <Button
          variant="gold"
          size="md"
          className="mt-3 w-full animate-pulse font-semibold"
          onClick={() => useGame.getState().claimQuest(quest.id)}
        >
          <Sparkles size={16} /> Claim +{quest.xp} XP
        </Button>
      )}
      {claimed && (
        <div className="mt-2 flex items-center gap-1 text-xs font-medium text-success">
          <Check size={12} /> Claimed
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
        <h3 className="mb-2 font-display text-sm font-semibold uppercase tracking-wider text-muted">{title}</h3>
        <div className="space-y-3">
          {list.map((ev) => (
            <EventCard key={ev.id} ev={ev} isLive={eventStatus(ev, now) === "live"} done={Boolean(claimedEvents[ev.id])} />
          ))}
        </div>
      </section>
    );

  return (
    <div className="space-y-6 px-5">
      {events.length === 0 && (
        <Card className="text-center text-sm text-muted">
          <CalendarDays className="mx-auto mb-2" size={24} /> No events right now. Check back soon.
        </Card>
      )}
      {group("Live now", live)}
      {group("Upcoming", upcoming)}
      <p className="text-center text-[11px] text-muted">
        Sample events — real ones will come from UBC Events, AMS clubs and admin posts.
      </p>
    </div>
  );
}

function EventCard({ ev, isLive, done }: { ev: CampusEvent; isLive: boolean; done: boolean }) {
  const place = PLACE_BY_ID[ev.placeId];
  const start = new Date(ev.start);
  const end = new Date(ev.end);

  const showOnMap = () => {
    const g = useGame.getState();
    g.selectPlace(ev.placeId, true);
    g.setPanel("explore");
  };

  return (
    <Card className={clsx("transition", done && "opacity-70", isLive && !done && "border-danger/40")}>
      <div className="flex items-start justify-between gap-2">
        <h4 className="font-display text-[15px] font-semibold leading-tight">{ev.title}</h4>
        {isLive && !done && (
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-danger/12 px-2 py-0.5 text-[11px] font-bold text-danger">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-danger opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-danger" />
            </span>
            LIVE
          </span>
        )}
        {done && (
          <Pill tone="success" className="shrink-0">
            <Check size={11} /> Completed
          </Pill>
        )}
      </div>
      <div className="mt-1 flex items-center gap-1 text-xs text-muted">
        <Users size={12} /> {ev.host}
      </div>
      <p className="mt-2 text-xs text-muted">{ev.description}</p>

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <Pill tone={CATEGORY_TONE[ev.category]} className="capitalize">{ev.category}</Pill>
        <Pill tone="xp">+{ev.xp} XP</Pill>
      </div>

      <div className="mt-3 space-y-1 text-xs">
        <div className="flex items-center gap-1.5">
          <CalendarDays size={13} className="text-muted" />
          {dateFmt.format(start)}, {timeFmt.format(start)} – {timeFmt.format(end)}
        </div>
        <div className="flex items-center gap-1.5">
          <MapPin size={13} className="text-muted" />
          {place?.name ?? "Campus"}
        </div>
      </div>

      {!done && (
        <p className="mt-3 text-[11px] text-muted">Check in at the location while the event is live to complete it.</p>
      )}
      <Button variant="outline" size="sm" className="mt-3" onClick={showOnMap}>
        <Navigation size={14} /> Show on map
      </Button>
    </Card>
  );
}
