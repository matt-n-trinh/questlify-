/** Fake classmates so the leaderboard looks alive in the prototype. Replaced by Supabase later. */
export interface LeaderboardEntry {
  id: string;
  name: string;
  faculty: string;
  avatarColor: string;
  xp: number;
  questsCompleted: number;
  minutesAtPlaces: number;
  studyMinutes: number;
  placesDiscovered: number;
  streak: number;
  isYou?: boolean;
}

export const MOCK_USERS: LeaderboardEntry[] = [
  { id: "u1", name: "Aiyana K.", faculty: "Science", avatarColor: "#f43f5e", xp: 4820, questsCompleted: 31, minutesAtPlaces: 3920, studyMinutes: 3310, placesDiscovered: 52, streak: 23 },
  { id: "u2", name: "Marcus L.", faculty: "Sauder", avatarColor: "#f59e0b", xp: 4110, questsCompleted: 27, minutesAtPlaces: 2870, studyMinutes: 2950, placesDiscovered: 47, streak: 12 },
  { id: "u3", name: "Priya S.", faculty: "Engineering", avatarColor: "#10b981", xp: 3760, questsCompleted: 22, minutesAtPlaces: 4410, studyMinutes: 3620, placesDiscovered: 33, streak: 31 },
  { id: "u4", name: "Jun W.", faculty: "Arts", avatarColor: "#6366f1", xp: 3015, questsCompleted: 25, minutesAtPlaces: 1980, studyMinutes: 1720, placesDiscovered: 61, streak: 6 },
  { id: "u5", name: "Sofia R.", faculty: "Kinesiology", avatarColor: "#ec4899", xp: 2540, questsCompleted: 18, minutesAtPlaces: 2210, studyMinutes: 1890, placesDiscovered: 29, streak: 9 },
  { id: "u6", name: "Ethan N.", faculty: "Science", avatarColor: "#0ea5e9", xp: 2190, questsCompleted: 15, minutesAtPlaces: 2650, studyMinutes: 2410, placesDiscovered: 21, streak: 14 },
  { id: "u7", name: "Hana T.", faculty: "Forestry", avatarColor: "#22c55e", xp: 1870, questsCompleted: 16, minutesAtPlaces: 1430, studyMinutes: 1260, placesDiscovered: 38, streak: 4 },
  { id: "u8", name: "Omar A.", faculty: "Applied Science", avatarColor: "#8b5cf6", xp: 1520, questsCompleted: 11, minutesAtPlaces: 1760, studyMinutes: 1580, placesDiscovered: 19, streak: 7 },
  { id: "u9", name: "Chloe B.", faculty: "Arts", avatarColor: "#fb923c", xp: 1180, questsCompleted: 10, minutesAtPlaces: 980, studyMinutes: 840, placesDiscovered: 24, streak: 2 },
  { id: "u10", name: "Daniel P.", faculty: "Land & Food", avatarColor: "#14b8a6", xp: 860, questsCompleted: 7, minutesAtPlaces: 1120, studyMinutes: 960, placesDiscovered: 14, streak: 3 },
  { id: "u11", name: "Mei C.", faculty: "Pharmacy", avatarColor: "#e11d48", xp: 540, questsCompleted: 5, minutesAtPlaces: 720, studyMinutes: 690, placesDiscovered: 9, streak: 1 },
  { id: "u12", name: "Liam G.", faculty: "Music", avatarColor: "#84cc16", xp: 310, questsCompleted: 3, minutesAtPlaces: 260, studyMinutes: 300, placesDiscovered: 7, streak: 0 },
];
