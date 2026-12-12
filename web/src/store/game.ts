"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { PLACE_BY_ID } from "@/data/places";
import { getEvents, eventStatus } from "@/data/events";
import { QUESTS } from "@/data/quests";
import { CHECKIN_RADIUS_M, distanceMeters, formatDistance } from "@/lib/geo";
import {
  XP,
  MAX_CHECKIN_MIN,
  isCheckInStale,
  minutesByDay,
  checkinMinutes,
  computeStreak,
  dayKey,
  levelInfo,
  questPeriodKey,
  questProgress,
  studyXp,
  uid,
} from "@/lib/game";
import type { CheckIn, LatLng, PlaceKind, StudySession, Toast, XpEvent } from "@/lib/types";
import { CAMPUS_BOUNDS } from "@/lib/geo";
import { START_POINTS, bestEntrance, buildingEntrances, fetchRouteToBuilding, type WalkingRoute } from "@/lib/directions";

export interface ActiveRoute {
  destId: string;
  from: LatLng & { label: string; live: boolean };
  /** where the route ends: the best building entrance (or the place itself) */
  to: LatLng;
  status: "loading" | "ok" | "error";
  data: WalkingRoute | null;
  error?: string;
  nonce: number;
}

let routeAbort: AbortController | null = null;

function onCampus(p: LatLng) {
  const [w, s, e, n] = CAMPUS_BOUNDS;
  return p.lng >= w && p.lng <= e && p.lat >= s && p.lat <= n;
}

export type PanelId = "explore" | "quests" | "study" | "rooms" | "profile";
export type SheetSize = "peek" | "half" | "full";
/** One map pin = all study spots, or all places to eat, in one building. */
export interface PinGroupRef {
  key: string;
  ids: string[];
}

export interface UserLocation extends LatLng {
  accuracy: number;
}

export interface GameState {
  favorites: string[];
  recent: string[];
  toggleFavorite: (id: string) => void;
  roomPins: Record<string, number>;
  roomQuery: string;
  openRooms: (query: string) => void;
  openOnly: boolean;
  setOpenOnly: (on: boolean) => void;
  // ---- persisted progress ----
  displayName: string;
  avatarColor: string;
  reports: number;
  xp: number;
  xpLog: XpEvent[];
  /** placeId -> ISO time of the first check-in there */
  visited: Record<string, string>;
  activeCheckIn: CheckIn | null;
  checkins: CheckIn[]; // completed
  sessions: StudySession[];
  claimedQuests: Record<string, string>; // questPeriodKey -> ISO
  claimedEvents: Record<string, string>; // eventId -> ISO
  frozenDays: string[];
  streakFreezes: number;
  onboarded: boolean;
  /** Demo mode lets you check in from anywhere (for presenting on a laptop). */
  demoMode: boolean;

  // ---- session-only UI ----
  userLocation: UserLocation | null;
  panel: PanelId | null;
  sheet: SheetSize;
  selectedPlaceId: string | null;
  selectedGroup: PinGroupRef | null;
  kindFilter: Record<PlaceKind, boolean>;
  search: string;
  toasts: Toast[];
  flyTo: (LatLng & { zoom?: number; nonce: number }) | null;
  celebration: { level: number; title: string; nonce: number } | null;
  /** Walking directions currently shown on the map. */
  route: ActiveRoute | null;
  /** Where routes start when GPS isn't usable: a START_POINTS id. */
  routeStart: string;

  // ---- actions ----
  setUserLocation: (l: UserLocation | null) => void;
  setPanel: (p: PanelId | null) => void;
  togglePanel: (p: PanelId) => void;
  setSheet: (s: SheetSize) => void;
  selectPlace: (id: string | null, fly?: boolean) => void;
  selectGroup: (g: PinGroupRef | null) => void;
  toggleKind: (k: PlaceKind) => void;
  setOnlyKind: (k: PlaceKind | null) => void;
  setSearch: (s: string) => void;
  requestFlyTo: (p: LatLng, zoom?: number) => void;
  clearCelebration: () => void;
  setDemoMode: (v: boolean) => void;
  /** Start (or restart) walking directions to a place. */
  openDirections: (destId: string) => void;
  setRouteStart: (id: string) => void;
  clearRoute: () => void;

