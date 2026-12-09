"use client";

import { Undo2 } from "lucide-react";
import type { BetQ } from "@/lib/engine";
import { fmtSigned } from "@/lib/engine";
import { chipValues } from "@/lib/settings";

/** Casino colours by denomination; any other value falls back by position in the tray. */
const CHIP_STYLE: Record<number, { bg: string; ink: string; edge: string }> = {
  1: { bg: "#f4f4f5", ink: "#1e3a8a", edge: "#2563eb" },
  5: { bg: "#dc2626", ink: "#ffffff", edge: "#ffffff" },
  25: { bg: "#15803d", ink: "#ffffff", edge: "#ffffff" },
  100: { bg: "#18181b", ink: "#ffffff", edge: "#e4e4e7" },
  500: { bg: "#7c3aed", ink: "#ffffff", edge: "#facc15" },
  1000: { bg: "#f59e0b", ink: "#1c1917", edge: "#1c1917" },
  5000: { bg: "#c2410c", ink: "#ffffff", edge: "#fde68a" },
};
const FALLBACK = [CHIP_STYLE[5], CHIP_STYLE[25], CHIP_STYLE[100], CHIP_STYLE[500]];

function chipStyle(value: number, unit: number) {
  return CHIP_STYLE[value] ?? FALLBACK[Math.max(0, chipValues(unit).indexOf(value))];
}

const money = (n: number) => (n >= 1000 ? `$${n / 1000}k` : `$${n}`);

/** One casino chip: coloured disc, striped edge, value in the middle. */
/** px at normal scale, as rem so chips follow the interface scale */
const rem = (px: number) => `${px / 16}rem`;

export function Chip({ value, unit, size = 56, className = "" }: { value: number; unit: number; size?: number; className?: string }) {
  const c = chipStyle(value, unit);
  const label = money(value);
  return (
    <div
      className={`relative shrink-0 rounded-full shadow-md shadow-black/40 ${className}`}
      style={{
        width: rem(size),
        height: rem(size),
        background: `repeating-conic-gradient(${c.edge} 0deg 14deg, ${c.bg} 14deg 45deg)`,
      }}
    >
      <div
        className="absolute flex items-center justify-center rounded-full font-bold tabular-nums"
        style={{
          inset: rem(size * 0.13),
          background: c.bg,
          color: c.ink,
          border: `${Math.max(1, size * 0.03)}px solid ${c.edge}`,
          // longer values ("$100", "$500") get a smaller face so they stay inside the inlay
          fontSize: rem(size * (label.length >= 4 ? 0.19 : 0.24)),
          letterSpacing: label.length >= 4 ? "-0.03em" : undefined,
          boxShadow: "inset 0 2px 4px rgba(0,0,0,0.25)",
        }}
      >
        {label}
      </div>
    </div>
  );
}

/** Split a bet into chips, largest first (as a dealer would colour it up). */
export function chipsFor(units: number, unit: number): number[] {
  let left = units * unit;
  const out: number[] = [];
  for (const d of [...chipValues(unit)].reverse()) {
    while (left >= d) {
      out.push(d);
      left -= d;
    }
  }
  return out;
}

/** A stack of chips seen from the side. The newest chip drops in. */
export function ChipStack({ chips, unit, size = 60, animateLast = false }: { chips: number[]; unit: number; size?: number; animateLast?: boolean }) {
  const ordered = [...chips].sort((a, b) => b - a);
  const step = Math.max(3, size * 0.09);
  const shown = ordered.slice(0, 14);
  return (
    <div className="relative" style={{ width: rem(size), height: rem(size + step * Math.max(0, shown.length - 1)) }}>
      {shown.map((v, i) => (
        <div key={`${i}-${v}`} className="absolute left-0" style={{ bottom: rem(i * step) }}>
          <Chip value={v} unit={unit} size={size} className={animateLast && i === shown.length - 1 ? "anim-chip" : ""} />
        </div>
      ))}
    </div>
  );
}

