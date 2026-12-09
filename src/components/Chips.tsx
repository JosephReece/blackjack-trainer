"use client";

import { Undo2 } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { BetQ } from "@/lib/engine";
import { fmtSigned } from "@/lib/engine";
import { dropChip, pace } from "@/lib/motion";
import { CutWord } from "./paper";
import { chipValues } from "@/lib/settings";
import { sfx } from "@/lib/sound";

/** Casino colours by denomination, in card; any other value falls back by position in the tray. */
const CHIP_STYLE: Record<number, { sheet: string; mark: string }> = {
  1: { sheet: "#f6f4ee", mark: "#6f8cc9" },
  5: { sheet: "#cf4d46", mark: "#f6f4ee" },
  25: { sheet: "#3c8043", mark: "#f6f4ee" },
  100: { sheet: "#35322f", mark: "#f6f4ee" },
  500: { sheet: "#7d5f94", mark: "#f2d35d" },
  1000: { sheet: "#f2d35d", mark: "#35322f" },
  5000: { sheet: "#d98245", mark: "#f6f4ee" },
};
const FALLBACK = [CHIP_STYLE[5], CHIP_STYLE[25], CHIP_STYLE[100], CHIP_STYLE[500]];

function chipStyle(value: number, unit: number) {
  return CHIP_STYLE[value] ?? FALLBACK[Math.max(0, chipValues(unit).indexOf(value))];
}

const money = (n: number) => (n >= 1000 ? `$${n / 1000}k` : `$${n}`);

/** px at normal scale, as rem so chips follow the interface scale */
const rem = (px: number) => `${px / 16}rem`;

/** One chip: a disc of thick card, eight notches of a second colour, and a white disc glued in the middle. */
export function Chip({ value, unit, size = 56, chipRef }: { value: number; unit: number; size?: number; chipRef?: React.Ref<HTMLDivElement> }) {
  const c = chipStyle(value, unit);
  const label = money(value);
  return (
    <div
      ref={chipRef}
      className="relative shrink-0 rounded-full"
      style={{
        width: rem(size),
        height: rem(size),
        background: `var(--grain), repeating-conic-gradient(from ${value % 40}deg, ${c.mark} 0deg 15deg, ${c.sheet} 15deg 45deg)`,
        // Three laminated layers of card, seen from just above.
        boxShadow: `0 ${rem(size * 0.025)} 0 color-mix(in srgb, ${c.sheet} 78%, #000), 0 ${rem(size * 0.05)} 0 color-mix(in srgb, ${c.sheet} 60%, #000), calc(0.1rem + var(--lift) * 0.4rem) calc(${rem(size * 0.05)} + 0.2rem + var(--lift) * 1.2rem) calc(0.25rem + var(--lift) * 1rem) rgb(43 30 10 / 0.42)`,
      }}
    >
      <div
        className="absolute flex items-center justify-center rounded-full font-cut font-black text-ink"
        style={{
          inset: rem(size * 0.17),
          background: "var(--grain-fine), #f9f7f1",
          fontSize: rem(size * (label.length >= 4 ? 0.26 : 0.34)),
          boxShadow: "0 0.03rem 0 rgb(43 30 10 / 0.45), 0.04rem 0.1rem 0.12rem rgb(43 30 10 / 0.4)",
        }}
      >
        {label}
      </div>
    </div>
  );
}

