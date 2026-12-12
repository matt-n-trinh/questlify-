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
