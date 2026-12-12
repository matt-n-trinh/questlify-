import type { RoomAvailability } from "@/app/api/rooms/route";
import { clock, minutes } from "./discovery";

export function shiftDay(day: string, count: number) {
  const date = new Date(day + "T12:00:00Z");
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

export function slots(room: RoomAvailability, day: string, start: number, duration: number) {
  return room.free
    .map((slot) => {
      const a = minutes(slot.start.slice(11, 16));
      const b = slot.end.slice(0, 10) > day ? 1440 : minutes(slot.end.slice(11, 16));
      return { a, b, label: clock(a) + " – " + clock(b) };
    })
    .filter(({ a, b }) => b > start && b - Math.max(a, start) >= duration);
}
