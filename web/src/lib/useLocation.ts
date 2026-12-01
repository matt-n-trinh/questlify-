"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useGame } from "@/store/game";

export type LocStatus = "off" | "locating" | "on" | "denied" | "unavailable";

/**
 * Real GPS. Starts automatically if the browser already granted permission;
 * otherwise waits for the user to tap the locate button (browsers require a gesture-friendly prompt).
 */
export function useLocation() {
  const [status, setStatus] = useState<LocStatus>("off");
  const watchId = useRef<number | null>(null);
  const setUserLocation = useGame((s) => s.setUserLocation);

  const start = useCallback(() => {
    if (!("geolocation" in navigator)) {
      setStatus("unavailable");
      return;
    }
    if (watchId.current !== null) return;
    setStatus("locating");
    watchId.current = navigator.geolocation.watchPosition(
      (pos) => {
        setStatus("on");
        const { latitude, longitude, accuracy } = pos.coords;
        setUserLocation({ lat: latitude, lng: longitude, accuracy });
      },
      (err) => {
        // timeouts / "position unavailable" are often temporary (indoors, weak signal): keep watching
        if (err.code !== err.PERMISSION_DENIED) {
          setStatus((cur) => (cur === "on" ? cur : "unavailable"));
          return;
        }
        setStatus("denied");
        if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
        watchId.current = null;
      },
      { enableHighAccuracy: true, maximumAge: 10_000, timeout: 20_000 },
    );
  }, [setUserLocation]);

  useEffect(() => {
    let cancelled = false;
    navigator.permissions
      ?.query({ name: "geolocation" as PermissionName })
      .then((p) => {
        if (!cancelled && p.state === "granted") start();
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
      watchId.current = null;
    };
  }, [start]);

  return { status, start };
}
