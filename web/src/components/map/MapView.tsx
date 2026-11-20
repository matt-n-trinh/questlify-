"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import mapboxgl from "mapbox-gl";
import { useTheme } from "next-themes";
import { PLACES, KIND_META } from "@/data/places";
import { buildFogPolygon, revealCircle, UBC_CENTER, FOG_BOUNDS } from "@/lib/geo";
import { useGame } from "@/store/game";
import type { Place } from "@/lib/types";

const TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN ?? "";

const FOG_SRC = "fog";
const REVEAL_SRC = "reveal-ring";

function fogPaint(dark: boolean) {
  return {
    fill: dark ? "#05070d" : "#64748b",
    fillOpacity: dark ? 0.82 : 0.62,
    edge: dark ? "#5b8cff" : "#2563eb",
  };
}

export function MapView() {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const markersRef = useRef<Map<string, { marker: mapboxgl.Marker; el: HTMLDivElement }>>(new Map());
  const playerMarkerRef = useRef<mapboxgl.Marker | null>(null);
  const [ready, setReady] = useState(false);
  const [mapError, setMapError] = useState<string | null>(TOKEN ? null : "Missing NEXT_PUBLIC_MAPBOX_TOKEN in .env.local");
  const { resolvedTheme } = useTheme();
  const dark = resolvedTheme !== "light";

  const breadcrumbs = useGame((s) => s.breadcrumbs);
  const discovered = useGame((s) => s.discovered);
  const player = useGame((s) => s.player);
  const selectedPlaceId = useGame((s) => s.selectedPlaceId);
  const kindFilter = useGame((s) => s.kindFilter);
  const search = useGame((s) => s.search);
  const flyTo = useGame((s) => s.flyTo);
  const lastReveal = useGame((s) => s.lastReveal);
  const teleportArmed = useGame((s) => s.teleportArmed);

  const fog = useMemo(() => buildFogPolygon(breadcrumbs), [breadcrumbs]);

  // ---------- init ----------
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    if (!TOKEN) return;
    mapboxgl.accessToken = TOKEN;
    const map = new mapboxgl.Map({
      container: containerRef.current,
      style: "mapbox://styles/mapbox/standard",
      center: [UBC_CENTER.lng, UBC_CENTER.lat],
      zoom: 15.4,
      pitch: 58,
      bearing: -28,
      antialias: true,
      maxBounds: [
        [FOG_BOUNDS[0] - 0.03, FOG_BOUNDS[1] - 0.02],
        [FOG_BOUNDS[2] + 0.03, FOG_BOUNDS[3] + 0.02],
      ],
      config: {
        basemap: {
          lightPreset: dark ? "night" : "day",
          showPointOfInterestLabels: false,
          showTransitLabels: false,
        },
      },
    });
    mapRef.current = map;
    const markers = markersRef.current;
    map.addControl(new mapboxgl.NavigationControl({ visualizePitch: true }), "bottom-right");

    map.on("error", (e) => {
      const msg = (e?.error as Error | undefined)?.message ?? "";
      if (/access token|401|403|Unauthorized/i.test(msg)) setMapError("Mapbox rejected the access token.");
    });

    map.on("style.load", () => {
      const paint = fogPaint(dark);
      map.addSource(FOG_SRC, { type: "geojson", data: buildFogPolygon(useGame.getState().breadcrumbs) });
      map.addLayer({
        id: "fog-fill",
        type: "fill",
        source: FOG_SRC,
        slot: "top",
        paint: { "fill-color": paint.fill, "fill-opacity": paint.fillOpacity },
      });
      map.addLayer({
        id: "fog-edge",
        type: "line",
        source: FOG_SRC,
        slot: "top",
        paint: { "line-color": paint.edge, "line-width": 2, "line-blur": 3, "line-opacity": 0.55 },
      });
      map.addSource(REVEAL_SRC, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addLayer({
        id: "reveal-ring",
        type: "line",
        source: REVEAL_SRC,
        slot: "top",
        paint: { "line-color": "#f2a900", "line-width": 3, "line-blur": 2, "line-opacity": 0 },
      });
      setReady(true);
    });

    map.on("click", (e) => {
      const s = useGame.getState();
      if (s.locationMode === "simulate" && s.teleportArmed) {
        s.setPlayer({ lat: e.lngLat.lat, lng: e.lngLat.lng, source: "simulate" });
        s.setTeleportArmed(false);
      }
    });

    return () => {
      map.remove();
      mapRef.current = null;
      markers.clear();
      playerMarkerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------- theme ----------
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    map.setConfigProperty("basemap", "lightPreset", dark ? "night" : "day");
    const paint = fogPaint(dark);
    map.setPaintProperty("fog-fill", "fill-color", paint.fill);
    map.setPaintProperty("fog-fill", "fill-opacity", paint.fillOpacity);
    map.setPaintProperty("fog-edge", "line-color", paint.edge);
  }, [dark, ready]);

  // ---------- fog data ----------
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    (map.getSource(FOG_SRC) as mapboxgl.GeoJSONSource | undefined)?.setData(fog);
  }, [fog, ready]);

  // ---------- reveal animation ----------
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !lastReveal) return;
    const src = map.getSource(REVEAL_SRC) as mapboxgl.GeoJSONSource | undefined;
    if (!src) return;
    let raf = 0;
    const t0 = performance.now();
    const dur = 900;
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / dur);
      const ease = 1 - Math.pow(1 - k, 3);
      src.setData(revealCircle(lastReveal, 20 + ease * 120));
      map.setPaintProperty("reveal-ring", "line-opacity", 0.9 * (1 - k));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [lastReveal, ready]);

  // ---------- place markers ----------
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const q = search.trim().toLowerCase();
    const visible = (p: Place) =>
      kindFilter[p.kind] &&
      (!q || p.name.toLowerCase().includes(q) || (p.building ?? "").toLowerCase().includes(q) || p.tags.some((t) => t.includes(q)));

    for (const p of PLACES) {
      let entry = markersRef.current.get(p.id);
      if (!entry) {
        // Mapbox positions the wrapper with an inline transform, so styling/rotation lives on the inner pin.
        const wrap = document.createElement("div");
        const el = document.createElement("div");
        el.className = "place-marker";
        el.setAttribute("role", "button");
        el.innerHTML = "<span></span>";
        wrap.appendChild(el);
        wrap.addEventListener("click", (ev) => {
          ev.stopPropagation();
          const s = useGame.getState();
          s.selectPlace(p.id, true);
          s.setPanel("explore");
        });
        const marker = new mapboxgl.Marker({ element: wrap, anchor: "bottom", occludedOpacity: 0.6 }).setLngLat([p.lng, p.lat]).addTo(map);
        entry = { marker, el };
        markersRef.current.set(p.id, entry);
      }
      const unlocked = !!discovered[p.id];
      const { el } = entry;
      entry.marker.getElement().style.display = visible(p) ? "" : "none";
      el.style.background = unlocked ? KIND_META[p.kind].color : "#334155";
      el.classList.toggle("locked", !unlocked);
      el.classList.toggle("selected", selectedPlaceId === p.id);
      el.classList.toggle("legendary", p.rarity === "legendary");
      el.classList.toggle("rare", p.rarity === "rare");
      el.title = unlocked ? p.name : "Undiscovered — go there to reveal it";
      (el.firstChild as HTMLSpanElement).textContent = unlocked ? KIND_META[p.kind].emoji : "?";
    }
  }, [discovered, selectedPlaceId, kindFilter, search, ready]);

  // ---------- player marker ----------
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!player) {
      playerMarkerRef.current?.remove();
      playerMarkerRef.current = null;
      return;
    }
    if (!playerMarkerRef.current) {
      const el = document.createElement("div");
      el.className = "player-marker";
      el.title = "You are here";
      playerMarkerRef.current = new mapboxgl.Marker({ element: el }).setLngLat([player.lng, player.lat]).addTo(map);
    } else {
      playerMarkerRef.current.setLngLat([player.lng, player.lat]);
    }
    // keep the player in view while walking
    const pt = map.project([player.lng, player.lat]);
    const { clientWidth: w, clientHeight: h } = map.getContainer();
    if (pt.x < 520 || pt.x > w - 120 || pt.y < 120 || pt.y > h - 160) {
      map.easeTo({ center: [player.lng, player.lat], duration: 700, padding: { left: 400, top: 0, right: 0, bottom: 0 } });
    }
  }, [player, ready]);

  // ---------- camera requests ----------
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !flyTo) return;
    map.flyTo({ center: [flyTo.lng, flyTo.lat], zoom: flyTo.zoom ?? map.getZoom(), pitch: 60, duration: 1400, essential: true });
  }, [flyTo]);

  // ---------- cursor for teleport ----------
  useEffect(() => {
    const canvas = mapRef.current?.getCanvas();
    if (canvas) canvas.style.cursor = teleportArmed ? "crosshair" : "";
  }, [teleportArmed, ready]);

  return (
    <div className="absolute inset-0 isolate z-0">
      <div ref={containerRef} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} data-testid="map" />
      {mapError && (
        <div className="absolute inset-0 grid place-items-center bg-bg/90 p-6 text-center">
          <div className="glass max-w-md rounded-2xl p-6">
            <p className="font-display text-lg font-semibold">Map couldn’t load</p>
            <p className="mt-2 text-sm text-muted">{mapError}</p>
          </div>
        </div>
      )}
    </div>
  );
}
