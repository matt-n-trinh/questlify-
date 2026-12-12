"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import mapboxgl from "mapbox-gl";
import { useTheme } from "next-themes";
import { BUILDING_BY_CODE, matchesPlace, campusTime, hoursAt } from "@/lib/discovery";
import { PLACE_BY_ID } from "@/data/places";
import { KIND_META, logoUrl } from "@/data/places";
import { getEvents, eventStatus } from "@/data/events";
import { CAMPUS, CAMPUS_BOUNDS, UBC_CENTER, outsideCampusMask } from "@/lib/geo";
import { PIN_GROUPS, type PinGroup } from "@/lib/pins";
import { buildingBadge } from "@/lib/badges";
import { useGame } from "@/store/game";
import { useIsDesktop } from "@/lib/useMedia";
import type { Place } from "@/lib/types";

import "./map.css";

const TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN ?? "";

const ICONS: Record<"book" | "coffee" | "utensils", string> = {
  book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 4h6a4 4 0 0 1 4 4v12a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v12a3 3 0 0 1 3-3h7z"/></svg>',
  coffee:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 8h1a4 4 0 1 1 0 8h-1"/><path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z"/><line x1="6" x2="6" y1="2" y2="4"/><line x1="10" x2="10" y1="2" y2="4"/><line x1="14" x2="14" y1="2" y2="4"/></svg>',
  utensils:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/></svg>',
};

const STUDY_LABEL_ZOOM = 16.4;
const EAT_LABEL_ZOOM = 16.5;
const DIRECTORY_ZOOM = 16.9;
const studyCodes = new Set(
  PIN_GROUPS.filter((g) => g.kind === "study" && g.places.some((p) => p.type !== "building")).map(
    (g) => g.buildingCode
  )
);