/** The betting step: build a bet from chips on the circle, then deal. */
export function BetView({
  q,
  unit,
  placed,
  lastUnits,
  bank,
  canSitOut,
  reserve,
  disabled,
  keyHints,
  onAdd,
  onUndo,
  onClear,
  onRebet,
  onSitOut,
  onDeal,
}: {
  q: BetQ;
  unit: number;
  placed: number[];
  lastUnits: number;
  bank?: number;
  canSitOut: boolean;
  /** keep enough behind to double */
  reserve?: boolean;
  disabled: boolean;
  keyHints: boolean;
  onAdd: (value: number) => void;
  onUndo: () => void;
  onClear: () => void;
  onRebet: () => void;
  onSitOut: () => void;
  onDeal: () => void;
}) {
  const total = placed.reduce((a, b) => a + b, 0);
  const tooMuch = bank !== undefined && total > bank;
  const values = chipValues(unit);
  const kbd = (k: string) => (keyHints ? <kbd className="ml-1.5 pointer-coarse:hidden rounded bg-black/25 px-1 font-sans text-[0.625rem] opacity-70">{k}</kbd> : null);
  const btn = "flex items-center rounded-lg border border-white/15 bg-black/20 px-3 py-1.5 pointer-coarse:py-2.5 text-xs text-white/80 transition-colors hover:border-white/30 hover:bg-black/30 disabled:opacity-30";

  return (
    <div className={`flex flex-col items-center gap-4 squat:grid squat:grid-cols-[auto_1fr] squat:gap-x-6 squat:gap-y-3 ${disabled ? "pointer-events-none" : ""}`}>
      <div className="flex flex-col items-center gap-2 squat:col-start-2">
        <div className="low:hidden text-xs uppercase tracking-[0.2em] text-white/45">Place your bet</div>
        {q.hidden ? (
          <div className="text-sm text-white/60">Use your running count</div>
        ) : (
          <div className="rounded-full border border-white/15 bg-black/20 px-4 py-1 text-sm tabular-nums text-white/85">
            {`TC ${fmtSigned(q.tc)}`}
          </div>
        )}
      </div>

      {/* Betting circle */}
      <div className="flex flex-col items-center gap-2 squat:col-start-1 squat:row-span-3 squat:row-start-1">
        <div className="flex size-[clamp(5rem,100cqh-26rem,10rem)] items-end justify-center rounded-full border-2 border-dashed border-white/30 bg-black/10 pb-5 shadow-inner">
          {placed.length > 0 ? (
            <ChipStack chips={placed} unit={unit} size={64} animateLast />
          ) : (
            <span className="m-auto px-2 text-center text-xs text-white/35">Tap chips to bet</span>
          )}
        </div>
        {bank !== undefined && (
          <div className="text-center text-[0.6875rem] tabular-nums text-white/45">
            Bankroll ${bank.toLocaleString()}
            {reserve && unit * 2 <= bank && <span>, keep a double behind: bet up to ${Math.floor(bank / unit / 2) * unit}</span>}
          </div>
        )}
        <div className="h-5 text-sm tabular-nums">
          {total > 0 && (
            <span className={tooMuch ? "text-rose-300" : "text-white/90"}>
              ${total.toLocaleString()} <span className="text-white/45">{total / unit} unit{total / unit === 1 ? "" : "s"}</span>
              {tooMuch && <span className="ml-2">more than your bankroll</span>}
            </span>
          )}
        </div>
      </div>

      {/* Chip tray */}
      <div className={`flex items-end justify-center gap-3 ${disabled ? "opacity-40" : ""}`}>
        {values.map((v, i) => (
          <button key={v} onClick={() => onAdd(v)} className="group flex flex-col items-center gap-1" title={`Add a ${money(v)} chip (${i + 1})`}>
            <Chip value={v} unit={unit} size={56} className="transition-transform group-hover:-translate-y-1 group-active:translate-y-0" />
            {keyHints && <kbd className="pointer-coarse:hidden rounded bg-black/25 px-1.5 font-sans text-[0.625rem] text-white/60">{i + 1}</kbd>}
          </button>
        ))}
      </div>

      <div className={`flex flex-wrap items-center justify-center gap-2 ${disabled ? "opacity-40" : ""}`}>
        <button className={btn} onClick={onUndo} disabled={placed.length === 0} title="Remove the last chip (Backspace)">
          <Undo2 size="0.8125rem" className="mr-1" /> Undo{kbd("⌫")}
        </button>
        <button className={btn} onClick={onClear} disabled={placed.length === 0}>
          Clear{kbd("X")}
        </button>
        <button className={btn} onClick={onRebet} disabled={lastUnits <= 0}>
          Rebet{lastUnits > 0 ? ` $${lastUnits * unit}` : ""}
          {kbd("R")}
        </button>
        {canSitOut && (
          <button className={btn} onClick={onSitOut}>
            Sit out{kbd("0")}
          </button>
        )}
        <button
          onClick={onDeal}
          disabled={total === 0 || tooMuch}
          className="flex items-center rounded-lg bg-emerald-500 px-5 py-1.5 pointer-coarse:py-2.5 text-sm font-semibold text-white shadow-lg shadow-emerald-900/40 transition-colors hover:bg-emerald-400 disabled:opacity-30"
        >
          Deal{kbd("↵")}
        </button>
      </div>
    </div>
  );
}
