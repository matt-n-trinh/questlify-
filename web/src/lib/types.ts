export type PlaceKind = "study" | "landmark" | "food" | "shop";
export type ZoneId = "north" | "central" | "east" | "west" | "south" | "far-south";
export type Rarity = "common" | "rare" | "legendary";

export interface Place {
  id: string;
  kind: PlaceKind;
  name: string;
  category: string;
  building?: string | null;
  buildingCode?: string | null;
  floor?: string | null;
  lat: number;
  lng: number;
  zone: ZoneId;
  rarity: Rarity;
  description: string;
  hours?: string | null;
  noiseLevel?: string | null;
  outlets?: string | null;
  seating?: string | null;
  wifi?: boolean | null;
  groupRooms?: boolean | null;
  bookable?: boolean | null;
  food?: string | null;
  accessible?: boolean | null;
  priceLevel?: string | null;
  cuisine?: string | null;
  acceptsMealPlan?: boolean | null;
  studyFriendly?: boolean | null;
  website?: string | null;
  tags: string[];
  coordsConfidence: string;
  sources: string[];
}

export interface LatLng {
  lat: number;
  lng: number;
}

export type StudyType = "pomodoro" | "focus" | "manual";

export interface StudySession {
  id: string;
  type: StudyType;
  /** ISO timestamp of when the session started */
  startedAt: string;
  minutes: number;
  placeId?: string | null;
  note?: string;
}

export interface CheckIn {
  placeId: string;
  startedAt: string;
  endedAt?: string;
}

export type QuestCadence = "daily" | "weekly" | "story" | "event";

export type QuestGoal =
  | { type: "discover"; count: number; kind?: PlaceKind; zone?: ZoneId; rarity?: Rarity }
  | { type: "visit"; placeIds: string[] }
  | { type: "studyMinutes"; minutes: number; atPlaceKind?: PlaceKind }
  | { type: "checkins"; count: number; kind?: PlaceKind; distinct?: boolean }
  | { type: "pomodoros"; count: number }
  | { type: "streak"; days: number };

export interface Quest {
  id: string;
  title: string;
  description: string;
  cadence: QuestCadence;
  goal: QuestGoal;
  xp: number;
  icon: string; // lucide icon name hint, rendered by UI
  eventId?: string;
}

export interface CampusEvent {
  id: string;
  title: string;
  description: string;
  placeId: string; // location on map
  start: string; // ISO
  end: string; // ISO
  host: string;
  category: "club" | "academic" | "social" | "sports" | "wellness" | "food";
  source: "sample" | "admin" | "ubc-events" | "club-submitted";
  xp: number;
}

export interface XpEvent {
  id: string;
  at: string;
  amount: number;
  reason: string;
}

export interface Toast {
  id: string;
  title: string;
  body?: string;
  tone?: "xp" | "unlock" | "info" | "warn";
}
