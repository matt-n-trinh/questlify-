import type { CampusEvent } from "@/lib/types";

/**
 * SAMPLE events for the prototype. Dates are generated relative to "now" so the
 * demo always has upcoming events. Real events will come from admin posts,
 * the UBC Events iCal feed and club submissions (see research/events-sources.md).
 */
function at(dayOffset: number, hour: number, minute = 0) {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

export function getEvents(): CampusEvent[] {
  return [
    {
      id: "ev-late-night-ikb",
      title: "Late-Night Study Jam",
      description: "Extended hours, free coffee at 9pm and quiet zones on every floor. Check in to earn bonus XP.",
      placeId: "ikb-chapman-learning-commons",
      start: at(0, 18), end: at(0, 23, 30),
      host: "UBC Library (sample)", category: "academic", source: "sample", xp: 120,
    },
    {
      id: "ev-clubs-showcase",
      title: "Clubs Showcase in the Nest",
      description: "Meet 60+ AMS clubs. Visit and check in to complete the quest.",
      placeId: "ams-nest-main",
      start: at(1, 11), end: at(1, 16),
      host: "AMS (sample)", category: "club", source: "sample", xp: 150,
    },
    {
      id: "ev-farmers-market",
      title: "UBC Farm Market Pop-up",
      description: "Local produce and treats on Main Mall. Grab a snack between classes.",
      placeId: "main-mall-library-walk-tables",
      start: at(2, 10), end: at(2, 14),
      host: "UBC Farm (sample)", category: "food", source: "sample", xp: 80,
    },
    {
      id: "ev-tbirds-game",
      title: "Thunderbirds Home Game",
      description: "Cheer on the T-Birds. Bonus XP for checking in at the stadium.",
      placeId: "lm-thunderbird-stadium",
      start: at(3, 19), end: at(3, 21, 30),
      host: "UBC Thunderbirds (sample)", category: "sports", source: "sample", xp: 100,
    },
    {
      id: "ev-moa-free-night",
      title: "MOA Free Thursday Evening",
      description: "Explore the Museum of Anthropology after hours.",
      placeId: "lm-museum-of-anthropology",
      start: at(4, 17), end: at(4, 21),
      host: "Museum of Anthropology (sample)", category: "social", source: "sample", xp: 130,
    },
    {
      id: "ev-wellness-walk",
      title: "Nitobe Mindful Walk",
      description: "A 30-minute guided slow walk through Nitobe Memorial Garden. Study break approved.",
      placeId: "lm-nitobe-memorial-garden",
      start: at(5, 12), end: at(5, 13),
      host: "UBC Wellbeing (sample)", category: "wellness", source: "sample", xp: 90,
    },
    {
      id: "ev-cs-study-group",
      title: "CPSC Midterm Review Group",
      description: "Peer-led review session in the ICICS atrium.",
      placeId: "cs-icics-atrium",
      start: at(6, 15), end: at(6, 18),
      host: "CSSS (sample)", category: "academic", source: "sample", xp: 110,
    },
  ];
}

export function eventStatus(ev: CampusEvent, now = new Date()): "live" | "upcoming" | "ended" {
  const s = new Date(ev.start).getTime();
  const e = new Date(ev.end).getTime();
  const t = now.getTime();
  if (t < s) return "upcoming";
  if (t > e) return "ended";
  return "live";
}
