"use client";

import { useEffect, useRef, useState } from "react";
import { Building2, ChevronRight, DoorOpen, LocateFixed, Search, X } from "lucide-react";
import { PLACE_BY_ID } from "@/data/places";
import { useGame } from "@/store/game";
import { byBuilding, findTargets, nearestStudy, specific, type Target } from "@/lib/reportTargets";
import { Pulse } from "./Pulse";

type Props = { status: string; onLocate: () => void };

export function CrowdReport({ status, onLocate }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        className="glass pointer-events-auto flex h-11 flex-col items-center justify-center gap-1 rounded-2xl px-2.5 text-[11px] font-bold leading-none transition hover:text-accent active:scale-95 md:h-10 md:flex-row md:gap-2 md:rounded-full md:px-4 md:text-sm"
        aria-label="Report crowd levels"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <span className="flex h-3 items-end gap-[3px]" aria-hidden="true">
          <span className="h-1.5 w-1 rounded bg-emerald-500" />
          <span className="h-2.5 w-1 rounded bg-amber-400" />
          <span className="h-3.5 w-1 rounded bg-rose-500" />
        </span>
        Report
      </button>
      {open && <ReportDialog status={status} onLocate={onLocate} close={() => setOpen(false)} />}
    </>
  );
}

function ReportDialog({ status, onLocate, close }: Props & { close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const location = useGame((s) => s.userLocation);
  const [query, setQuery] = useState("");
  const [choice, setChoice] = useState<Target | null>(() => {
    const s = useGame.getState();
    const id = s.selectedPlaceId ?? s.selectedGroup?.ids[0];
    const p = s.panel === "explore" && id ? PLACE_BY_ID[id] : null;
    return p?.kind === "study" && p.buildingCode ? byBuilding.get(p.buildingCode) ?? null : null;
  });
  const [locating, setLocating] = useState(!choice && (status === "on" || status === "locating"));
  const [suggested, setSuggested] = useState(false);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    if (!locating || !location || status !== "on") return;
    const suggestion = nearestStudy(location);
    if (suggestion) {
      setChoice(suggestion);
      setLocating(false);
      setSuggested(true);
    }
  }, [locating, location, status]);
  function pick(target: Target | null) {
    setChoice(target);
    setQuery("");
    setLocating(false);
    setSuggested(false);
    input.current?.blur();
    dialog.current?.scrollTo({ top: 0 });
  }
  const options: Target[] = choice
    ? specific.filter((t) => t.code === choice.code)
    : findTargets(query, status === "on" ? location : null);
  const building = choice && byBuilding.get(choice.code);
  const whole = choice?.code === choice?.scope;
  return (
    <dialog
      ref={dialog}
      aria-labelledby="report-heading"
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      className="fade-in pointer-events-auto m-auto max-h-[88dvh] w-[calc(100%-24px)] max-w-[420px] overscroll-contain rounded-3xl bg-surface-solid text-fg shadow-2xl backdrop:bg-slate-950/35"
    >
      <div className="p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-semibold tracking-tight" id="report-heading">
              Report a crowd
            </h2>
            <p className="q-note">Help others find a seat · Earn up to 10 XP</p>
          </div>
          <button
            onClick={close}
            aria-label="Close report"
            className="grid size-10 place-items-center rounded-full bg-surface-2"
          >
            <X size={18} />
          </button>
        </div>
        <div className="relative">
          <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input
            ref={input}
            type="search"
            className="q-field w-full pl-10!"
            placeholder="Search IKB, Sauder or a room"
            aria-label="Search buildings or rooms"
            value={query}
            onChange={(e) => {
              setChoice(null);
              setQuery(e.target.value);
              setLocating(false);
              setSuggested(false);
            }}
          />
        </div>
        <button
          className="q-link my-2 min-h-10"
          onClick={() => {
            pick(null);
            setLocating(true);
            onLocate();
          }}
          disabled={status === "locating"}
        >
          <LocateFixed size={16} />
          {status === "locating" ? "Finding you…" : "Use my location"}
        </button>
        {locating && (
          <p role="status" className="q-note mb-3">
            {status === "denied"
              ? "Location is blocked. Search for a building instead."
              : status === "unavailable"
              ? "Location unavailable. Try searching."
              : status === "on"
              ? "No reliable match nearby. Pick a building below."
              : "Waiting for your location…"}
          </p>
        )}
        {choice ? (
          <>
            <section className="rounded-2xl bg-surface-2 p-4">
              <div className="mb-3 flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-accent">
                    {suggested
                      ? "Nearby estimate · Check before reporting"
                      : whole
                      ? "Whole building"
                      : "Specific space"}
                  </div>
                  <h3 className="mt-1 font-display text-lg font-semibold leading-tight">{choice.title}</h3>
                  <p className="q-note">{choice.detail}</p>
                </div>
                <button
                  className="q-link min-h-9"
                  onClick={() => {
                    pick(null);
                    input.current?.focus();
                  }}
                >
                  Change
                </button>
              </div>
              <Pulse key={choice.scope} scope={choice.scope} onSignIn={close} />
            </section>
            {whole && options.length > 0 && (
              <details key={choice.code} className="mt-3">
                <summary className="cursor-pointer py-2 text-sm font-semibold">
                  Choose a specific space <span className="font-normal text-muted">· Optional</span>
                </summary>
                <Targets options={options} pick={pick} />
              </details>
            )}
            {!whole && building && (
              <button className="q-link mt-4" onClick={() => pick(building)}>
                Report for all of {building.title}
              </button>
            )}
          </>
        ) : (
          <>
            <h3 className="mb-1 text-xs font-bold uppercase tracking-wider text-muted">
              {query
                ? "Search results"
                : location && status === "on"
                ? "Nearest study buildings"
                : "Popular buildings"}
            </h3>
            <Targets key={query} options={options} pick={pick} />
          </>
        )}
      </div>
    </dialog>
  );
}

function Targets({ options, pick }: { options: Target[]; pick: (t: Target) => void }) {
  const [limit, setLimit] = useState(12);
  if (!options.length) return <p className="q-note py-4">No matches. Try a building name or room number.</p>;
  return (
    <div>
      {options.slice(0, limit).map((t) => {
        const Icon = t.scope === t.code ? Building2 : DoorOpen;
        return (
          <button
            className="flex w-full items-center gap-3 rounded-xl py-3 px-1 text-left hover:bg-surface-2"
            key={t.scope}
            onClick={() => pick(t)}
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent">
              <Icon size={18} />
            </span>
            <span className="min-w-0 grow">
              <strong className="block text-sm">{t.title}</strong>
              <span className="q-note block">{t.detail}</span>
              <Pulse compact scope={t.scope} hideEmpty />
            </span>
            <ChevronRight className="shrink-0 text-muted" size={16} />
          </button>
        );
      })}
      {options.length > limit && (
        <button className="q-link min-h-11" onClick={() => setLimit(limit + 20)}>
          Show more
        </button>
      )}
    </div>
  );
}
