import type { Quest } from "@/lib/types";

export const QUESTS: Quest[] = [
  // ---------- Daily ----------
  { id: "d-study-25", title: "Daily grind", description: "Study for 25 minutes today.", cadence: "daily",
    goal: { type: "studyMinutes", minutes: 25 }, xp: 50, icon: "timer" },
  { id: "d-pomodoro-2", title: "Two tomatoes", description: "Finish 2 Pomodoros today.", cadence: "daily",
    goal: { type: "pomodoros", count: 2 }, xp: 60, icon: "clock" },
  { id: "d-checkin-1", title: "Show up", description: "Check in at any study spot today.", cadence: "daily",
    goal: { type: "checkins", count: 1, kind: "study" }, xp: 40, icon: "map-pin" },

  { id: "d-discover", title: "Off your usual path", description: "Check in somewhere new today.", cadence: "daily",
    goal: { type: "newPlaces", count: 1 }, xp: 35, icon: "compass" },
  { id: "d-boost", title: "On location", description: "Focus for 25 minutes at a study spot today.", cadence: "daily",
    goal: { type: "studyMinutes", atPlaceKind: "study", minutes: 25 }, xp: 45, icon: "brain" },

  // ---------- Weekly ----------
  { id: "w-libraries", title: "Branch out", description: "Explore two new study spots this week.", cadence: "weekly",
    goal: { type: "newPlaces", count: 2, kind: "study" }, xp: 140, icon: "map" },
  { id: "w-pomodoro", title: "Ten rounds", description: "Finish ten Pomodoros this week.", cadence: "weekly",
    goal: { type: "pomodoros", count: 10 }, xp: 275, icon: "clock" },
  { id: "w-study-300", title: "Five-hour week", description: "Log 5 hours of study this week.", cadence: "weekly",
    goal: { type: "studyMinutes", minutes: 300 }, xp: 250, icon: "trophy" },
  { id: "w-spots-3", title: "Spot hopper", description: "Check in at 3 different study spots this week.", cadence: "weekly",
    goal: { type: "checkins", count: 3, kind: "study", distinct: true }, xp: 200, icon: "shuffle" },
  { id: "w-cafe-crawl", title: "Caffeine crawl", description: "Check in at 3 different cafés this week.", cadence: "weekly",
    goal: { type: "checkins", count: 3, kind: "cafe", distinct: true }, xp: 150, icon: "coffee" },

  // ---------- Story (one-time) ----------
  { id: "s-first-checkin", title: "First steps", description: "Check in somewhere on campus for the first time.", cadence: "story",
    goal: { type: "newPlaces", count: 1 }, xp: 100, icon: "footprints" },
  { id: "s-library-tour", title: "Library tour", description: "Study at IKB, Koerner, Woodward and the Asian Library.", cadence: "story",
    goal: { type: "visit", placeIds: ["ikb-chapman-learning-commons", "koerner-silent-l4-l5", "woodward-memorial-room", "asian-library"] },
    xp: 400, icon: "library" },
  { id: "s-explorer-10", title: "Campus explorer", description: "Check in at 10 different study spots.", cadence: "story",
    goal: { type: "newPlaces", count: 10, kind: "study" }, xp: 350, icon: "map" },
  { id: "s-foodie", title: "Campus foodie", description: "Check in at 8 different places to eat.", cadence: "story",
    goal: { type: "newPlaces", count: 8, kind: "food" }, xp: 250, icon: "utensils" },
  { id: "s-deep-work", title: "Deep work", description: "Study 60 minutes while checked in at a study spot.", cadence: "story",
    goal: { type: "studyMinutes", minutes: 60, atPlaceKind: "study" }, xp: 200, icon: "brain" },
  { id: "s-streak-7", title: "On fire", description: "Reach a 7-day study streak.", cadence: "story",
    goal: { type: "streak", days: 7 }, xp: 600, icon: "flame" },
];
