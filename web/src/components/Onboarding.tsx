"use client";

import { useState } from "react";
import { ArrowRight, DoorOpen, MapPin, Trophy } from "lucide-react";
import { useGame } from "@/store/game";
import { Button } from "./ui";

const BULLETS = [
  { Icon: MapPin, text: "Find spots with honest pros & cons" },
  { Icon: DoorOpen, text: "Check live library room availability" },
  { Icon: Trophy, text: "Earn XP, streaks and quests" },
];

function LogoMark({ className }: { className?: string }) {
  return (
    <div className={`grid place-items-center rounded-2xl bg-accent ${className ?? ""}`}>
      <svg viewBox="0 0 24 24" className="size-3/5" fill="none" aria-hidden>
        <circle cx="12" cy="12" r="7.5" stroke="white" strokeWidth="2" />
        <path d="M12 6.5l1.6 3.9 3.9 1.6-3.9 1.6L12 17.5l-1.6-3.9-3.9-1.6 3.9-1.6z" fill="#f2a900" />
      </svg>
    </div>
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
    <div role="dialog" aria-modal="true" aria-label="Welcome to UBC Quest" className="fade-in absolute inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="pop-in max-h-full w-full max-w-sm overflow-y-auto rounded-3xl border border-line bg-surface-solid p-6 shadow-2xl">
        <div className="flex items-center gap-3">
          <LogoMark className="size-11 shrink-0" />
          <h1 className="font-display text-xl font-semibold tracking-tight">UBC Quest</h1>
        </div>
        <p className="mt-4 text-[15px] leading-relaxed text-muted">
          Find the best study spots at UBC, check in, and level up your study habit.
        </p>
        <ul className="mt-4 space-y-2.5">
          {BULLETS.map(({ Icon, text }) => (
            <li key={text} className="flex items-center gap-3 text-sm">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent">
                <Icon className="size-4" aria-hidden />
              </span>
              {text}
            </li>
          ))}
        </ul>
        <form
          className="mt-6 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            setProfile(name.trim() || "You", avatarColor);
            finish();
          }}
        >
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="What should we call you?"
            maxLength={24}
            aria-label="Your name"
            className="h-12 w-full rounded-xl border border-line bg-surface-2 px-4 text-base outline-none transition placeholder:text-muted focus:border-accent"
          />
          <Button size="lg" type="submit" className="w-full">
            Get started <ArrowRight className="size-4" aria-hidden />
          </Button>
        </form>
      </div>
    </div>
  );
}
