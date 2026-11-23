"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { PLACES, PLACE_BY_ID } from "@/data/places";
import { getEvents, eventStatus } from "@/data/events";
import { QUESTS } from "@/data/quests";
import {
  BREADCRUMB_SPACING_M,
  CHECKIN_RADIUS_M,
  distanceMeters,
} from "@/lib/geo";
import {
  XP,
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

export type PanelId = "explore" | "quests" | "study" | "leaderboard" | "profile";
export type LocationMode = "simulate" | "gps";

interface Player extends LatLng {
  accuracy?: number;
  source: LocationMode;
}

interface GameState {
  // ---- persisted progress ----
  displayName: string;
  avatarColor: string;
  xp: number;
  xpLog: XpEvent[];
  breadcrumbs: LatLng[];
  discovered: Record<string, string>; // placeId -> ISO time
  activeCheckIn: CheckIn | null;
  checkins: CheckIn[]; // completed
  sessions: StudySession[];
  claimedQuests: Record<string, string>; // questPeriodKey -> ISO
  claimedEvents: Record<string, string>; // eventId -> ISO
  frozenDays: string[];
  streakFreezes: number;
  onboarded: boolean;

  // ---- session-only UI ----
  player: Player | null;
  locationMode: LocationMode;
  teleportArmed: boolean;
  panel: PanelId | null;
  selectedPlaceId: string | null;
  kindFilter: Record<PlaceKind, boolean>;
  search: string;
  toasts: Toast[];
  flyTo: (LatLng & { zoom?: number; nonce: number }) | null;
  lastReveal: (LatLng & { nonce: number }) | null;
  /** Set when the player levels up; the UI shows a celebration and then clears it. */
  celebration: { level: number; title: string; nonce: number } | null;
  /** Places sharing one map pin (same building) the user clicked; Explore lists them. */
  focusGroup: string[] | null;

  // ---- actions ----
  setPlayer: (p: Player) => void;
  setLocationMode: (m: LocationMode) => void;
  setTeleportArmed: (v: boolean) => void;
  setPanel: (p: PanelId | null) => void;
  togglePanel: (p: PanelId) => void;
  selectPlace: (id: string | null, fly?: boolean) => void;
  toggleKind: (k: PlaceKind) => void;
  setSearch: (s: string) => void;
  requestFlyTo: (p: LatLng, zoom?: number) => void;
  clearCelebration: () => void;
  setFocusGroup: (ids: string[] | null) => void;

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

const DEFAULT_FILTER: Record<PlaceKind, boolean> = { study: true, food: true, landmark: true, shop: true };

const initialProgress = {
  displayName: "You",
  avatarColor: "#2563eb",
  xp: 0,
  xpLog: [] as XpEvent[],
  breadcrumbs: [] as LatLng[],
  discovered: {} as Record<string, string>,
  activeCheckIn: null as CheckIn | null,
  checkins: [] as CheckIn[],
  sessions: [] as StudySession[],
  claimedQuests: {} as Record<string, string>,
  claimedEvents: {} as Record<string, string>,
  frozenDays: [] as string[],
  streakFreezes: 1,
  onboarded: false,
};

export const useGame = create<GameState>()(
  persist(
    (set, get) => ({
      ...initialProgress,
      player: null,
      locationMode: "simulate",
      teleportArmed: false,
      panel: "explore",
      selectedPlaceId: null,
      kindFilter: DEFAULT_FILTER,
      search: "",
      toasts: [],
      flyTo: null,
      lastReveal: null,
      celebration: null,
      focusGroup: null,

      awardXp: (amount, reason) => {
        if (amount <= 0) return;
        const before = levelInfo(get().xp).level;
        const xp = get().xp + amount;
        set({ xp, xpLog: [{ id: uid(), at: new Date().toISOString(), amount, reason }, ...get().xpLog].slice(0, 200) });
        const after = levelInfo(xp);
        if (after.level > before) {
          set({ celebration: { level: after.level, title: after.title, nonce: Date.now() } });
          if (after.level % 5 === 0) set({ streakFreezes: get().streakFreezes + 1 });
        }
      },

      setPlayer: (p) => {
        const s = get();
        set({ player: p });
        // breadcrumb trail → clears fog
        const last = s.breadcrumbs[s.breadcrumbs.length - 1];
        if (!last || distanceMeters(last, p) >= BREADCRUMB_SPACING_M) {
          set({ breadcrumbs: [...s.breadcrumbs, { lat: p.lat, lng: p.lng }].slice(-2000), lastReveal: { lat: p.lat, lng: p.lng, nonce: Date.now() } });
        }
        // discover places within radius
        const now = new Date().toISOString();
        const found = PLACES.filter((pl) => !s.discovered[pl.id] && distanceMeters(pl, p) <= CHECKIN_RADIUS_M);
        if (found.length) {
          const discovered = { ...get().discovered };
          for (const pl of found) discovered[pl.id] = now;
          set({ discovered });
          for (const pl of found) {
            const amt = XP.discover[pl.rarity];
            get().awardXp(amt, `Discovered ${pl.name}`);
            get().pushToast({
              title: pl.rarity === "common" ? "New place discovered" : `${pl.rarity === "legendary" ? "Legendary" : "Rare"} spot found!`,
              body: `${pl.name} · +${amt} XP`,
              tone: "unlock",
            });
          }
        }
        // auto check-out if you walk away from your check-in
        const ci = get().activeCheckIn;
        if (ci && p.source === "gps") {
          const pl = PLACE_BY_ID[ci.placeId];
          if (pl && distanceMeters(pl, p) > CHECKIN_RADIUS_M * 2.5) {
            get().checkOut();
            get().pushToast({ title: "Checked out", body: `You left ${pl.name}.`, tone: "info" });
          }
        }
      },

      setLocationMode: (m) => set({ locationMode: m, teleportArmed: false }),
      setTeleportArmed: (v) => set({ teleportArmed: v }),
      setPanel: (p) => set({ panel: p }),
      togglePanel: (p) => set({ panel: get().panel === p ? null : p }),
      selectPlace: (id, fly = true) => {
        set({ selectedPlaceId: id, ...(id ? {} : { focusGroup: null }) });
        if (id && fly) {
          const pl = PLACE_BY_ID[id];
          if (pl) get().requestFlyTo(pl, 17.2);
        }
      },
      toggleKind: (k) => set({ kindFilter: { ...get().kindFilter, [k]: !get().kindFilter[k] } }),
      setSearch: (search) => set({ search }),
      clearCelebration: () => set({ celebration: null }),
      setFocusGroup: (focusGroup) => set({ focusGroup, selectedPlaceId: null }),
      requestFlyTo: (p, zoom) => set({ flyTo: { lat: p.lat, lng: p.lng, zoom, nonce: Date.now() } }),

      checkIn: (placeId) => {
        const s = get();
        const pl = PLACE_BY_ID[placeId];
        if (!pl) return { ok: false, error: "Unknown place" };
        if (!s.player) return { ok: false, error: "We need your location first. Turn on GPS or use “Teleport” in demo mode." };
        const d = distanceMeters(pl, s.player);
        if (d > CHECKIN_RADIUS_M) return { ok: false, error: `You're ${Math.round(d)} m away. Get within ${CHECKIN_RADIUS_M} m to check in.` };
        if (s.activeCheckIn?.placeId === placeId) return { ok: true };
        if (s.activeCheckIn) get().checkOut();
        const startedAt = new Date().toISOString();
        set({ activeCheckIn: { placeId, startedAt } });
        get().awardXp(XP.checkIn, `Checked in at ${pl.name}`);
        get().pushToast({ title: `Checked in · ${pl.name}`, body: `+${XP.checkIn} XP. Study here for a ${XP.checkedInMultiplier}× XP boost.`, tone: "xp" });
        // live event bonus
        for (const ev of getEvents()) {
          if (ev.placeId === placeId && eventStatus(ev) === "live" && !get().claimedEvents[ev.id]) {
            set({ claimedEvents: { ...get().claimedEvents, [ev.id]: startedAt } });
            get().awardXp(ev.xp, `Event: ${ev.title}`);
            get().pushToast({ title: "Event quest complete!", body: `${ev.title} · +${ev.xp} XP`, tone: "unlock" });
          }
        }
        return { ok: true };
      },

      checkOut: () => {
        const ci = get().activeCheckIn;
        if (!ci) return;
        const done = { ...ci, endedAt: new Date().toISOString() };
        set({ activeCheckIn: null, checkins: [done, ...get().checkins] });
        const mins = checkinMinutes(done);
        if (mins >= 1) {
          get().pushToast({ title: "Checked out", body: `${mins} min at ${PLACE_BY_ID[ci.placeId]?.name ?? "spot"}`, tone: "info" });
        }
      },

      addStudySession: (sess) => {
        const s = get();
        if (sess.minutes <= 0) return;
        const placeId = sess.placeId ?? s.activeCheckIn?.placeId ?? null;
        const atStudy = !!placeId && PLACE_BY_ID[placeId]?.kind === "study";
        const full: StudySession = { ...sess, placeId, id: uid() };
        const streakBefore = computeStreak(s.sessions, s.frozenDays).current;
        set({ sessions: [full, ...s.sessions] });
        const amt = studyXp(sess.minutes, atStudy, sess.type === "pomodoro");
        get().awardXp(amt, `${sess.minutes} min ${sess.type === "manual" ? "logged" : "studied"}`);
        get().pushToast({ title: `+${amt} XP`, body: `${sess.minutes} min of study${atStudy ? " · checked-in boost" : ""}`, tone: "xp" });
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
          discovered: s.discovered,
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
        set({ streakFreezes: s.streakFreezes - 1, frozenDays: [...s.frozenDays, key] });
        get().pushToast({ title: "Streak freeze used", body: "Yesterday is covered. ❄️", tone: "info" });
        return true;
      },

      pushToast: (t) => {
        const id = uid();
        set({ toasts: [...get().toasts, { ...t, id }].slice(-5) });
        setTimeout(() => get().dismissToast(id), 4200);
      },
      dismissToast: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
      setProfile: (displayName, avatarColor) => set({ displayName, avatarColor }),
      finishOnboarding: () => set({ onboarded: true }),
      resetProgress: () => set({ ...initialProgress, onboarded: true, player: null, selectedPlaceId: null }),
    }),
    {
      name: "ubc-quest-v1",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        displayName: s.displayName,
        avatarColor: s.avatarColor,
        xp: s.xp,
        xpLog: s.xpLog,
        breadcrumbs: s.breadcrumbs,
        discovered: s.discovered,
        activeCheckIn: s.activeCheckIn,
        checkins: s.checkins,
        sessions: s.sessions,
        claimedQuests: s.claimedQuests,
        claimedEvents: s.claimedEvents,
        frozenDays: s.frozenDays,
        streakFreezes: s.streakFreezes,
        onboarded: s.onboarded,
        locationMode: s.locationMode,
        player: s.player,
      }),
    },
  ),
);

/** Derived numbers used by HUD, profile and leaderboard. */
export function selectStats(s: GameState) {
  const allCheckins = s.activeCheckIn ? [s.activeCheckIn, ...s.checkins] : s.checkins;
  const minutesAtPlaces = allCheckins.reduce((a, c) => a + checkinMinutes(c), 0);
  const studyMinutes = s.sessions.reduce((a, x) => a + x.minutes, 0);
  const streak = computeStreak(s.sessions, s.frozenDays);
  return {
    level: levelInfo(s.xp),
    streak,
    minutesAtPlaces,
    studyMinutes,
    placesDiscovered: Object.keys(s.discovered).length,
    questsCompleted: Object.keys(s.claimedQuests).length + Object.keys(s.claimedEvents).length,
  };
}
