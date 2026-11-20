"use client";

import { useEffect, useState } from "react";
import { useGame } from "@/store/game";

export type GpsStatus = "idle" | "locating" | "ok" | "denied" | "unavailable";

let gpsStatus: GpsStatus = "idle";
let gpsError: string | null = null;
const listeners = new Set<() => void>();
function setStatus(s: GpsStatus, err: string | null = null) {
  gpsStatus = s;
  gpsError = err;
  listeners.forEach((l) => l());
}

export function useGpsStatus() {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((n) => n + 1);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);
  return { status: gpsStatus, error: gpsError };
}

/** Meters per degree at UBC's latitude */
const M_PER_DEG_LAT = 111_320;
const M_PER_DEG_LNG = 111_320 * Math.cos((49.26 * Math.PI) / 180);
const STEP_M = 14;

/**
 * - GPS mode: watches the browser's real position.
 * - Simulate mode: WASD / arrow keys walk the player around (desktop demo).
 */
export function useLocationTracking() {
  const mode = useGame((s) => s.locationMode);

  useEffect(() => {
    if (mode !== "gps") return;
    if (!("geolocation" in navigator)) {
      setStatus("unavailable", "This browser has no geolocation.");
      return;
    }
    setStatus("locating");
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        setStatus("ok");
        const { latitude, longitude, accuracy } = pos.coords;
        // Ignore very inaccurate fixes (common on laptops using Wi-Fi positioning)
        if (accuracy > 250) {
          setStatus("ok", `Low accuracy (±${Math.round(accuracy)} m) — move outside or use a phone.`);
          return;
        }
        useGame.getState().setPlayer({ lat: latitude, lng: longitude, accuracy, source: "gps" });
      },
      (err) => setStatus(err.code === err.PERMISSION_DENIED ? "denied" : "unavailable", err.message),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [mode]);

  useEffect(() => {
    if (mode !== "simulate") return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      const dirs: Record<string, [number, number]> = {
        ArrowUp: [1, 0], w: [1, 0], W: [1, 0],
        ArrowDown: [-1, 0], s: [-1, 0], S: [-1, 0],
        ArrowLeft: [0, -1], a: [0, -1], A: [0, -1],
        ArrowRight: [0, 1], d: [0, 1], D: [0, 1],
      };
      const d = dirs[e.key];
      if (!d) return;
      const st = useGame.getState();
      if (!st.player) return;
      e.preventDefault();
      const mult = e.shiftKey ? 3 : 1;
      st.setPlayer({
        lat: st.player.lat + (d[0] * STEP_M * mult) / M_PER_DEG_LAT,
        lng: st.player.lng + (d[1] * STEP_M * mult) / M_PER_DEG_LNG,
        source: "simulate",
      });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode]);
}
