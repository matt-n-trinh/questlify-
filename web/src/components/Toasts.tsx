"use client";

import { Sparkles, Zap, Info, AlertTriangle } from "lucide-react";
import { useGame } from "@/store/game";

const TONE = {
  xp: { Icon: Zap, tile: "bg-xp/15 text-xp", bar: "bg-xp", edge: "bg-xp" },
  unlock: { Icon: Sparkles, tile: "bg-gold/20 text-gold", bar: "bg-gold", edge: "bg-gold" },
  info: { Icon: Info, tile: "bg-accent-soft text-accent", bar: "bg-accent", edge: "bg-accent" },
  warn: { Icon: AlertTriangle, tile: "bg-danger/15 text-danger", bar: "bg-danger", edge: "bg-danger" },
};

export function Toasts() {
  const toasts = useGame((s) => s.toasts);
  const dismiss = useGame((s) => s.dismissToast);
  return (
    <div className="pointer-events-none absolute bottom-24 right-4 z-40 flex w-80 flex-col gap-2" aria-live="polite">
      {toasts.map((t) => {
        const { Icon, tile, bar, edge } = TONE[t.tone ?? "info"];
        return (
          <button
            key={t.id}
            onClick={() => dismiss(t.id)}
            className="glass toast-in pointer-events-auto relative flex items-start gap-3 overflow-hidden rounded-2xl py-3 pl-4 pr-3 text-left"
          >
            <span className={`absolute inset-y-0 left-0 w-1 ${edge}`} aria-hidden />
            <div className={`grid size-9 shrink-0 place-items-center rounded-xl ${tile}`}>
              <Icon className="size-[18px]" />
            </div>
            <div className="min-w-0 pb-1">
              <div className="text-sm font-semibold leading-snug">{t.title}</div>
              {t.body && <div className="mt-0.5 text-xs leading-snug text-muted">{t.body}</div>}
            </div>
            <span className={`toast-bar absolute inset-x-0 bottom-0 h-[3px] opacity-70 ${bar}`} aria-hidden />
          </button>
        );
      })}
    </div>
  );
}