/** The chip that's just been added, tossed on from above. */
function DroppedChip(props: { value: number; unit: number; size: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => (ref.current ? dropChip(ref.current) : undefined), []);
  return <Chip {...props} chipRef={ref} />;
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

/** A stack of chips seen from the side, biggest at the bottom. `drop` is the value of the chip that's just landing. */
export function ChipStack({ chips, unit, size = 60, drop }: { chips: number[]; unit: number; size?: number; drop?: number }) {
  const ordered = [...chips].sort((a, b) => b - a);
  const step = Math.max(3, size * 0.09);
  const shown = ordered.slice(0, 14);
  const landing = drop === undefined ? -1 : shown.lastIndexOf(drop);
  return (
    <div className="relative" style={{ width: rem(size), height: rem(size + step * Math.max(0, shown.length - 1)) }}>
      {shown.map((v, i) => (
        <div key={`${i}-${v}`} className="absolute" style={{ bottom: rem(i * step), left: rem([0, 1.6, -1.2, 0.7, -1.8][i % 5]) }}>
          {i === landing ? <DroppedChip value={v} unit={unit} size={size} /> : <Chip value={v} unit={unit} size={size} />}
        </div>
      ))}
    </div>
  );
}

const sum = (chips: number[]) => chips.reduce((a, b) => a + b, 0);

/**
 * The bet being built, coloured up as it grows: five $5 chips become a $25. The chip just added lands first,
 * then the small ones are changed for the bigger one. Mounted afresh for each change to the bet.
 */
function BetStack({ placed, unit, added }: { placed: number[]; unit: number; added: boolean }) {
  const last = placed[placed.length - 1];
  const before = [...chipsFor((sum(placed) - last) / unit, unit), last];
  const after = chipsFor(sum(placed) / unit, unit);
  const [changed, setChanged] = useState(!added || after.length >= before.length);
  useEffect(() => {
    if (changed) return;
    const t = setTimeout(() => {
      sfx.play("chips");
      setChanged(true);
    }, 340 * pace());
    return () => clearTimeout(t);
  }, [changed]);
  const count = (chips: number[], v: number) => chips.filter((x) => x === v).length;
  const bigger = after.find((v) => count(after, v) > count(before, v));
  return changed ? <ChipStack key="after" chips={after} unit={unit} size={64} drop={added ? (bigger ?? last) : undefined} /> : <ChipStack key="before" chips={before} unit={unit} size={64} drop={last} />;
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
  const total = sum(placed);
  // Taking a chip back shouldn't toss one on.
  const [bet, setBet] = useState({ chips: placed.length, added: true });
  if (bet.chips !== placed.length) setBet({ chips: placed.length, added: placed.length > bet.chips });
  const tooMuch = bank !== undefined && total > bank;
  const values = chipValues(unit);
  const kbd = (k: string) => (keyHints ? <kbd className="ml-1.5 pointer-coarse:hidden border border-ink/45 px-1 font-sans text-[0.625rem]">{k}</kbd> : null);
  const btn = "paper paper-button flex items-center px-3 py-1.5 pointer-coarse:py-2.5 text-xs odd:edge-2";

  return (
    <div className={`flex flex-col items-center gap-4 low:gap-1 squat:grid squat:grid-cols-[auto_1fr] squat:gap-x-6 squat:gap-y-3 ${disabled ? "pointer-events-none" : ""}`}>
      <div className="flex flex-col items-center gap-2 squat:col-start-2">
        <div className="low:hidden"><CutWord text="Place your bet" className="text-3xl" /></div>
        {q.hidden ? (
          <div className="paper px-3 py-1 text-sm">Use your running count</div>
        ) : (
          <div className="paper px-4 py-1 text-sm">
            {`TC ${fmtSigned(q.tc)}`}
          </div>
        )}
      </div>

      {/* Betting circle */}
      <div className="flex flex-col items-center gap-2 squat:col-start-1 squat:row-span-3 squat:row-start-1">
        <div className="flex size-[clamp(4.5rem,100cqh-27rem,10rem)] items-end justify-center cutout rounded-full pb-5">
          {placed.length > 0 && <BetStack key={`${placed.length}-${total}`} placed={placed} unit={unit} added={bet.added} />}
        </div>
        {bank !== undefined && (
          <div className="paper px-2.5 py-0.5 text-center text-[0.75rem]">
            Bankroll ${bank.toLocaleString()}
            {reserve && unit * 2 <= bank && <span>, keep a double behind: bet up to ${Math.floor(bank / unit / 2) * unit}</span>}
          </div>
        )}
        <div className="h-5 text-sm tabular-nums">
          {total > 0 && (
            <span className={`paper px-2.5 py-0.5 ${tooMuch ? "text-neg" : ""}`}>
              ${total.toLocaleString()} <span className="text-ink/75">{total / unit} unit{total / unit === 1 ? "" : "s"}</span>
              {tooMuch && <span className="ml-2">more than your bankroll</span>}
            </span>
          )}
        </div>
      </div>

      {/* Chip tray */}
      <div className={`flex items-end justify-center gap-3 ${disabled ? "opacity-40" : ""}`}>
        {values.map((v, i) => (
          <button key={v} onClick={() => onAdd(v)} className="paper-button flex flex-col items-center gap-1.5" title={`Add a ${money(v)} chip (${i + 1})`}>
            <Chip value={v} unit={unit} size={56} />
            {keyHints && <kbd className="paper pointer-coarse:hidden px-1.5 font-sans text-[0.6875rem]">{i + 1}</kbd>}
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
          className="paper paper-button construction edge-4 flex items-center px-6 py-2 pointer-coarse:py-2.5 font-cut text-xl leading-none [--sheet:var(--color-cut-yellow)]"
        >
          Deal{kbd("↵")}
        </button>
      </div>
    </div>
  );
}
