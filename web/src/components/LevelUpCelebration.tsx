"use client";

import { useEffect, useMemo } from "react";
import { Sparkles } from "lucide-react";
import { useGame } from "@/store/game";
import { Button } from "./ui";

const COLORS = ["#e8a400", "#5b9dff", "#a78bfa", "#22c55e", "#fb7185"];

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Bit {
  w: number;
  h: number;
  color: string;
  dx: number;
  dy: number;
  rot: number;
  dur: number;
  delay: number;
}

function makeBits(seed: number): Bit[] {
  const r = mulberry32(seed);
  return Array.from({ length: 32 }, () => {
    const angle = r() * Math.PI * 2;
    const dist = 100 + r() * 220;
    return {
      w: 5 + r() * 4,
      h: 7 + r() * 7,
      color: COLORS[Math.floor(r() * COLORS.length)],
      dx: Math.cos(angle) * dist,
      dy: Math.sin(angle) * dist * 0.7 + 120 + r() * 100,
      rot: (r() - 0.5) * 720,
      dur: 1.2 + r() * 0.9,
      delay: r() * 0.12,
    };
  });
}

export function LevelUpCelebration() {
  const celebration = useGame((s) => s.celebration);
  const clear = useGame((s) => s.clearCelebration);
  const nonce = celebration?.nonce ?? 0;
  const bits = useMemo(() => makeBits(nonce), [nonce]);

  useEffect(() => {
    if (!nonce) return;
    const t = setTimeout(clear, 3500);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") clear();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", onKey);
    };
  }, [nonce, clear]);

  if (!celebration) return null;

  return (
    <div
      key={celebration.nonce}
      role="dialog"
      aria-label={`Level ${celebration.level} reached`}
      className="fade-in absolute inset-0 z-[60] grid place-items-center overflow-hidden bg-black/40 p-6"
      onClick={clear}
    >
      <div aria-hidden className="pointer-events-none absolute inset-0">
        {bits.map((b, i) => (
          <span
            key={i}
            className="confetti-bit"
            style={
              {
                width: b.w,
                height: b.h,
                background: b.color,
                "--dx": `${b.dx}px`,
                "--dy": `${b.dy}px`,
                "--rot": `${b.rot}deg`,
                "--dur": `${b.dur}s`,
                "--delay": `${b.delay}s`,
              } as React.CSSProperties
            }
          />
        ))}
      </div>
      <div
        className="pop-in relative w-full max-w-xs rounded-3xl border border-line bg-surface-solid p-6 text-center shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-muted">
          <Sparkles className="size-3.5 text-gold" aria-hidden /> Level up
        </div>
        <div className="mx-auto mt-4 grid size-24 place-items-center rounded-full bg-accent-soft ring-4 ring-accent/20">
          <span className="font-display text-5xl font-semibold text-accent">{celebration.level}</span>
        </div>
        <h2 className="mt-4 font-display text-xl font-semibold tracking-tight">{celebration.title}</h2>
        <p className="mt-1 text-sm text-muted">You reached level {celebration.level}.</p>
        <Button size="lg" className="mt-5 w-full" onClick={clear} autoFocus>
          Keep going
        </Button>
      </div>
    </div>
  );
}
