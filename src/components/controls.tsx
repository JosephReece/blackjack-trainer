"use client";

import { Minus, Plus } from "lucide-react";
import { ReactNode } from "react";

export function Section({ title, children, note }: { title: string; children: ReactNode; note?: string }) {
  return (
    <section className="border-b border-white/5 py-5 first:pt-0">
      <h3 className="mb-3 text-[0.6875rem] font-semibold uppercase tracking-[0.14em] text-white/40">{title}</h3>
      <div className="space-y-3">{children}</div>
      {note && <p className="mt-3 text-xs leading-relaxed text-white/35">{note}</p>}
    </section>
  );
}

export function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div className="min-w-0 flex-1 basis-32">
        <div className="text-sm text-white/85">{label}</div>
        {hint && <div className="text-xs text-white/35">{hint}</div>}
      </div>
      <div className="max-w-full">{children}</div>
    </div>
  );
}

export function Toggle({ value, onChange, disabled }: { value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={value}
      disabled={disabled}
      onClick={() => onChange(!value)}
      className={`relative h-5 w-9 rounded-full transition-colors disabled:opacity-30 ${value ? "bg-emerald-500" : "bg-white/15"}`}
    >
      <span
        className={`absolute left-0 top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${value ? "translate-x-4.5" : "translate-x-0.5"}`}
      />
    </button>
  );
}

export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: ReactNode; title?: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex max-w-full flex-wrap rounded-lg bg-white/5 p-0.5">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          title={o.title}
          onClick={() => onChange(o.value)}
          className={`flex items-center justify-center whitespace-nowrap rounded-md px-2.5 py-1 text-xs transition-colors ${
            o.value === value ? "bg-white font-medium text-zinc-900 shadow-sm" : "text-white/65 hover:text-white"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Stepper({
  value,
  onChange,
  min,
  max,
  step = 1,
  format,
}: {
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step?: number;
  format?: (v: number) => string;
}) {
  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v / step) * step));
  return (
    <div className="flex items-center gap-1 rounded-lg bg-white/5 p-0.5">
      <button
        type="button"
        aria-label="Decrease"
        className="flex h-6 w-6 items-center justify-center rounded-md text-white/60 hover:bg-white/10 hover:text-white"
        onClick={() => onChange(clamp(value - step))}
      >
        <Minus size="0.8125rem" />
      </button>
      <span className="min-w-12 text-center text-xs tabular-nums text-white/90">{format ? format(value) : value}</span>
      <button
        type="button"
        aria-label="Increase"
        className="flex h-6 w-6 items-center justify-center rounded-md text-white/60 hover:bg-white/10 hover:text-white"
        onClick={() => onChange(clamp(value + step))}
      >
        <Plus size="0.8125rem" />
      </button>
    </div>
  );
}

export function Chip({ active, onClick, children, title }: { active: boolean; onClick: () => void; children: ReactNode; title?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className={`rounded-full border px-3.5 py-1.5 text-sm transition-colors ${
        active
          ? "border-emerald-300 bg-emerald-400 font-medium text-emerald-950 shadow-md shadow-emerald-500/25"
          : "border-white/15 bg-white/5 text-white/65 hover:border-white/30 hover:text-white"
      }`}
    >
      {children}
    </button>
  );
}
