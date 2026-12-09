"use client";

import { Minus, Plus } from "lucide-react";
import { ReactNode, useLayoutEffect, useRef } from "react";
import { pressOn } from "@/lib/motion";
import { sfx } from "@/lib/sound";
import { PencilRing } from "./paper";

export function Section({ title, children, note }: { title: string; children: ReactNode; note?: string }) {
  return (
    <section className="border-b border-dashed border-ink/35 py-5 first:pt-0">
      <h3 className="mb-3 font-cut text-xl leading-none">{title}</h3>
      <div className="space-y-3">{children}</div>
      {note && <p className="mt-3 text-xs leading-relaxed text-ink/70">{note}</p>}
    </section>
  );
}

export function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div className="min-w-0 flex-1 basis-32">
        <div className="text-sm">{label}</div>
        {hint && <div className="text-xs text-ink/70">{hint}</div>}
      </div>
      <div className="max-w-full">{children}</div>
    </div>
  );
}

/** True once the component has been on screen, so marks only animate when they're made, not when they're found. */
function useSettled() {
  const settled = useRef(false);
  useLayoutEffect(() => {
    const id = setTimeout(() => (settled.current = true), 60);
    return () => clearTimeout(id);
  }, []);
  return settled;
}

/** A paper tab that slides along a slot cut in the page. */
export function Toggle({ value, onChange, disabled }: { value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={value}
      disabled={disabled}
      onClick={() => {
        sfx.play("click");
        onChange(!value);
      }}
      className="cutout relative h-6 w-12 rounded-[0.3rem] transition-[--hole] disabled:opacity-35"
      style={{ "--hole": value ? "#4f9149" : "#a59d90" } as React.CSSProperties}
    >
      <span className={`paper absolute -top-0.5 left-0 flex h-7 w-6 items-center justify-center font-cut text-[0.6875rem] transition-transform duration-150 ${value ? "translate-x-6 edge-2" : ""}`}>
        {value ? "On" : "Off"}
      </span>
    </button>
  );
}

/** Takes up its bold width either way, so choosing something never nudges its neighbours. */
export function Steady({ children }: { children: ReactNode }) {
  return (
    <span className="grid justify-items-center">
      <span className="invisible font-semibold [grid-area:1/1]" aria-hidden>
        {children}
      </span>
      <span className="[grid-area:1/1]">{children}</span>
    </span>
  );
}

/** Printed options with your choice circled in pencil. */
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
    <div className="relative -left-1 flex max-w-full flex-wrap">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          title={o.title}
          aria-pressed={o.value === value}
          onClick={() => {
            if (o.value === value) return;
            sfx.play("pencil");
            onChange(o.value);
          }}
          className={`relative flex items-center justify-center whitespace-nowrap px-2.5 py-1 text-[0.8125rem] pointer-coarse:py-2 ${
            o.value === value ? "font-semibold" : "text-ink/75 hover:text-ink hover:underline hover:decoration-dashed hover:underline-offset-4"
          }`}
        >
          <Steady>{o.label}</Steady>
          <PencilRing seed={String(o.value)} on={o.value === value} />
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
  const go = (v: number) => {
    sfx.play("click");
    onChange(clamp(v));
  };
  const btn = "paper paper-button construction flex h-7 w-7 items-center justify-center [--sheet:var(--color-cut-yellow)]";
  return (
    <div className="flex items-center gap-1">
      <button type="button" aria-label="Decrease" className={btn} onClick={() => go(value - step)}>
        <Minus size="0.8125rem" strokeWidth={3} />
      </button>
      <span className="min-w-18 whitespace-nowrap text-center font-pencil text-lg leading-none">{format ? format(value) : value}</span>
      <button type="button" aria-label="Increase" className={`${btn} edge-3`} onClick={() => go(value + step)}>
        <Plus size="0.8125rem" strokeWidth={3} />
      </button>
    </div>
  );
}

/** A cut-out for the page: a dashed guide until it's chosen, then a piece of coloured paper stuck over it. */
export function Chip({ active, onClick, children, title }: { active: boolean; onClick: () => void; children: ReactNode; title?: string }) {
  const piece = useRef<HTMLSpanElement>(null);
  const settled = useSettled();
  useLayoutEffect(() => (active && settled.current && piece.current ? pressOn(piece.current) : undefined), [active, settled]);
  return (
    <button
      type="button"
      onClick={() => {
        sfx.play(active ? "click" : "snip");
        onClick();
      }}
      title={title}
      aria-pressed={active}
      className="guide relative text-sm text-ink/85 hover:border-ink hover:text-ink"
    >
      <span className={`block px-3 py-1.5 pointer-coarse:py-2 ${active ? "invisible" : ""}`}>
        <Steady>{children}</Steady>
      </span>
      {active && (
        <span ref={piece} data-piece className="paper construction absolute -inset-px flex items-center justify-center whitespace-nowrap font-semibold text-ink [--sheet:var(--color-cut-yellow)]">
          {children}
        </span>
      )}
    </button>
  );
}
