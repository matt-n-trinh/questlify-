"use client";

import { useState } from "react";
import { Footprints, Map, Timer, Trophy } from "lucide-react";
import { useGame } from "@/store/game";
import { Button } from "./ui";

const STEPS = [
  { Icon: Map, title: "Campus is covered in fog", body: "Walk around UBC and the fog clears wherever you go. Every place you uncover gives XP." },
  { Icon: Footprints, title: "Check in at study spots", body: "Get within 75 m of a spot to check in. Studying while checked in gives a 1.5× XP boost." },
  { Icon: Timer, title: "Study, streak, level up", body: "Use the Pomodoro or focus timer, or log time by hand. Study 25 min a day to keep your streak." },
  { Icon: Trophy, title: "Quests & leaderboards", body: "Complete daily, weekly and event quests and climb the ranks for XP, quests, time at spots and study time." },
];

export function Onboarding() {
  const onboarded = useGame((s) => s.onboarded);
  const finish = useGame((s) => s.finishOnboarding);
  const setProfile = useGame((s) => s.setProfile);
  const avatarColor = useGame((s) => s.avatarColor);
  const [name, setName] = useState("");
  if (onboarded) return null;

  return (
    <div className="absolute inset-0 z-50 grid place-items-center bg-black/50 p-6 backdrop-blur-sm">
      <div className="glass w-full max-w-2xl rounded-3xl p-8">
        <div className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">UBC Quest · Prototype</div>
        <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight">Study more. Explore more.</h1>
        <p className="mt-2 text-muted">Turn studying at UBC into a game: uncover the campus, find new study spots, and keep your streak alive.</p>
        <div className="mt-6 grid grid-cols-2 gap-3">
          {STEPS.map(({ Icon, title, body }) => (
            <div key={title} className="rounded-2xl border border-line bg-surface-2 p-4">
              <Icon className="size-5 text-accent" />
              <div className="mt-2 text-sm font-semibold">{title}</div>
              <div className="mt-1 text-xs leading-relaxed text-muted">{body}</div>
            </div>
          ))}
        </div>
        <form
          className="mt-6 flex gap-3"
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
            className="h-12 flex-1 rounded-xl border border-line bg-surface-2 px-4 text-sm outline-none placeholder:text-muted focus:border-accent/50"
          />
          <Button size="lg" type="submit">Start exploring</Button>
        </form>
        <p className="mt-3 text-[11px] text-muted">
          Demo mode: progress is saved in this browser. Google / email sign-in comes with the Supabase backend.
        </p>
      </div>
    </div>
  );
}
