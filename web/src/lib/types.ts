export type PlaceKind = "study" | "cafe" | "food";

export interface Place {
  id: string;
  kind: PlaceKind;
  name: string;
  buildingCode?: string | null;
  building?: string | null;
  floor?: string | null;
  lat: number;
  lng: number;
  /** study spot sub-type: library, commons, lounge, atrium, cafe, outdoor, faculty, residence */
  type?: string | null;
  summary: string;
  pros: string[];
  cons: string[];
  bestFor?: string[];
  noise?: "silent" | "quiet" | "moderate" | "social" | string | null;
  crowd?: "usually-packed" | "busy-peak-hours" | "moderate" | "usually-empty" | string | null;
  outlets?: "many" | "some" | "few" | "none" | "unknown" | string | null;
  wifi?: boolean | null;
  seating?: string | null;
  bookableRooms?: boolean;
  bookingUrl?: string | null;
  food?: string | null;
  access?: "public" | "students" | "faculty-only" | "residents-only" | string | null;
  hours?: string | null;
  open24h?: boolean;
  tags: string[];
  hiddenGem?: boolean;
  /** how well the details are verified: sourced | partial | inferred */
  confidence: string;
  sources: string[];
  website?: string | null;
  /** domain used to fetch the business logo (favicon) */
  logoDomain?: string | null;
}

export interface LatLng {
  lat: number;
  lng: number;
}

export interface Room {
  id: number;
  lid: number;
  library: string;
  name: string;
  group: string;
  capacity: number;
  photo?: string | null;
  bookUrl: string;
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

export type QuestCadence = "daily" | "weekly" | "story";

export type QuestGoal =
  | { type: "newPlaces"; count: number; kind?: PlaceKind }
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
