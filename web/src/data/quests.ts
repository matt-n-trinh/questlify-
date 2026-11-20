import type { Quest } from "@/lib/types";

export const QUESTS: Quest[] = [
  // ---------- Daily ----------
  { id: "d-study-25", title: "Daily Grind", description: "Study for 25 minutes today.", cadence: "daily",
    goal: { type: "studyMinutes", minutes: 25 }, xp: 50, icon: "timer" },
  { id: "d-pomodoro-2", title: "Tomato Twins", description: "Finish 2 Pomodoros today.", cadence: "daily",
    goal: { type: "pomodoros", count: 2 }, xp: 60, icon: "clock" },
  { id: "d-checkin-1", title: "Show Up", description: "Check in at any study spot today.", cadence: "daily",
    goal: { type: "checkins", count: 1, kind: "study" }, xp: 40, icon: "map-pin" },

  // ---------- Weekly ----------
  { id: "w-study-300", title: "Five-Hour Week", description: "Log 5 hours of study this week.", cadence: "weekly",
    goal: { type: "studyMinutes", minutes: 300 }, xp: 250, icon: "trophy" },
  { id: "w-new-spots-3", title: "Spot Hopper", description: "Check in at 3 different study spots this week.", cadence: "weekly",
    goal: { type: "checkins", count: 3, kind: "study", distinct: true }, xp: 200, icon: "shuffle" },
  { id: "w-cafe-crawl", title: "Caffeine Crawl", description: "Check in at 3 different cafés or food spots this week.", cadence: "weekly",
    goal: { type: "checkins", count: 3, kind: "food", distinct: true }, xp: 150, icon: "coffee" },

  // ---------- Story (one-time, exploration) ----------
  { id: "s-first-steps", title: "First Steps", description: "Discover your first 3 places on the map.", cadence: "story",
    goal: { type: "discover", count: 3 }, xp: 100, icon: "footprints" },
  { id: "s-library-legend", title: "Library Legend", description: "Discover IKB, Koerner, Woodward and the Asian Library.", cadence: "story",
    goal: { type: "visit", placeIds: ["ikb-chapman-learning-commons", "koerner-learning-commons", "woodward-upper-floors", "asian-library"] },
    xp: 400, icon: "library" },
  { id: "s-core-cartographer", title: "Core Cartographer", description: "Discover 10 places in the Main Mall Core.", cadence: "story",
    goal: { type: "discover", count: 10, zone: "central" }, xp: 300, icon: "map" },
  { id: "s-sightseer", title: "Sightseer", description: "Discover 5 campus landmarks.", cadence: "story",
    goal: { type: "discover", count: 5, kind: "landmark" }, xp: 350, icon: "landmark" },
  { id: "s-hidden-gems", title: "Hidden Gems", description: "Discover 2 legendary spots.", cadence: "story",
    goal: { type: "discover", count: 2, rarity: "legendary" }, xp: 500, icon: "gem" },
  { id: "s-north-point", title: "Edge of the Map", description: "Visit MOA and the Rose Garden at North Point.", cadence: "story",
    goal: { type: "visit", placeIds: ["lm-museum-of-anthropology", "lm-rose-garden"] }, xp: 250, icon: "compass" },
  { id: "s-foodie", title: "Campus Foodie", description: "Discover 8 food spots.", cadence: "story",
    goal: { type: "discover", count: 8, kind: "food" }, xp: 250, icon: "utensils" },
  { id: "s-streak-7", title: "On Fire", description: "Reach a 7-day study streak.", cadence: "story",
    goal: { type: "streak", days: 7 }, xp: 600, icon: "flame" },
  { id: "s-deep-work", title: "Deep Work", description: "Study 60 minutes while checked in at a study spot.", cadence: "story",
    goal: { type: "studyMinutes", minutes: 60, atPlaceKind: "study" }, xp: 200, icon: "brain" },
];

/** Event quests are generated from events: check in at the event location while it's live. */
