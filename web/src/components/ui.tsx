"use client";

import clsx from "clsx";
import type { ButtonHTMLAttributes, ReactNode } from "react";

/**
 * Shared UI primitives. Every panel uses these so the app looks consistent.
 * Panels render inside a scroll container (desktop: 400px sidebar; phone: full-width bottom sheet),
 * so keep layouts single-column and use px-4 / gap-3 spacing.
 */

export function PanelHeader({ title, subtitle, right }: { title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 px-4 pb-3 pt-4">
      <div className="min-w-0">
        <h2 className="font-display text-lg font-semibold tracking-tight">{title}</h2>
        {subtitle && <p className="mt-0.5 text-[13px] text-muted">{subtitle}</p>}
      </div>
      {right}
    </div>
  );
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-2 mt-1 flex items-center justify-between">
      <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">{children}</h3>
      {right}
    </div>
  );
}

export function Card({ className, children, onClick }: { className?: string; children: ReactNode; onClick?: () => void }) {
  const Comp = onClick ? "button" : "div";
  return (
    <Comp
      onClick={onClick}
      className={clsx(
        "block w-full rounded-2xl border border-line bg-surface-solid p-4 text-left",
        onClick && "cursor-pointer transition hover:border-accent/40 hover:bg-accent-soft/40 active:scale-[0.995]",
        className,
      )}
    >
      {children}
    </Comp>
  );
}

export function Pill({
  children,
  tone = "default",
  className,
}: {
  children: ReactNode;
  tone?: "default" | "accent" | "gold" | "success" | "xp" | "danger";
  className?: string;
}) {
  const tones = {
    default: "bg-surface-2 text-muted",
    accent: "bg-accent-soft text-accent",
    gold: "bg-gold/15 text-amber-700 dark:text-gold",
    success: "bg-success/12 text-success",
    xp: "bg-xp/12 text-xp",
    danger: "bg-danger/12 text-danger",
  };
  return (
    <span className={clsx("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium", tones[tone], className)}>
      {children}
    </span>
  );
}

export function ProgressBar({
  value,
  tone = "accent",
  className,
}: {
  value: number;
  tone?: "accent" | "gold" | "xp" | "success";
  className?: string;
}) {
  const colors = { accent: "bg-accent", gold: "bg-gold", xp: "bg-xp", success: "bg-success" };
  return (
    <div className={clsx("h-1.5 w-full overflow-hidden rounded-full bg-surface-2", className)}>
      <div
        className={clsx("h-full rounded-full transition-[width] duration-500", colors[tone])}
        style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }}
      />
    </div>
  );
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "ghost" | "outline" | "gold" | "danger" | "soft";
  size?: "sm" | "md" | "lg";
}) {
  const variants = {
    primary: "bg-accent text-white hover:brightness-110",
    gold: "bg-gold text-slate-950 hover:brightness-105",
    soft: "bg-accent-soft text-accent hover:brightness-95 dark:hover:brightness-125",
    ghost: "text-fg hover:bg-surface-2",
    outline: "border border-line bg-surface-solid text-fg hover:bg-surface-2",
    danger: "bg-danger text-white hover:brightness-110",
  };
  const sizes = { sm: "h-8 px-3 text-xs", md: "h-10 px-4 text-sm", lg: "h-12 px-5 text-[15px]" };
  return (
    <button
      type="button"
      {...props}
      className={clsx(
        "inline-flex select-none items-center justify-center gap-2 rounded-xl font-medium transition active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45",
        variants[variant],
        sizes[size],
        className,
      )}
    />
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface-solid p-3">
      <div className="text-[11px] font-medium text-muted">{label}</div>
      <div className="mt-0.5 font-display text-lg font-semibold tabular-nums">{value}</div>
      {hint && <div className="text-[11px] text-muted">{hint}</div>}
    </div>
  );
}

export function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
  className,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div className={clsx("inline-flex rounded-xl bg-surface-2 p-1", className)} role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={clsx(
            "flex-1 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition",
            value === o.value ? "bg-surface-solid text-fg shadow-sm" : "text-muted hover:text-fg",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function EmptyState({ icon, title, body, action }: { icon?: ReactNode; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-line px-6 py-8 text-center">
      {icon && <div className="mb-2 text-muted">{icon}</div>}
      <p className="text-sm font-medium">{title}</p>
      {body && <p className="mt-1 text-xs text-muted">{body}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}
