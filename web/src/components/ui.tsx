"use client";

import clsx from "clsx";
import type { ButtonHTMLAttributes, ReactNode } from "react";

/** Shared UI primitives. Panels should use these for a consistent look. */

export function PanelHeader({ title, subtitle, right }: { title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-5">
      <div>
        <h2 className="font-display text-xl font-semibold tracking-tight">{title}</h2>
        {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
      </div>
      {right}
    </div>
  );
}

export function Card({ className, children, onClick }: { className?: string; children: ReactNode; onClick?: () => void }) {
  return (
    <div
      onClick={onClick}
      className={clsx(
        "rounded-2xl border border-line bg-surface-2 p-4",
        onClick && "cursor-pointer transition hover:-translate-y-px hover:border-accent/40 hover:bg-accent-soft active:translate-y-0",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function Pill({ children, tone = "default", className }: { children: ReactNode; tone?: "default" | "accent" | "gold" | "success" | "xp" | "danger"; className?: string }) {
  const tones = {
    default: "bg-surface-2 text-muted border-line",
    accent: "bg-accent-soft text-accent border-accent/20",
    gold: "bg-gold/15 text-gold border-gold/25",
    success: "bg-success/12 text-success border-success/25",
    xp: "bg-xp/12 text-xp border-xp/25",
    danger: "bg-danger/12 text-danger border-danger/25",
  };
  return (
    <span className={clsx("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium", tones[tone], className)}>
      {children}
    </span>
  );
}

export function ProgressBar({ value, tone = "accent", className }: { value: number; tone?: "accent" | "gold" | "xp" | "success"; className?: string }) {
  const colors = { accent: "bg-accent", gold: "bg-gold", xp: "bg-xp", success: "bg-success" };
  return (
    <div className={clsx("h-2 w-full overflow-hidden rounded-full bg-surface-2 ring-1 ring-line", className)}>
      <div className={clsx("h-full rounded-full transition-all duration-500", colors[tone])} style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
    </div>
  );
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "outline" | "gold" | "danger"; size?: "sm" | "md" | "lg" }) {
  const variants = {
    primary: "bg-accent text-white hover:brightness-110 shadow-md shadow-accent/30 ring-1 ring-inset ring-white/15",
    gold: "bg-gold text-slate-950 hover:brightness-105 shadow-md shadow-gold/30",
    ghost: "text-fg hover:bg-surface-2",
    outline: "border border-line text-fg hover:bg-surface-2",
    danger: "bg-danger text-white hover:brightness-110",
  };
  const sizes = { sm: "h-8 px-3 text-xs", md: "h-10 px-4 text-sm", lg: "h-12 px-5 text-base" };
  return (
    <button
      {...props}
      className={clsx(
        "inline-flex items-center justify-center gap-2 rounded-xl font-medium transition active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50",
        variants[variant],
        sizes[size],
        className,
      )}
    />
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface-2 p-3">
      <div className="text-[11px] font-medium uppercase tracking-wider text-muted">{label}</div>
      <div className="mt-1 font-display text-xl font-semibold">{value}</div>
      {hint && <div className="text-xs text-muted">{hint}</div>}
    </div>
  );
}

export function SegmentedControl<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex rounded-xl border border-line bg-surface-2 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={clsx(
            "rounded-lg px-3 py-1.5 text-xs font-medium transition",
            value === o.value ? "bg-surface-solid text-fg shadow-sm" : "text-muted hover:text-fg",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