  /** Whether the user may check in here right now, and why not. */
  canCheckIn: (placeId: string) => { ok: boolean; reason?: string; distance?: number };
  checkIn: (placeId: string) => { ok: boolean; error?: string };
  checkOut: () => void;
  addStudySession: (s: Omit<StudySession, "id">) => void;
  claimQuest: (questId: string) => void;
  applyStreakFreeze: () => boolean;
  awardXp: (amount: number, reason: string) => void;

  pushToast: (t: Omit<Toast, "id">) => void;
  dismissToast: (id: string) => void;
  setProfile: (name: string, color: string) => void;
  finishOnboarding: () => void;
  resetProgress: () => void;
}

/** Re-checking in at the same place within this window gives no XP. */
const CHECKIN_COOLDOWN_MS = 60 * 60_000;

const ALL_KINDS: Record<PlaceKind, boolean> = { study: true, cafe: true, food: true };

export const initialProgress = {
  favorites: [] as string[],
  recent: [] as string[],
  displayName: "You",
  avatarColor: "#2563eb",
  reports: 0,
  xp: 0,
  xpLog: [] as XpEvent[],
  visited: {} as Record<string, string>,
  activeCheckIn: null as CheckIn | null,
  checkins: [] as CheckIn[],
  sessions: [] as StudySession[],
  claimedQuests: {} as Record<string, string>,
  claimedEvents: {} as Record<string, string>,
  frozenDays: [] as string[],
  streakFreezes: 1,
  onboarded: false,
  demoMode: false,
  routeStart: "nest",
};

