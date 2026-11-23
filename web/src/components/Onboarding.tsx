"use client";

import { useState } from "react";
import { Footprints, Map, Timer, Trophy, ArrowRight } from "lucide-react";
import { useGame } from "@/store/game";
import { Button } from "./ui";

const STEPS = [
  { Icon: Map, tile: "from-sky-500 to-blue-600", title: "Campus is covered in fog", body: "Walk around UBC and the fog clears wherever you go. Every place you uncover gives XP." },
  { Icon: Footprints, tile: "from-emerald-500 to-teal-600", title: "Check in at study spots", body: "Get within 75 m of a spot to check in. Studying while checked in gives a 1.5× XP boost." },
  { Icon: Timer, tile: "from-orange-500 to-amber-500", title: "Study, streak, level up", body: "Use the Pomodoro or focus timer, or log time by hand. Study 25 min a day to keep your streak." },
  { Icon: Trophy, tile: "from-violet-500 to-fuchsia-600", title: "Quests & leaderboards", body: "Complete daily, weekly and event quests and climb the ranks for XP, quests, time at spots and study time." },
];

function LogoMark({ className }: { className?: string }) {
  return (
    <div className={`grid place-items-center rounded-2xl bg-gradient-to-br from-accent via-accent to-xp shadow-lg shadow-accent/30 ring-1 ring-white/20 ${className ?? ""}`}>
      <svg viewBox="0 0 24 24" className="size-3/5" fill="none" aria-hidden>
        <circle cx="12" cy="12" r="7.5" stroke="white" strokeWidth="2" />
        <path d="M12 6.5l1.6 3.9 3.9 1.6-3.9 1.6L12 17.5l-1.6-3.9-3.9-1.6 3.9-1.6z" fill="#f2a900" />
      </svg>
    </div>
  );
}

/** Stylized fog-reveal: a map grid hidden by fog with a glowing cleared circle. */
function FogReveal() {
  return (
    <svg viewBox="0 0 200 200" className="size-full" aria-hidden>
      <defs>
        <radialGradient id="ob-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.55" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
        </radialGradient>
        <mask id="ob-mask">
          <rect width="200" height="200" fill="white" />
          <circle cx="100" cy="100" r="52" fill="black">
            <animate attributeName="r" values="46;62;46" dur="6s" repeatCount="indefinite" />
          </circle>
        </mask>
        <clipPath id="ob-clip"><rect width="200" height="200" rx="28" /></clipPath>
      </defs>
      <g clipPath="url(#ob-clip)">
        <rect width="200" height="200" fill="var(--surface-solid)" />
        <g stroke="var(--accent)" strokeOpacity="0.28" strokeWidth="1">
          {[25, 50, 75, 100, 125, 150, 175].map((n) => (
            <g key={n}>
              <line x1={n} y1="0" x2={n} y2="200" />
              <line x1="0" y1={n} x2="200" y2={n} />
            </g>
          ))}
        </g>
        <path d="M0 140 C50 110 90 170 200 90" stroke="#f2a900" strokeOpacity="0.7" strokeWidth="3" fill="none" strokeLinecap="round" />
        <circle cx="100" cy="100" r="90" fill="url(#ob-glow)" />
        <rect width="200" height="200" fill="var(--bg)" fillOpacity="0.93" mask="url(#ob-mask)" />
        <circle cx="100" cy="100" r="7" fill="var(--accent)" stroke="white" strokeWidth="3" />
        <circle cx="100" cy="100" r="16" fill="none" stroke="var(--accent)" strokeOpacity="0.5" strokeWidth="2">
          <animate attributeName="r" values="10;26" dur="2s" repeatCount="indefinite" />
          <animate attributeName="stroke-opacity" values="0.6;0" dur="2s" repeatCount="indefinite" />
        </circle>
        <circle cx="150" cy="62" r="5" fill="#f2a900" opacity="0.9" />
      </g>
    </svg>
  );
}

export function Onboarding() {
  const onboarded = useGame((s) => s.onboarded);
  const finish = useGame((s) => s.finishOnboarding);
  const setProfile = useGame((s) => s.setProfile);
  const avatarColor = useGame((s) => s.avatarColor);
  const [name, setName] = useState("");
  if (onboarded) return null;

  return (
    <div className="fade-in absolute inset-0 z-50 grid place-items-center overflow-y-auto bg-black/55 p-6 backdrop-blur-md">
      <div className="pop-in glass relative w-full max-w-3xl overflow-hidden rounded-[2rem]">
        {/* ambient orbs */}
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="float-slow absolute -left-24 -top-24 size-80 rounded-full bg-accent/25 blur-3xl" />
          <div className="float-slow absolute -right-20 top-10 size-72 rounded-full bg-xp/20 blur-3xl" style={{ animationDelay: "-3s" }} />
          <div className="float-slow absolute -bottom-24 left-1/3 size-72 rounded-full bg-gold/20 blur-3xl" style={{ animationDelay: "-6s" }} />
        </div>

        <div className="relative p-8 sm:p-10">
          <div className="flex items-center gap-8">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-3">
                <LogoMark className="size-11" />
                <div>
                  <div className="font-display text-lg font-semibold leading-none tracking-tight">UBC Quest</div>
                  <div className="mt-1 text-[10px] font-semibold uppercase tracking-[0.22em] text-muted">Prototype</div>
                </div>
              </div>
              <h1 className="mt-6 font-display text-5xl font-semibold leading-[1.05] tracking-tight">
                Study more.
                <br />
                <span className="bg-gradient-to-r from-accent via-xp to-gold bg-clip-text text-transparent">Explore more.</span>
              </h1>
              <p className="mt-3 max-w-md text-[15px] leading-relaxed text-muted">
                Turn studying at UBC into a game: uncover the campus, find new study spots, and keep your streak alive.
              </p>
            </div>
            <div className="hidden size-44 shrink-0 overflow-hidden rounded-[28px] border border-line shadow-xl md:block">
              <FogReveal />
            </div>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {STEPS.map(({ Icon, tile, title, body }) => (
              <div key={title} className="flex gap-3.5 rounded-2xl border border-line bg-surface-solid/60 p-4 transition hover:-translate-y-0.5 hover:border-accent/40">
                <div className={`grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white shadow-md ${tile}`}>
                  <Icon className="size-5" />
                </div>
                <div>
                  <div className="text-sm font-semibold">{title}</div>
                  <div className="mt-1 text-xs leading-relaxed text-muted">{body}</div>
                </div>
              </div>
            ))}
          </div>

          <form
            className="mt-8 flex flex-col gap-3 sm:flex-row"
            onSubmit={(e) => {
              e.preventDefault();
              setProfile(name.trim() || "You", avatarColor);
              finish();
            }}
          >
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="What should we call you?"
              maxLength={24}
              className="h-12 flex-1 rounded-xl border border-line bg-surface-solid/70 px-4 text-sm outline-none transition placeholder:text-muted focus:border-accent focus:ring-4 focus:ring-accent/15"
            />
            <Button size="lg" type="submit" className="px-6">
              Start exploring <ArrowRight className="size-4" />
            </Button>
          </form>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
            <span>Shortcuts: 1–5 panels · WASD walk · T theme</span>
            <span>Demo mode: progress is saved in this browser.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
