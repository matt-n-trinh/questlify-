"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import mapboxgl from "mapbox-gl";
import { useTheme } from "next-themes";
import { KIND_META } from "@/data/places";
import { getEvents, eventStatus } from "@/data/events";
import { buildFogPolygon, distanceMeters, revealCircle, UBC_CENTER, FOG_BOUNDS, REVEAL_RADIUS_M } from "@/lib/geo";
import { PIN_GROUPS, type PinGroup } from "@/lib/pins";
import { useGame } from "@/store/game";
import type { Place, Rarity } from "@/lib/types";
import "./map.css";

const TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN ?? "";

/**
 * Fog is drawn as three stacked layers whose holes get progressively larger,
 * which gives the cleared areas a soft, misty edge instead of a hard cut.
 */
const FOG_LAYERS = [
  { id: "fog-a", radius: REVEAL_RADIUS_M },
  { id: "fog-b", radius: REVEAL_RADIUS_M + 28 },
  { id: "fog-c", radius: REVEAL_RADIUS_M + 60 },
] as const;
const REVEAL_SRC = "reveal-ring";

function fogPaint(dark: boolean) {
  // each layer's opacity; stacked total ≈ 1 - (1-o)^3
  return {
    fill: dark ? "#060912" : "#64748b",
    layerOpacity: dark ? 0.44 : 0.33,
    edge: dark ? "#5b8cff" : "#2563eb",
  };
}

const RARITY_RANK: Record<Rarity, number> = { common: 0, rare: 1, legendary: 2 };

