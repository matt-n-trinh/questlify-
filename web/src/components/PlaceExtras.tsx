"use client";

import { Heart, ExternalLink } from "lucide-react";
import { useState } from "react";
import { PLACE_BY_ID, PLACES, ROOMS_BY_BUILDING } from "@/data/places";
import { useGame } from "@/store/game";
import { distanceMeters, walkMinutes } from "@/lib/geo";
import { campusTime, hoursAt, TEACHING, BUILDING_BY_CODE } from "@/lib/discovery";
import type { Place } from "@/lib/types";
import { Pulse } from "./Pulse";

export function SavedButton({ place }: { place: Place }) {
  const saved = useGame((s) => s.favorites.includes(place.id));
  return (
    <button
      className="grid size-11 shrink-0 place-items-center rounded-2xl bg-accent-soft text-accent"
      aria-label={saved ? "Remove from favourites" : "Save to favourites"}
      aria-pressed={saved}
      onClick={() => useGame.getState().toggleFavorite(place.id)}
    >
      <Heart size={20} fill={saved ? "currentColor" : "none"} />
    </button>
  );
}

export function Shelf() {
  const saved = useGame((s) => s.favorites);
  const recent = useGame((s) => s.recent);
  const [tab, setTab] = useState(saved.length ? "Saved" : "Recent");
  if (!saved.length && !recent.length) return null;
  return (
    <div>
      <div className="mb-2 flex gap-4">
        {["Saved", "Recent"].map((name) => (
          <button
            key={name}
            aria-pressed={tab === name}
            className="text-xs font-semibold text-muted aria-pressed:text-accent"
            onClick={() => setTab(name)}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="no-scrollbar flex gap-2 overflow-x-auto">
        {(tab === "Saved" ? saved : recent).map(
          (id) =>
            PLACE_BY_ID[id] && (
              <button
                className="q-chip max-w-44 shrink-0 truncate"
                key={id}
                onClick={() => useGame.getState().selectPlace(id)}
              >
                {PLACE_BY_ID[id].name}
              </button>
            )
        )}
        {tab === "Saved" && !saved.length && <p className="q-note">Tap the heart on a place to save it.</p>}
      </div>
    </div>
  );
}

export function PlaceExtras({ place, now }: { place: Place; now: Date }) {
  const [floor, setFloor] = useState("");
  const code = place.buildingCode ?? "";
  const food = place.kind !== "study";
  const time = campusTime(now);
  const hours = hoursAt(place, time);
  const building = BUILDING_BY_CODE.get(code);
  const floors = [
    ...new Set([
      ...PLACES.filter((p) => p.buildingCode === code && p.floor).map((p) => p.floor!),
      ...TEACHING.filter((r) => r.code === code).map((r) => r.floor),
    ]),
  ].sort();
  const scope = food || !code ? place.id : floor==="space"? code+":space:"+place.id:code + (floor ? ":floor:" + floor : "");
  const nearby = PLACES.filter(
    (p) =>
      p.kind === place.kind &&
      p.id !== place.id &&
      p.type !== "building" &&
      (!code || code !== p.buildingCode) &&
      hoursAt(p, time)?.open !== false &&
      p.access !== "residents-only"
  )
    .sort((a, b) => distanceMeters(place, a) - distanceMeters(place, b))
    .slice(0, 3);
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        {ROOMS_BY_BUILDING[code] && !food && (
          <a className="q-link" href="https://hours.library.ubc.ca/" target="_blank" rel="noreferrer">
            Library hours ↗
          </a>
        )}
        {hours && <strong className={hours.open ? "text-sm text-success" : "q-note"}>{hours.label}</strong>}
        {building && place.id !== building.id && (
          <button className="q-link" onClick={() => useGame.getState().selectPlace(building.id)}>
            {building.building} →
          </button>
        )}
        {!food &&
          (ROOMS_BY_BUILDING[code] ||
            TEACHING.some((r) => r.code === code) ||
            ["DLAM", "NEST"].includes(code)) && (
            <button className="q-link" onClick={() => useGame.getState().openRooms(code)}>
              Find rooms →
            </button>
          )}
        {["DLAM", "ANGU"].includes(code) && (
          <a className="q-link" href="https://booking.sauder.ubc.ca/" target="_blank" rel="noreferrer">
            Sauder bookings ↗
          </a>
        )}
        {food && (
          <>
            {place.tags.includes("Flex Dollars") && (
              <a className="q-link" href="https://food.ubc.ca/flex-dollars/" target="_blank" rel="noreferrer">
                UBC Flex details ↗
              </a>
            )}
            {place.tags.includes("Residence dining") && (
              <a className="q-link" href="https://food.ubc.ca/nutrislice/" target="_blank" rel="noreferrer">
                Daily menus & dietary filters ↗
              </a>
            )}
            {place.website && (
              <a className="q-link" href={place.website} target="_blank" rel="noreferrer">
                Visit website ↗
              </a>
            )}
            {place.tags.map((t) => (
              <span className="q-note" key={t}>
                {t}
              </span>
            ))}
            <a
              className="q-link"
              href={
                "https://www.google.com/maps/search/?api=1&query=" +
                encodeURIComponent(place.name + " UBC Vancouver " + (building?.building ?? ""))
              }
              target="_blank"
              rel="noreferrer"
            >
              Menu, photos & reviews <ExternalLink size={13} />
            </a>
          </>
        )}
      </div>
      <div className="q-card space-y-2">
        {!food && code && (floors.length > 0 || place.type!=="building") && (
          <select
            className="q-field"
            aria-label="Report location"
            value={floor}
            onChange={(e) => setFloor(e.target.value)}
          >
            <option value="">Whole building</option>
            {place.type!=="building" && <option value="space">{place.name}</option>}
            {floors.map((f) => (
              <option key={f} value={f}>
                Floor {f}
              </option>
            ))}
          </select>
        )}
        <Pulse key={scope} scope={scope} food={food} />
      </div>
      {nearby.length > 0 && (
        <div>
          <h3 className="mb-1 text-sm font-semibold">Nearby alternatives</h3>
          {nearby.map((p) => (
            <button
              key={p.id}
              className="flex w-full justify-between gap-3 py-2 text-left text-xs"
              onClick={() => useGame.getState().selectPlace(p.id)}
            >
              <span className="truncate">{p.name}</span>
              <span className="shrink-0 text-muted">~{walkMinutes(distanceMeters(p, place))} min</span>
            </button>
          ))}
        </div>
      )}
    </>
  );
}