export function MapView() {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const markersRef = useRef<Map<string, { marker: mapboxgl.Marker; root: HTMLDivElement; signature?: string }>>(
    new Map()
  );
  const meRef = useRef<mapboxgl.Marker | null>(null);
  const startRef = useRef<mapboxgl.Marker | null>(null);
  const endRef = useRef<mapboxgl.Marker | null>(null);
  const fittedRef = useRef<number | null>(null);
  const [ready, setReady] = useState(false);
  const [mapError, setMapError] = useState<string | null>(TOKEN ? null : "Missing NEXT_PUBLIC_MAPBOX_TOKEN");
  const [now, setNow] = useState(() => new Date());
  const { resolvedTheme } = useTheme();
  const dark = resolvedTheme === "dark";
  const isDesktop = useIsDesktop();

  const visited = useGame((s) => s.visited);
  const userLocation = useGame((s) => s.userLocation);
  const selectedPlaceId = useGame((s) => s.selectedPlaceId);
  const selectedGroup = useGame((s) => s.selectedGroup);
  const kindFilter = useGame((s) => s.kindFilter);
  const roomPins = useGame((s) => s.roomPins);
  const openOnly = useGame((s) => s.openOnly);
  const search = useGame((s) => s.search);
  const flyTo = useGame((s) => s.flyTo);
  const panel = useGame((s) => s.panel);
  const sheet = useGame((s) => s.sheet);
  const route = useGame((s) => s.route);

  const eventPlaceIds = useMemo(() => {
    const soon = now.getTime() + 24 * 3600 * 1000;
    return new Set(
      getEvents()
        .filter(
          (e) =>
            eventStatus(e, now) === "live" ||
            (eventStatus(e, now) === "upcoming" && new Date(e.start).getTime() < soon)
        )
        .map((e) => e.placeId)
    );
  }, [now]);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);

  /** Space covered by UI so the map centres things in the visible area. */
  const padding = useMemo(() => {
    if (isDesktop) return { left: panel ? 404 : 0, top: 0, right: 0, bottom: 0 };
    // match the bottom sheet: tab bar (64) + sheet height; when the sheet is full, aim above it
    const h = typeof window !== "undefined" ? window.innerHeight : 800;
    const sheetPx = sheet === "peek" ? 178 : Math.round((h - 64) * (sheet === "half" ? 0.52 : 0.88));
    return { left: 0, top: 60, right: 0, bottom: Math.min(h - 160, 64 + sheetPx) };
  }, [isDesktop, panel, sheet]);

  // ---------- init ----------
  useEffect(() => {
    if (!containerRef.current || mapRef.current || !TOKEN) return;
    mapboxgl.accessToken = TOKEN;
    const [w, s, e, n] = CAMPUS_BOUNDS;
    const pad = 0.006;
    const map = new mapboxgl.Map({
      container: containerRef.current,
      style: "mapbox://styles/mapbox/standard",
      center: [UBC_CENTER.lng, UBC_CENTER.lat],
      zoom: window.innerWidth < 768 ? 14.9 : 15.3,
      minZoom: 14,
      maxZoom: 19.5,
      pitch: 45,
      bearing: -28,
      maxBounds: [
        [w - pad, s - pad],
        [e + pad, n + pad],
      ],
      attributionControl: true,
      config: {
        basemap: {
          lightPreset: dark ? "night" : "day",
          theme: "faded",
          showPointOfInterestLabels: false,
          showTransitLabels: false,
          showPlaceLabels: false,
        },
      },
    });
    mapRef.current = map;
    const markers = markersRef.current;
    map.addControl(new mapboxgl.NavigationControl({ visualizePitch: true, showCompass: true }), "bottom-right");

    map.on("error", (ev) => {
      const err = ev?.error as (Error & { status?: number }) | undefined;
      const msg = err?.message ?? "";
      // only a rejected style request means the token is bad; ignore individual tile errors
      if (/access token/i.test(msg) || ((err?.status === 401 || err?.status === 403) && /styles?\//.test(msg))) {
        setMapError("Mapbox rejected the access token.");
      }
    });

    const updateZoomClasses = () => {
      const z = map.getZoom();
      const c = map.getContainer();
      c.classList.toggle("uq-show-labels", z >= STUDY_LABEL_ZOOM);
      c.classList.toggle("uq-show-eat-labels", z >= EAT_LABEL_ZOOM);
      c.classList.toggle("uq-show-directory", z >= DIRECTORY_ZOOM);
    };
    map.on("zoom", updateZoomClasses);
    map.on("zoomend", updateZoomClasses);

    map.on("style.load", () => {
      // Grey out everything that isn't UBC, and outline the campus.
      // walking route (white casing + blue line)
      map.addSource("route", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addLayer({
        id: "route-casing",
        type: "line",
        source: "route",
        slot: "top",
        layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": "#ffffff", "line-width": 9, "line-opacity": 0.95, "line-emissive-strength": 1 },
      });
      map.addLayer({
        id: "route-line",
        type: "line",
        source: "route",
        slot: "top",
        layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": "#1a73e8", "line-width": 5.5, "line-emissive-strength": 1 },
      });

      map.addSource("outside", { type: "geojson", data: outsideCampusMask() });
      map.addLayer({
        id: "outside-mask",
        type: "fill",
        source: "outside",
        slot: "top",
        paint: { "fill-color": dark ? "#0b1020" : "#eef1f6", "fill-opacity": 0.88 },
      });
      map.addSource("campus", { type: "geojson", data: CAMPUS });
      map.addLayer({
        id: "campus-outline",
        type: "line",
        source: "campus",
        slot: "top",
        paint: {
          "line-color": dark ? "#5b8cff" : "#2563eb",
          "line-width": 1.6,
          "line-opacity": 0.45,
          "line-dasharray": [2, 2],
        },
      });
      updateZoomClasses();
      setReady(true);
    });

    map.on("click", () => {
      // tapping empty map closes the detail on mobile
      const st = useGame.getState();
      if (window.innerWidth < 768 && st.sheet !== "peek") st.setSheet("peek");
    });

    return () => {
      map.remove();
      mapRef.current = null;
      markers.clear();
      meRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------- theme ----------
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    map.setConfigProperty("basemap", "lightPreset", dark ? "night" : "day");
    map.setPaintProperty("outside-mask", "fill-color", dark ? "#0b1020" : "#eef1f6");
    map.setPaintProperty("campus-outline", "line-color", dark ? "#5b8cff" : "#2563eb");
  }, [dark, ready]);

  // ---------- pins ----------
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const q = search.trim().toLowerCase();

    const clock = campusTime(now);
    const rooms = panel === "rooms";
    // Filter once per data change. Mapbox translates existing pins during gestures.
    const candidates = PIN_GROUPS.flatMap((g) => {
      const selected = g.places.some((p) => p.id === selectedPlaceId) || selectedGroup?.key === g.key;
      const visible = g.places.filter((p) => {
        if (rooms) return p.type === "building" && Object.hasOwn(roomPins, p.buildingCode ?? "");
        if (p.id === selectedPlaceId) return true;
        if (p.type === "building" && !q && g.places.length > 1) return false;
        return kindFilter[p.kind] && matchesPlace(p, q) && (!openOnly || hoursAt(p, clock)?.open);
      });
      if (!visible.length) return [];
      const directory = !rooms && !q && !selected && visible[0].type === "building";
      return [
        {
          g,
          visible,
          selected,
          directory,
          visited: g.places.some((p) => visited[p.id]),
          hasEvent: g.places.some((p) => eventPlaceIds.has(p.id)),
          free: rooms ? roomPins[g.buildingCode ?? ""] : 0,
          offset:
            g.kind === "eat" &&
            kindFilter.study &&
            !q &&
            !openOnly &&
            !!g.buildingCode &&
            studyCodes.has(g.buildingCode),
        },
      ];
    });
    const markers = markersRef.current;
    const el = map.getContainer();
    let lastSync = -Infinity;
    let lastBand = -1;
    const band = () => (map.getZoom() >= 17 ? 2 : map.getZoom() >= DIRECTORY_ZOOM - 0.2 ? 1 : 0);
    const sync = () => {
      lastSync = performance.now();
      lastBand = band();
      // Read size once, before DOM writes. Preload beyond the edges for fast pans.
      const width = el.clientWidth,
        height = el.clientHeight;
      const bounds = map.getBounds();
      const kept = new Set<string>();
      type Item = (typeof candidates)[number] & { x: number; y: number; ids: string[] };
      const visiblePins: Item[] = [];
      const clusters: Item[] = [];
      for (const candidate of candidates) {
        const { g, visible, selected, directory } = candidate;
        if (directory && !lastBand) continue;
        if (
          bounds &&
          (g.lat < bounds.getSouth() - 0.002 ||
            g.lat > bounds.getNorth() + 0.002 ||
            g.lng < bounds.getWest() - 0.003 ||
            g.lng > bounds.getEast() + 0.003)
        )
          continue;
        const { x, y } = map.project([g.lng, g.lat]);
        if (x < -150 || y < -150 || x > width + 150 || y > height + 150) continue;
        const ids = visible.map((p) => p.id);
        const groupFood = g.kind === "eat" && !selected && lastBand < 2;
        if (groupFood) {
          const cluster = clusters.find((c) => (c.x - x) ** 2 + (c.y - y) ** 2 < 39 ** 2);
          if (cluster) {
            cluster.ids.push(...ids);
            continue;
          }
        }
        const item = { ...candidate, x, y, ids };
        visiblePins.push(item);
        if (groupFood) clusters.push(item);
        kept.add(g.key);
      }
      for (const [key, entry] of markers) {
        if (!kept.has(key)) {
          entry.marker.remove();
          markers.delete(key);
        }
      }
      // Reserve the name above study pins first. In dense blocks keep neighbouring
      // directory badges clickable, then reveal their full names as space opens up.
      const reserved = visiblePins.filter((p) => !p.directory && p.g.kind === "study");
      const crowded = new Set<string>();
      if (map.getZoom() < 18.1) {
        for (const item of visiblePins) {
          if (!item.directory) continue;
          if (reserved.some((p) => Math.abs(p.x - item.x) < 145 && Math.abs(p.y - item.y) < 61))
            crowded.add(item.g.key);
          else reserved.push(item);
        }
      }
      for (const { g, visible, selected, directory, visited, hasEvent, free, offset, ids } of visiblePins) {
        let entry = markersRef.current.get(g.key);
        if (!entry) {
          const root = document.createElement("div");
          root.className = `uq-pin ${g.kind}`;
          root.tabIndex = 0;
          root.setAttribute("role", "button");
          root.innerHTML =
            '<div class="uq-pin-inner"><div class="uq-pin-dotwrap"><div class="uq-pin-dot"></div></div><div class="uq-pin-label"></div></div>';
          const open = (ev: Event) => {
            ev.stopPropagation();
            const st = useGame.getState();
            if (st.panel === "rooms" && g.buildingCode) {
              st.openRooms(g.buildingCode);
              st.requestFlyTo(g, Math.max(map.getZoom(), 17));
              return;
            }
            const list = (root.dataset.ids ?? "")
              .split(",")
              .map((id) => PLACE_BY_ID[id])
              .filter(Boolean);
            if (list.length === 1) {
              st.selectGroup(null);
              st.selectPlace(list[0].id, false);
              st.requestFlyTo(list[0], Math.max(map.getZoom(), 17.4));
            } else {
              st.selectGroup({ key: g.key, ids: list.map((p) => p.id) });
              st.requestFlyTo(g, Math.max(map.getZoom(), 17));
            }
          };
          root.addEventListener("click", open);
          root.addEventListener("dblclick", (ev) => ev.stopPropagation());
          root.addEventListener("keydown", (ev) => {
            if (ev.key === "Enter" || ev.key === " ") {
              ev.preventDefault();
              open(ev);
            }
          });
          const marker = new mapboxgl.Marker({ element: root, anchor: "center", occludedOpacity: 1 })
            .setLngLat([g.lng, g.lat])
            .addTo(map);
          entry = { marker, root };
          markersRef.current.set(g.key, entry);
        }

        const { root } = entry;
        const cluster = ids.length > visible.length;
        const signature = [
          ids.join(","),
          visible.length,
          selected,
          directory,
          crowded.has(g.key),
          visited,
          hasEvent,
          free,
          offset,
          rooms,
        ].join("|");
        if (entry.signature === signature) continue;
        entry.signature = signature;
        root.dataset.ids = ids.join(",");
        root.classList.toggle("cluster", cluster);
        root.classList.toggle("directory", directory);
        root.classList.toggle("compact-name", crowded.has(g.key));
        root.classList.toggle("offset-food", offset);
        renderPin(root, g, { visible, selected: !rooms && selected, visited, hasEvent });
        if (free > 0) {
          root.dataset.free = String(free);
          root.setAttribute("aria-label", visible[0].name + " · " + free + " available");
        } else delete root.dataset.free;
        if (cluster) {
          root.dataset.total = String(ids.length);
          root.setAttribute("aria-label", ids.length + " nearby food and coffee options");
        } else delete root.dataset.total;
      }
    };
    const duringMove = () => {
      if (band() !== lastBand || performance.now() - lastSync >= 95) sync();
    };
    sync();
    map.on("move", duringMove);
    map.on("moveend", sync);
    map.on("resize", sync);
    return () => {
      map.off("move", duringMove);
      map.off("moveend", sync);
      map.off("resize", sync);
    };
  }, [
    ready,
    kindFilter,
    search,
    selectedPlaceId,
    selectedGroup,
    visited,
    eventPlaceIds,
    now,
    openOnly,
    panel,
    roomPins,
  ]);

  // ---------- walking route ----------
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const src = map.getSource("route") as mapboxgl.GeoJSONSource | undefined;
    src?.setData(route?.data ? route.data.geometry : { type: "FeatureCollection", features: [] });

    // start marker (only when the route doesn't start at the live blue dot)
    if (route && !route.from.live) {
      if (!startRef.current) {
        const el = document.createElement("div");
        el.className = "uq-route-start";
        startRef.current = new mapboxgl.Marker({ element: el, anchor: "center" })
          .setLngLat([route.from.lng, route.from.lat])
          .addTo(map);
      } else startRef.current.setLngLat([route.from.lng, route.from.lat]);
    } else {
      startRef.current?.remove();
      startRef.current = null;
    }

    // destination door
    if (route?.status === "ok") {
      if (!endRef.current) {
        const el = document.createElement("div");
        el.className = "uq-route-end";
        endRef.current = new mapboxgl.Marker({ element: el, anchor: "bottom" })
          .setLngLat([route.to.lng, route.to.lat])
          .addTo(map);
      } else endRef.current.setLngLat([route.to.lng, route.to.lat]);
    } else if (!route) {
      endRef.current?.remove();
      endRef.current = null;
    }

    // frame the whole route once per new route
    if (route?.status === "ok" && route.data && fittedRef.current !== route.nonce) {
      fittedRef.current = route.nonce;
      const coords = route.data.geometry.geometry.coordinates;
      const b = coords.reduce(
        (bb, c) => bb.extend(c as [number, number]),
        new mapboxgl.LngLatBounds(coords[0] as [number, number], coords[0] as [number, number])
      );
      const pad = {
        top: padding.top + 70,
        bottom: padding.bottom + 50,
        left: padding.left + 50,
        right: padding.right + 70,
      };
      map.fitBounds(b, { padding: pad, maxZoom: 18, duration: 1000, pitch: 40 });
    }
    // padding is read when framing only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route, ready]);

  // ---------- user location ----------
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    if (!userLocation) {
      meRef.current?.remove();
      meRef.current = null;
      return;
    }
    if (!meRef.current) {
      const el = document.createElement("div");
      el.className = "uq-me";
      el.title = "You are here";
      meRef.current = new mapboxgl.Marker({ element: el, anchor: "center" })
        .setLngLat([userLocation.lng, userLocation.lat])
        .addTo(map);
    } else {
      meRef.current.setLngLat([userLocation.lng, userLocation.lat]);
    }
  }, [userLocation, ready]);

  // ---------- camera ----------
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !flyTo) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    map.easeTo({
      center: [flyTo.lng, flyTo.lat],
      zoom: flyTo.zoom ?? map.getZoom(),
      duration: reduce ? 0 : 650,
      // Keep the visible centre as the pivot for subsequent +/- zoom gestures.
      retainPadding: true,
      essential: true,
      padding,
    });
    // padding is read at fly time only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flyTo]);

  return (
    <div className="absolute inset-0 isolate z-0">
      <div
        ref={containerRef}
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
        data-testid="map"
      />
      {mapError && (
        <div className="absolute inset-0 grid place-items-center bg-bg p-6 text-center">
          <div className="max-w-sm rounded-2xl border border-line bg-surface-solid p-6">
            <p className="font-display text-lg font-semibold">Map couldn’t load</p>
            <p className="mt-2 text-sm text-muted">{mapError}</p>
          </div>
        </div>
      )}
    </div>
  );
}