function fmtDistance(m: number) {
  return m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`;
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);
}

export function MapView() {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const markersRef = useRef<Map<string, { marker: mapboxgl.Marker; body: HTMLDivElement; root: HTMLDivElement }>>(new Map());
  const playerMarkerRef = useRef<mapboxgl.Marker | null>(null);
  const tooltipRef = useRef<mapboxgl.Popup | null>(null);
  const [ready, setReady] = useState(false);
  const [mapError, setMapError] = useState<string | null>(TOKEN ? null : "Missing NEXT_PUBLIC_MAPBOX_TOKEN in .env.local");
  const [now, setNow] = useState(() => new Date());
  const { resolvedTheme } = useTheme();
  const dark = resolvedTheme !== "light";

  const breadcrumbs = useGame((s) => s.breadcrumbs);
  const discovered = useGame((s) => s.discovered);
  const player = useGame((s) => s.player);
  const selectedPlaceId = useGame((s) => s.selectedPlaceId);
  const focusGroup = useGame((s) => s.focusGroup);
  const kindFilter = useGame((s) => s.kindFilter);
  const search = useGame((s) => s.search);
  const flyTo = useGame((s) => s.flyTo);
  const lastReveal = useGame((s) => s.lastReveal);
  const teleportArmed = useGame((s) => s.teleportArmed);

  const fogs = useMemo(() => FOG_LAYERS.map((l) => buildFogPolygon(breadcrumbs, l.radius)), [breadcrumbs]);

  // places with an event that is live now or starts within 24h
  const eventPlaceIds = useMemo(() => {
    const soon = now.getTime() + 24 * 3600 * 1000;
    return new Set(
      getEvents()
        .filter((e) => eventStatus(e, now) === "live" || (eventStatus(e, now) === "upcoming" && new Date(e.start).getTime() < soon))
        .map((e) => e.placeId),
    );
  }, [now]);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);

  // ---------- init ----------
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    if (!TOKEN) return;
    mapboxgl.accessToken = TOKEN;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const map = new mapboxgl.Map({
      container: containerRef.current,
      style: "mapbox://styles/mapbox/standard",
      center: [UBC_CENTER.lng, UBC_CENTER.lat],
      // start high and flat, then fly into the 3D view
      zoom: reduceMotion ? 15.4 : 13.4,
      pitch: reduceMotion ? 58 : 20,
      bearing: reduceMotion ? -28 : 20,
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
    tooltipRef.current = new mapboxgl.Popup({
      closeButton: false,
      closeOnClick: false,
      offset: [0, -44],
      className: "uq-tooltip",
      maxWidth: "260px",
    });

    map.on("error", (e) => {
      const msg = (e?.error as Error | undefined)?.message ?? "";
      if (/access token|401|403|Unauthorized/i.test(msg)) setMapError("Mapbox rejected the access token.");
    });

    map.on("style.load", () => {
      const paint = fogPaint(dark);
      const crumbs = useGame.getState().breadcrumbs;
      for (const l of FOG_LAYERS) {
        map.addSource(l.id, { type: "geojson", data: buildFogPolygon(crumbs, l.radius) });
        map.addLayer({
          id: l.id,
          type: "fill",
          source: l.id,
          slot: "top",
          paint: { "fill-color": paint.fill, "fill-opacity": paint.layerOpacity, "fill-antialias": true },
        });
      }
      map.addLayer({
        id: "fog-edge",
        type: "line",
        source: "fog-a",
        slot: "top",
        paint: { "line-color": paint.edge, "line-width": 1.5, "line-blur": 4, "line-opacity": 0.45 },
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

      // cinematic intro
      if (!reduceMotion) {
        const p = useGame.getState().player;
        map.flyTo({
          center: p ? [p.lng, p.lat] : [UBC_CENTER.lng, UBC_CENTER.lat],
          zoom: p ? 16.6 : 15.4,
          pitch: 58,
          bearing: -28,
          duration: 3200,
          curve: 1.2,
          essential: true,
        });
      }
    });

    map.on("click", (e) => {
      const s = useGame.getState();
      if (s.locationMode === "simulate" && s.teleportArmed) {
        s.setPlayer({ lat: e.lngLat.lat, lng: e.lngLat.lng, source: "simulate" });
        s.setTeleportArmed(false);
      }
    });

    return () => {
      tooltipRef.current?.remove();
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
    for (const l of FOG_LAYERS) {
      map.setPaintProperty(l.id, "fill-color", paint.fill);
      map.setPaintProperty(l.id, "fill-opacity", paint.layerOpacity);
    }
    map.setPaintProperty("fog-edge", "line-color", paint.edge);
  }, [dark, ready]);

  // ---------- fog data ----------
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    FOG_LAYERS.forEach((l, i) => (map.getSource(l.id) as mapboxgl.GeoJSONSource | undefined)?.setData(fogs[i]));
  }, [fogs, ready]);

  // ---------- reveal animation ----------
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !lastReveal) return;
    const src = map.getSource(REVEAL_SRC) as mapboxgl.GeoJSONSource | undefined;
    if (!src) return;
    let raf = 0;
    const t0 = performance.now();
    const dur = 1000;
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / dur);
      const ease = 1 - Math.pow(1 - k, 3);
      src.setData(revealCircle(lastReveal, 20 + ease * (REVEAL_RADIUS_M + 30)));
      map.setPaintProperty("reveal-ring", "line-opacity", 0.9 * (1 - k));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [lastReveal, ready]);

  // ---------- pins ----------
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const q = search.trim().toLowerCase();
    const matches = (p: Place) =>
      kindFilter[p.kind] &&
      (!q || p.name.toLowerCase().includes(q) || (p.building ?? "").toLowerCase().includes(q) || p.tags.some((t) => t.includes(q)));
    const focusSet = new Set(focusGroup ?? []);

    const showTooltip = (g: PinGroup) => {
      const s = useGame.getState();
      const visible = g.places.filter(matches);
      const known = visible.filter((p) => s.discovered[p.id]);
      const dist = s.player ? ` · ${fmtDistance(distanceMeters(g, s.player))}` : "";
      let html: string;
      if (visible.length === 1) {
        const p = visible[0];
        html = s.discovered[p.id]
          ? `<div class="uq-tt-title">${escapeHtml(p.name)}</div><div class="uq-tt-sub">${escapeHtml(KIND_META[p.kind].label.replace(/s$/, ""))}${dist}</div>`
          : `<div class="uq-tt-title">Undiscovered place</div><div class="uq-tt-sub">Go here to reveal it${dist}</div>`;
      } else {
        const items = visible
          .slice(0, 6)
          .map((p) => `<li>${s.discovered[p.id] ? `${KIND_META[p.kind].emoji} ${escapeHtml(p.name)}` : "❔ Undiscovered"}</li>`)
          .join("");
        html = `<div class="uq-tt-title">${visible.length} places here</div><div class="uq-tt-sub">${known.length} discovered${dist}</div><ul>${items}</ul>`;
      }
      tooltipRef.current?.setLngLat([g.lng, g.lat]).setHTML(html).addTo(map);
    };

    for (const g of PIN_GROUPS) {
      let entry = markersRef.current.get(g.id);
      if (!entry) {
        // Mapbox positions the root with an inline transform, so all styling lives on children.
        const root = document.createElement("div");
        root.className = "uq-pin";
        root.setAttribute("role", "button");
        root.tabIndex = 0;
        const body = document.createElement("div");
        body.className = "uq-pin-body";
        body.innerHTML = "<span></span>";
        root.appendChild(body);
        const open = (ev: Event) => {
          ev.stopPropagation();
          tooltipRef.current?.remove();
          const s = useGame.getState();
          const visible = g.places.filter((p) => s.kindFilter[p.kind]);
          const list = visible.length ? visible : g.places;
          if (list.length === 1) {
            s.selectPlace(list[0].id, true);
          } else {
            s.setFocusGroup(list.map((p) => p.id));
            s.requestFlyTo(g, 17.2);
          }
          s.setPanel("explore");
        };
        root.addEventListener("click", open);
        root.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter" || ev.key === " ") open(ev);
        });
        root.addEventListener("mouseenter", () => showTooltip(g));
        root.addEventListener("mouseleave", () => tooltipRef.current?.remove());
        const marker = new mapboxgl.Marker({ element: root, anchor: "bottom", occludedOpacity: 0.55 })
          .setLngLat([g.lng, g.lat])
          .addTo(map);
        entry = { marker, body, root };
        markersRef.current.set(g.id, entry);
      }

      const { root, body } = entry;
      const visible = g.places.filter(matches);
      root.style.display = visible.length ? "" : "none";
      if (!visible.length) continue;

      const known = visible.filter((p) => discovered[p.id]);
      const unlocked = known.length > 0;
      // lead place: best rarity among discovered (or first)
      const lead = [...known].sort((a, b) => RARITY_RANK[b.rarity] - RARITY_RANK[a.rarity])[0] ?? visible[0];
      body.style.backgroundColor = unlocked ? KIND_META[lead.kind].color : "";
      (body.firstChild as HTMLSpanElement).textContent = unlocked ? KIND_META[lead.kind].emoji : "?";

      root.classList.toggle("locked", !unlocked);
      root.classList.toggle("rare", unlocked && lead.rarity === "rare");
      root.classList.toggle("legendary", unlocked && lead.rarity === "legendary");
      root.classList.toggle(
        "selected",
        visible.some((p) => p.id === selectedPlaceId) || (focusSet.size > 0 && visible.some((p) => focusSet.has(p.id))),
      );
      const hasEvent = visible.some((p) => eventPlaceIds.has(p.id));
      root.classList.toggle("event", hasEvent);
      root.setAttribute("aria-label", unlocked ? visible.map((p) => p.name).join(", ") : "Undiscovered place");

      // badges
      root.querySelector(".uq-pin-count")?.remove();
      root.querySelector(".uq-pin-event-dot")?.remove();
      if (visible.length > 1) {
        const c = document.createElement("div");
        c.className = "uq-pin-count";
        c.textContent = String(visible.length);
        root.appendChild(c);
      }
      if (hasEvent) {
        const d = document.createElement("div");
        d.className = "uq-pin-event-dot";
        d.textContent = "★";
        root.appendChild(d);
      }
    }
  }, [discovered, selectedPlaceId, focusGroup, kindFilter, search, eventPlaceIds, ready]);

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
      el.className = "uq-player";
      el.title = "You are here";
      el.innerHTML = '<div class="uq-player-dot"></div>';
      playerMarkerRef.current = new mapboxgl.Marker({ element: el }).setLngLat([player.lng, player.lat]).addTo(map);
    } else {
      playerMarkerRef.current.setLngLat([player.lng, player.lat]);
    }
    if (!ready) return;
    // keep the player in view while walking
    const pt = map.project([player.lng, player.lat]);
    const { clientWidth: w, clientHeight: h } = map.getContainer();
    const panelOpen = !!useGame.getState().panel;
    const leftEdge = panelOpen ? 520 : 120;
    if (pt.x < leftEdge || pt.x > w - 120 || pt.y < 120 || pt.y > h - 160) {
      map.easeTo({
        center: [player.lng, player.lat],
        duration: 700,
        padding: { left: panelOpen ? 400 : 0, top: 0, right: 0, bottom: 0 },
      });
    }
  }, [player, ready]);

  // ---------- camera requests ----------
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !flyTo) return;
    const panelOpen = !!useGame.getState().panel;
    map.flyTo({
      center: [flyTo.lng, flyTo.lat],
      zoom: flyTo.zoom ?? map.getZoom(),
      pitch: 60,
      duration: 1400,
      essential: true,
      padding: { left: panelOpen ? 400 : 0, top: 0, right: 0, bottom: 0 },
    });
  }, [flyTo]);

  // ---------- cursor for teleport ----------
  useEffect(() => {
    const canvas = mapRef.current?.getCanvas();
    if (canvas) canvas.style.cursor = teleportArmed ? "crosshair" : "";
  }, [teleportArmed, ready]);

  return (
    <div className="absolute inset-0 isolate z-0">
      <div ref={containerRef} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} data-testid="map" />
      {/* soft vignette so floating UI reads well over the map */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: dark
            ? "radial-gradient(ellipse at center, transparent 55%, rgba(3,6,14,0.55) 100%)"
            : "radial-gradient(ellipse at center, transparent 60%, rgba(148,163,184,0.25) 100%)",
        }}
      />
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
