"use client";

import { useEffect, useMemo } from "react";
import { Sparkles } from "lucide-react";
import { useGame } from "@/store/game";
import { Button } from "./ui";

const COLORS = ["#f2a900", "#5b8cff", "#a78bfa", "#22c55e", "#fb7185", "#fbbf24"];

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
  return Array.from({ length: 72 }, () => {
    const angle = r() * Math.PI * 2;
    const dist = 160 + r() * 380;
    return {
      w: 6 + r() * 6,
      h: 8 + r() * 10,
      color: COLORS[Math.floor(r() * COLORS.length)],
      dx: Math.cos(angle) * dist,
      dy: Math.sin(angle) * dist * 0.8 + 220 + r() * 160,
      rot: (r() - 0.5) * 1080,
      dur: 1.6 + r() * 1.4,
      delay: r() * 0.18,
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
    const t = setTimeout(clear, 4500);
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
      className="fade-in absolute inset-0 z-[60] grid place-items-center overflow-hidden bg-black/55 backdrop-blur-sm"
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
      <div className="pop-in relative flex flex-col items-center text-center" onClick={(e) => e.stopPropagation()}>
        <div className="mb-6 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.3em] text-gold">
          <Sparkles className="size-4" /> Level up
        </div>
        <div
          className="ring-pulse relative grid size-44 place-items-center rounded-full"
          style={{
            background: "conic-gradient(from 200deg, #f2a900, #a78bfa, #5b8cff, #f2a900)",
            ["--ring-color" as string]: "rgba(242,169,0,0.5)",
            boxShadow: "0 0 80px 10px rgba(167,139,250,0.45), 0 0 140px 30px rgba(242,169,0,0.25)",
          }}
        >
          <div className="grid size-[9.5rem] place-items-center rounded-full bg-[#0b1020]">
            <span className="font-display text-7xl font-bold text-white">{celebration.level}</span>
          </div>
        </div>
        <h2 className="mt-8 font-display text-4xl font-semibold tracking-tight text-white">Level {celebration.level}</h2>
        <p className="mt-1 text-lg text-gold">{celebration.title}</p>
        <Button size="lg" variant="gold" className="mt-8 px-8" onClick={clear} autoFocus>
          Keep going
        </Button>
      </div>
    </div>
  );
}
