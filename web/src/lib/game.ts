import { PLACE_BY_ID } from "@/data/places";
import type { CheckIn, Place, Quest, StudySession } from "./types";

// ---------------- XP & levels ----------------

export const XP = {
  perStudyMinute: 2,
  checkedInMultiplier: 1.5,
  pomodoroBonus: 10,
  checkIn: 20,
  /** bonus the first time you check in somewhere new */
  newPlace: 30,
  minStreakMinutes: 25,
};

/** Total XP needed to reach `level` (level 1 = 0 XP). 100, 300, 600, 1000, ... */
export function xpForLevel(level: number) {
  return 50 * level * (level - 1);
}

export function levelInfo(totalXp: number) {
  let level = 1;
  while (xpForLevel(level + 1) <= totalXp) level++;
  const floor = xpForLevel(level);
  const ceil = xpForLevel(level + 1);
  return {
    level,
    title: titleForLevel(level),
    intoLevel: totalXp - floor,
    levelSpan: ceil - floor,
    progress: (totalXp - floor) / (ceil - floor),
    toNext: ceil - totalXp,
  };
}

const TITLES: [number, string][] = [
  [1, "Fresh Thunderbird"],
  [3, "Main Mall Wanderer"],
  [5, "Library Regular"],
  [8, "Study Spot Scout"],
  [12, "Koerner Night Owl"],
  [16, "Campus Cartographer"],
  [20, "IKB Legend"],
  [30, "Tuum Est Grandmaster"],
];

export function titleForLevel(level: number) {
  let t = TITLES[0][1];
  for (const [lvl, name] of TITLES) if (level >= lvl) t = name;
  return t;
}

export function studyXp(minutes: number, checkedInAtStudySpot: boolean, isPomodoro: boolean) {
  const base = minutes * XP.perStudyMinute * (checkedInAtStudySpot ? XP.checkedInMultiplier : 1);
  return Math.round(base + (isPomodoro ? XP.pomodoroBonus : 0));
}

// ---------------- Dates ----------------

export function dayKey(d: Date | string) {
  const x = typeof d === "string" ? new Date(d) : d;
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
}

export function startOfWeek(now = new Date()) {
  const d = new Date(now);
  const day = (d.getDay() + 6) % 7; // Monday = 0
  d.setDate(d.getDate() - day);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function startOfDay(now = new Date()) {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d;
}

/** Key identifying the current period of a quest so daily/weekly quests can be re-claimed. */
export function questPeriodKey(q: Quest, now = new Date()) {
  if (q.cadence === "daily") return `${q.id}@${dayKey(now)}`;
  if (q.cadence === "weekly") return `${q.id}@w${dayKey(startOfWeek(now))}`;
  return q.id;
}

// ---------------- Streaks ----------------

export function minutesByDay(sessions: StudySession[]) {
  const map: Record<string, number> = {};
  for (const s of sessions) map[dayKey(s.startedAt)] = (map[dayKey(s.startedAt)] ?? 0) + s.minutes;
  return map;
}

/**
 * Current streak = consecutive days (ending today, or yesterday if today isn't done yet)
 * with >= 25 study minutes. Days in `frozenDays` count as kept.
 */
export function computeStreak(sessions: StudySession[], frozenDays: string[] = [], now = new Date()) {
  const byDay = minutesByDay(sessions);
  const frozen = new Set(frozenDays);
  const ok = (k: string) => (byDay[k] ?? 0) >= XP.minStreakMinutes || frozen.has(k);
  const cursor = startOfDay(now);
  const todayDone = ok(dayKey(cursor));
  if (!todayDone) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (ok(dayKey(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  let best = 0;
  let run = 0;
  const keys = Object.keys(byDay).concat(frozenDays).sort();
  if (keys.length) {
    const d = new Date(keys[0] + "T00:00:00");
    const end = startOfDay(now);
    while (d <= end) {
      if (ok(dayKey(d))) best = Math.max(best, ++run);
      else run = 0;
      d.setDate(d.getDate() + 1);
    }
  }
  return { current: streak, best: Math.max(best, streak), todayDone, todayMinutes: byDay[dayKey(now)] ?? 0 };
}

// ---------------- Quest progress ----------------

export interface ProgressInput {
  visited: Record<string, string>; // placeId -> ISO of first check-in
  sessions: StudySession[];
  checkins: CheckIn[];
  streak: number;
}

export function questProgress(q: Quest, input: ProgressInput, now = new Date()) {
  const since =
    q.cadence === "daily" ? startOfDay(now) : q.cadence === "weekly" ? startOfWeek(now) : new Date(0);
  const inPeriod = (iso: string) => new Date(iso) >= since;
  const g = q.goal;
  let current = 0;
  let target = 1;

  switch (g.type) {
    case "newPlaces": {
      target = g.count;
      current = Object.entries(input.visited).filter(([id, at]) => {
        const p: Place | undefined = PLACE_BY_ID[id];
        if (!p || !inPeriod(at)) return false;
        // "food" quests count both cafés and restaurants
        return !g.kind || p.kind === g.kind || (g.kind === "food" && p.kind === "cafe");
      }).length;
      break;
    }
    case "visit": {
      target = g.placeIds.length;
      current = g.placeIds.filter((id) => input.visited[id] && inPeriod(input.visited[id])).length;
      break;
    }
    case "studyMinutes": {
      target = g.minutes;
      current = input.sessions
        .filter((s) => inPeriod(s.startedAt))
        .filter((s) => !g.atPlaceKind || (s.placeId && PLACE_BY_ID[s.placeId]?.kind === g.atPlaceKind))
        .reduce((a, s) => a + s.minutes, 0);
      break;
    }
    case "checkins": {
      target = g.count;
      const list = input.checkins
        .filter((c) => inPeriod(c.startedAt))
        .filter((c) => !g.kind || PLACE_BY_ID[c.placeId]?.kind === g.kind);
      current = g.distinct ? new Set(list.map((c) => c.placeId)).size : list.length;
      break;
    }
    case "pomodoros": {
      target = g.count;
      current = input.sessions.filter((s) => s.type === "pomodoro" && inPeriod(s.startedAt)).length;
      break;
    }
    case "streak": {
      target = g.days;
      // milestone: reaching the streak once is enough, even if it later breaks
      current = Math.max(input.streak, computeStreak(input.sessions).best);
      break;
    }
  }
  current = Math.min(current, target);
  return { current, target, done: current >= target, ratio: target ? current / target : 0 };
}

// ---------------- Stats ----------------

/** Check-ins count for at most this long (a forgotten check-in shouldn't count forever). */
export const MAX_CHECKIN_MIN = 240;

export function checkinMinutes(c: CheckIn, now = new Date()) {
  const end = c.endedAt ? new Date(c.endedAt) : now;
  const mins = Math.round((end.getTime() - new Date(c.startedAt).getTime()) / 60000);
  return Math.max(0, Math.min(MAX_CHECKIN_MIN, mins));
}

export function isCheckInStale(c: CheckIn, now = new Date()) {
  return now.getTime() - new Date(c.startedAt).getTime() > MAX_CHECKIN_MIN * 60000;
}

export function formatMinutes(min: number) {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  if (h === 0) return `${m}m`;
  return m ? `${h}h ${m}m` : `${h}h`;
}

export function uid() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}
