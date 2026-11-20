"use client";

import clsx from "clsx";
import { Sparkles, Zap, Info, AlertTriangle } from "lucide-react";
import { useGame } from "@/store/game";

const TONE = {
  xp: { Icon: Zap, cls: "text-xp" },
  unlock: { Icon: Sparkles, cls: "text-gold" },
  info: { Icon: Info, cls: "text-accent" },
  warn: { Icon: AlertTriangle, cls: "text-danger" },
};

export function Toasts() {
  const toasts = useGame((s) => s.toasts);
  const dismiss = useGame((s) => s.dismissToast);
  return (
    <div className="pointer-events-none absolute bottom-24 right-4 z-40 flex w-80 flex-col gap-2">
      {toasts.map((t) => {
        const { Icon, cls } = TONE[t.tone ?? "info"];
        return (
          <button
            key={t.id}
            onClick={() => dismiss(t.id)}
            className="glass toast-in pointer-events-auto flex items-start gap-3 rounded-2xl p-3 text-left"
          >
            <div className={clsx("mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl bg-surface-2", cls)}>
              <Icon className="size-4" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold">{t.title}</div>
              {t.body && <div className="text-xs text-muted">{t.body}</div>}
            </div>
          </button>
        );
      })}
    </div>
  );
}