function escapeHtml(s: string) {
  return s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] ?? c)
  );
}

/** Update one pin's DOM in place (cheap; runs whenever filters/selection change). */
function renderPin(
  root: HTMLDivElement,
  g: PinGroup,
  o: { visible: Place[]; selected: boolean; visited: boolean; hasEvent: boolean }
) {
  root.style.display = o.visible.length ? "" : "none";
  if (!o.visible.length) return;
  root.classList.toggle("selected", o.selected);
  root.classList.toggle("visited", o.visited);

  const dot = root.querySelector<HTMLDivElement>(".uq-pin-dot")!;
  const label = root.querySelector<HTMLDivElement>(".uq-pin-label")!;
  const first = o.visible[0];
  const single = o.visible.length === 1;
  const meta = KIND_META[g.kind === "study" ? "study" : first.kind];
  const labelText =
    g.kind === "study"
      ? BUILDING_BY_CODE.get(g.buildingCode ?? "")?.name ?? g.building ?? first.name
      : single
      ? first.name
      : g.building ?? first.name;
  const sig = `${o.visible.map((p) => p.id).join(",")}|${o.hasEvent}`;
  root.setAttribute(
    "aria-label",
    single
      ? `${first.name}${first.building ? `, ${first.building}` : ""}`
      : `${o.visible.length} places in ${labelText}`
  );

  if (dot.dataset.sig === sig) return; // nothing structural changed
  dot.dataset.sig = sig;
  label.textContent = labelText;
  dot.className = "uq-pin-dot";
  dot.style.color = "";
  dot.style.borderColor = "";
  dot.style.background = meta.color;

  const badge = g.kind === "study" ? buildingBadge(g.buildingCode) : null;
  if (badge) {
    dot.classList.add("badge");
    dot.style.background = badge.bg;
    dot.style.color = badge.fg;
    dot.style.borderColor = badge.border ?? "#fff";
    dot.textContent = badge.text;
  } else if (single && first.logoDomain) {
    dot.classList.add("logo");
    dot.innerHTML = `<img alt="" loading="lazy" referrerpolicy="no-referrer" src="${escapeHtml(
      logoUrl(first.logoDomain, 64)
    )}">`;
    const img = dot.querySelector("img")!;
    img.onerror = () => {
      dot.classList.remove("logo");
      dot.innerHTML = ICONS[meta.icon];
    };
  } else {
    dot.innerHTML = ICONS[meta.icon];
  }

  root.querySelector(".uq-pin-count")?.remove();
  root.querySelector(".uq-pin-event")?.remove();
  const inner = root.querySelector(".uq-pin-dotwrap")!;
  if (!single) {
    const c = document.createElement("div");
    c.className = "uq-pin-count";
    c.textContent = String(o.visible.length);
    inner.appendChild(c);
  }
  if (o.hasEvent) {
    const ev = document.createElement("div");
    ev.className = "uq-pin-event";
    ev.textContent = "★";
    inner.appendChild(ev);
  }
}
