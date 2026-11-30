"use client";

import { AlertTriangle, Info, Sparkles, Zap } from "lucide-react";
import { useGame } from "@/store/game";

const TONE = {
  xp: { Icon: Zap, tile: "bg-xp/12 text-xp" },
  unlock: { Icon: Sparkles, tile: "bg-gold/20 text-amber-700 dark:text-gold" },
  info: { Icon: Info, tile: "bg-accent-soft text-accent" },
  warn: { Icon: AlertTriangle, tile: "bg-danger/12 text-danger" },
};

export function Toasts() {
  const toasts = useGame((s) => s.toasts).slice(-3);
  const dismiss = useGame((s) => s.dismissToast);
  return (
    <div
      className="pointer-events-none absolute inset-x-3 top-16 z-40 flex flex-col items-center gap-2 md:inset-x-auto md:right-4 md:top-[68px] md:items-end"
      aria-live="polite"
    >
      {toasts.map((t) => {
        const { Icon, tile } = TONE[t.tone ?? "info"];
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => dismiss(t.id)}
            className="toast-in pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-2xl border border-line bg-surface-solid px-3 py-2.5 text-left shadow-lg md:w-72"
          >
            <div className={`grid size-8 shrink-0 place-items-center rounded-lg ${tile}`}>
              <Icon className="size-4" aria-hidden />
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm font-medium leading-snug">{t.title}</div>
              {t.body && <div className="truncate text-xs leading-snug text-muted">{t.body}</div>}
            </div>
          </button>
        );
      })}
    </div>
  );
}