export const useGame = create<GameState>()(
  persist(
    (set, get) => ({
      ...initialProgress,
      userLocation: null,
      panel: "explore",
      sheet: "peek",
      selectedPlaceId: null,
      selectedGroup: null,
      kindFilter: ALL_KINDS,
      search: "",
      openOnly: false,
      setOpenOnly: (openOnly) => set({ openOnly }),
      roomPins: {},
      roomQuery: "",
      openRooms: (roomQuery) => set({ roomQuery, panel: "rooms", sheet: "full" }),
      toggleFavorite: (id) => set(s => ({
        favorites: s.favorites.includes(id) ? s.favorites.filter(x => x !== id) : [id, ...s.favorites],
      })),
      toasts: [],
      flyTo: null,
      celebration: null,
      route: null,

      awardXp: (amount, reason) => {
        if (amount <= 0) return;
        const before = levelInfo(get().xp).level;
        const xp = get().xp + amount;
        set({ xp, xpLog: [{ id: uid(), at: new Date().toISOString(), amount, reason }, ...get().xpLog].slice(0, 200) });
        const after = levelInfo(xp);
        if (after.level > before) {
          set({ celebration: { level: after.level, title: after.title, nonce: Date.now() } });
          const bonus = Math.floor(after.level / 5) - Math.floor(before / 5);
          if (bonus > 0) set({ streakFreezes: get().streakFreezes + bonus });
        }
      },

      setUserLocation: (userLocation) => set({ userLocation }),
      setPanel: (panel) => set({ panel, ...(panel && get().sheet === "peek" ? { sheet: "half" as SheetSize } : {}) }),
      togglePanel: (p) => (get().panel === p ? set({ panel: null }) : get().setPanel(p)),
      setSheet: (sheet) => set({ sheet }),
      selectGroup: (g) => {
        set({ selectedGroup: g, selectedPlaceId: null });
        if (g) set({ panel: "explore", ...(get().sheet === "peek" ? { sheet: "half" as SheetSize } : {}) });
      },
      selectPlace: (id, fly = true) => {
        set(s => ({
          selectedPlaceId: id,
          recent: id ? [id, ...s.recent.filter(x => x !== id)].slice(0, 12) : s.recent,
        }));
        if (id) {
          set({ panel: "explore", ...(get().sheet === "peek" ? { sheet: "half" as SheetSize } : {}) });
          const pl = PLACE_BY_ID[id];
          if (pl && fly) get().requestFlyTo(pl, 17.4);
        }
      },
      toggleKind: (k) => {
        const next = { ...get().kindFilter, [k]: !get().kindFilter[k] };
        // never allow "nothing selected" — fall back to everything
        set({ kindFilter: Object.values(next).some(Boolean) ? next : ALL_KINDS });
      },
      setOnlyKind: (k) => set({ kindFilter: k ? { study: k === "study", cafe: k === "cafe", food: k === "food" } : ALL_KINDS }),
      setSearch: (search) => set({ search }),
      requestFlyTo: (p, zoom) => set({ flyTo: { lat: p.lat, lng: p.lng, zoom, nonce: Date.now() } }),
      clearCelebration: () => set({ celebration: null }),
      setDemoMode: (demoMode) => set({ demoMode }),

      openDirections: (destId) => {
        const dest = PLACE_BY_ID[destId];
        if (!dest) return;
        const s = get();
        // real GPS if we have a fix on campus; otherwise the chosen starting point
        const gps = s.userLocation && onCampus(s.userLocation) ? s.userLocation : null;
        const sp = START_POINTS.find((p) => p.id === s.routeStart) ?? START_POINTS[0];
        const from = gps
          ? { lat: gps.lat, lng: gps.lng, label: "Your location", live: true }
          : { lat: sp.lat, lng: sp.lng, label: sp.label, live: false };
        const to = bestEntrance(dest.buildingCode, from) ?? { lat: dest.lat, lng: dest.lng };
        const nonce = Date.now();
        routeAbort?.abort();
        routeAbort = new AbortController();
        set({
          route: { destId, from, to, status: "loading", data: s.route?.destId === destId ? s.route.data : null, nonce },
          selectedPlaceId: destId,
          panel: "explore",
          // phones: half-height sheet so the route is visible on the map
          ...(s.sheet !== "half" ? { sheet: "half" as SheetSize } : {}),
        });
        const signal = routeAbort.signal;
        fetchRouteToBuilding(from, buildingEntrances(dest.buildingCode), to, signal)
          .then(({ to: door, route: data }) => {
            if (get().route?.nonce === nonce) set({ route: { ...get().route!, to: door, status: "ok", data } });
          })
          .catch((e: Error) => {
            if (e.name === "AbortError") return;
            if (get().route?.nonce === nonce) set({ route: { ...get().route!, status: "error", error: e.message } });
          });
      },
      setRouteStart: (routeStart) => {
        set({ routeStart });
        const r = get().route;
        if (r && !r.from.live) get().openDirections(r.destId);
      },
      clearRoute: () => {
        routeAbort?.abort();
        set({ route: null });
      },

      canCheckIn: (placeId) => {
        const s = get();
        const pl = PLACE_BY_ID[placeId];
        if (!pl || pl.type === "building") return { ok: false, reason: "Select a specific study or food venue." };
        if (s.userLocation) {
          const d = distanceMeters(pl, s.userLocation);
          // be forgiving with GPS accuracy (indoors it is often ±50 m)
          if (d <= CHECKIN_RADIUS_M + Math.min(s.userLocation.accuracy, 80)) return { ok: true, distance: d };
          if (s.demoMode) return { ok: true, distance: d };
          return { ok: false, distance: d, reason: `You're ${formatDistance(d)} away. Get closer to check in.` };
        }
        if (s.demoMode) return { ok: true };
        return { ok: false, reason: "Turn on location to check in." };
      },

      checkIn: (placeId) => {
        const pl = PLACE_BY_ID[placeId];
        const allowed = get().canCheckIn(placeId);
        if (!pl || !allowed.ok) return { ok: false, error: allowed.reason };
        const s = get();
        if (s.activeCheckIn?.placeId === placeId && !isCheckInStale(s.activeCheckIn)) return { ok: true };
        if (s.activeCheckIn) get().checkOut();
        const nowMs = Date.now();
        const startedAt = new Date(nowMs).toISOString();
        const firstTime = !get().visited[placeId];
        // no XP for bouncing out and back in to the same place within the hour
        const recent = get().checkins.some(
          (c) => c.placeId === placeId && nowMs - new Date(c.endedAt ?? c.startedAt).getTime() < CHECKIN_COOLDOWN_MS,
        );
        set({ activeCheckIn: { placeId, startedAt }, ...(firstTime ? { visited: { ...get().visited, [placeId]: startedAt } } : {}) });
        const amt = recent ? 0 : XP.checkIn + (firstTime ? XP.newPlace : 0);
        get().awardXp(amt, `Checked in at ${pl.name}`);
        get().pushToast({
          title: `Checked in · ${pl.name}`,
          body: `${amt ? `+${amt} XP` : "Welcome back"}${firstTime ? " · new spot" : ""}${pl.kind === "study" ? ` · ${XP.checkedInMultiplier}× study XP here` : ""}`,
          tone: "xp",
        });
        for (const ev of getEvents()) {
          if (ev.placeId === placeId && eventStatus(ev) === "live" && !get().claimedEvents[ev.id]) {
            set({ claimedEvents: { ...get().claimedEvents, [ev.id]: startedAt } });
            get().awardXp(ev.xp, `Event: ${ev.title}`);
            get().pushToast({ title: "Event complete!", body: `${ev.title} · +${ev.xp} XP`, tone: "unlock" });
          }
        }
        return { ok: true };
      },

      checkOut: () => {
        const ci = get().activeCheckIn;
        if (!ci) return;
        const cap = new Date(ci.startedAt).getTime() + MAX_CHECKIN_MIN * 60000;
        const done = { ...ci, endedAt: new Date(Math.min(Date.now(), cap)).toISOString() };
        set({ activeCheckIn: null, checkins: [done, ...get().checkins].slice(0, 500) });
        const mins = checkinMinutes(done);
        if (mins >= 1) {
          get().pushToast({ title: "Checked out", body: `${mins} min at ${PLACE_BY_ID[ci.placeId]?.name ?? "spot"}`, tone: "info" });
        }
      },

      addStudySession: (sess) => {
        const s = get();
        if (sess.minutes <= 0) return;
        const live = s.activeCheckIn && !isCheckInStale(s.activeCheckIn) ? s.activeCheckIn : null;
        const placeId = sess.placeId ?? (sess.type === "manual" ? null : live?.placeId ?? null);
        const atStudy = !!placeId && PLACE_BY_ID[placeId]?.kind === "study";
        const full: StudySession = { ...sess, placeId, id: uid() };
        const streakBefore = computeStreak(s.sessions, s.frozenDays).current;
        set({ sessions: [full, ...s.sessions].slice(0, 1000) });
        const before = minutesByDay(s.sessions)[dayKey(sess.startedAt)] ?? 0;
        const milestones = [25, 60, 120].filter(n => before < n && before + sess.minutes >= n);
        const amt = studyXp(sess.minutes, atStudy, sess.type === "pomodoro");
        get().awardXp(amt, `${sess.minutes} min ${sess.type === "manual" ? "logged" : "studied"}`);
        get().pushToast({ title: `+${amt} XP`, body: `${sess.minutes} min of study${atStudy ? " · checked-in boost" : ""}`, tone: "xp" });
        for (const milestone of milestones) {
          get().awardXp(milestone, "Daily focus · " + milestone + " min");
          get().pushToast({ title: "+" + milestone + " XP · Focus bonus", body: milestone + " minutes today", tone: "unlock" });
        }
        const streakAfter = computeStreak(get().sessions, get().frozenDays).current;
        if (streakAfter > streakBefore) {
          get().pushToast({ title: `🔥 ${streakAfter}-day streak`, body: "Come back tomorrow to keep it going.", tone: "unlock" });
          if (streakAfter % 7 === 0) set({ streakFreezes: get().streakFreezes + 1 });
        }
      },

      claimQuest: (questId) => {
        const q = QUESTS.find((x) => x.id === questId);
        if (!q) return;
        const s = get();
        const key = questPeriodKey(q);
        if (s.claimedQuests[key]) return;
        const prog = questProgress(q, {
          visited: s.visited,
          sessions: s.sessions,
          checkins: s.activeCheckIn ? [s.activeCheckIn, ...s.checkins] : s.checkins,
          streak: computeStreak(s.sessions, s.frozenDays).current,
        });
        if (!prog.done) return;
        set({ claimedQuests: { ...s.claimedQuests, [key]: new Date().toISOString() } });
        get().awardXp(q.xp, `Quest: ${q.title}`);
        get().pushToast({ title: "Quest complete!", body: `${q.title} · +${q.xp} XP`, tone: "unlock" });
      },

      applyStreakFreeze: () => {
        const s = get();
        if (s.streakFreezes <= 0) return false;
        const y = new Date();
        y.setDate(y.getDate() - 1);
        const key = dayKey(y);
        if (s.frozenDays.includes(key)) return false;
        if ((minutesByDay(s.sessions)[key] ?? 0) >= XP.minStreakMinutes) {
          get().pushToast({ title: "No freeze needed", body: "You already studied 25+ min yesterday.", tone: "info" });
          return false;
        }
        set({ streakFreezes: s.streakFreezes - 1, frozenDays: [...s.frozenDays, key] });
        get().pushToast({ title: "Streak freeze used", body: "Yesterday is covered. ❄️", tone: "info" });
        return true;
      },

      pushToast: (t) => {
        const id = uid();
        set({ toasts: [...get().toasts, { ...t, id }].slice(-3) });
        setTimeout(() => get().dismissToast(id), 4200);
      },
      dismissToast: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
      setProfile: (displayName, avatarColor) => set({ displayName, avatarColor }),
      finishOnboarding: () => set({ onboarded: true }),
      resetProgress: () => set({ ...initialProgress, onboarded: true, selectedPlaceId: null, selectedGroup: null }),
    }),
    {
      name: "ubc-quest-v2",
      version: 2,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        favorites: s.favorites,
        recent: s.recent,
        displayName: s.displayName,
        avatarColor: s.avatarColor,
        reports: s.reports,
        xp: s.xp,
        xpLog: s.xpLog,
        visited: s.visited,
        activeCheckIn: s.activeCheckIn,
        checkins: s.checkins,
        sessions: s.sessions,
        claimedQuests: s.claimedQuests,
        claimedEvents: s.claimedEvents,
        frozenDays: s.frozenDays,
        streakFreezes: s.streakFreezes,
        onboarded: s.onboarded,
        demoMode: s.demoMode,
        routeStart: s.routeStart,
      }),
      // drop progress that points at places that no longer exist (after data updates)
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<GameState>;
        const valid = (id: string) => !!PLACE_BY_ID[id];
        return {
          ...current,
          ...p,
          visited: Object.fromEntries(Object.entries(p.visited ?? {}).filter(([id]) => valid(id))),
          // a check-in older than 4 h is closed automatically when the app loads
          activeCheckIn: p.activeCheckIn && valid(p.activeCheckIn.placeId) && !isCheckInStale(p.activeCheckIn) ? p.activeCheckIn : null,
          checkins: [
            ...(p.activeCheckIn && valid(p.activeCheckIn.placeId) && isCheckInStale(p.activeCheckIn)
              ? [{ ...p.activeCheckIn, endedAt: new Date(new Date(p.activeCheckIn.startedAt).getTime() + MAX_CHECKIN_MIN * 60000).toISOString() }]
              : []),
            ...(p.checkins ?? []).filter((c) => valid(c.placeId)),
          ],
        };
      },
    },
  ),
);

/** Derived numbers used by the header, profile and leaderboard. */
export function selectStats(s: GameState, now = new Date()) {
  const allCheckins = s.activeCheckIn ? [s.activeCheckIn, ...s.checkins] : s.checkins;
  const minutesAtPlaces = allCheckins.reduce((a, c) => a + checkinMinutes(c, now), 0);
  const studyMinutes = s.sessions.reduce((a, x) => a + x.minutes, 0);
  const streak = computeStreak(s.sessions, s.frozenDays, now);
  return {
    level: levelInfo(s.xp),
    streak,
    minutesAtPlaces,
    studyMinutes,
    placesVisited: Object.keys(s.visited).length,
    questsCompleted: Object.keys(s.claimedQuests).length + Object.keys(s.claimedEvents).length,
  };
}
