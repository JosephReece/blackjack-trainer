"use client";

import { PointerEvent, useRef } from "react";
import { pace } from "@/lib/motion";
import { sfx } from "@/lib/sound";

const sign = (n: number) => (n > 0 ? `+${n}` : String(n));

/**
 * The true count as a strip of card with a paper tab to slide along it. Each count has a cut-out bar as tall as
 * the number of plays that change there, so you can see where the count starts to matter.
 */
export function CountSlider({ counts, value, changes, onChange }: { counts: number[]; value: number; changes: number[]; onChange: (count: number) => void }) {
  const track = useRef<HTMLDivElement>(null);
  const at = counts.indexOf(value);
  const most = Math.max(1, ...changes);
  const go = (i: number) => {
    const next = Math.min(counts.length - 1, Math.max(0, i));
    if (next === at) return;
    sfx.play("click");
    onChange(counts[next]);
  };
  const point = (e: PointerEvent) => {
    const r = track.current!.getBoundingClientRect();
    go(Math.floor(((e.clientX - r.left) / r.width) * counts.length));
  };
  const n = changes[at];
  const says = value === 0 ? "Basic strategy" : `${n} ${n === 1 ? "play changes" : "plays change"}`;
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <span className="text-sm font-semibold">True count</span>
        <span className="text-sm">{says}</span>
      </div>
      <div
        ref={track}
        role="slider"
        tabIndex={0}
        aria-label="True count"
        aria-valuemin={counts[0]}
        aria-valuemax={counts[counts.length - 1]}
        aria-valuenow={value}
        aria-valuetext={`${sign(value)}, ${says}`}
        onPointerDown={(e) => {
          if (e.button) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          point(e);
        }}
        onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && point(e)}
        onKeyDown={(e) => {
          const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, Home: -99, End: 99 }[e.key];
          if (!step) return;
          e.preventDefault();
          e.stopPropagation();
          go(at + step);
        }}
        className="cutout relative flex h-[4.75rem] cursor-grab touch-pan-y select-none rounded-[0.4rem] [--hole:#d9d3c3] active:cursor-grabbing"
      >
        <div
          className="absolute -inset-y-1.5 left-0"
          style={{ width: `${100 / counts.length}%`, transform: `translateX(${at * 100}%)`, transition: `transform ${180 * pace()}ms cubic-bezier(0.3, 1.3, 0.5, 1)` }}
        >
          <div className="paper construction edge-3 absolute inset-y-0 -inset-x-0.5 [--lift:0.25] [--sheet:var(--color-cut-yellow)]" />
        </div>
        {counts.map((c, i) => (
          <div key={c} className="pointer-events-none relative flex flex-1 flex-col items-center justify-end pb-1">
            <div
              className={`stock-rough w-[58%] max-w-6 shadow-[0.06rem_0.1rem_0.1rem_rgb(43_30_10/0.4)] ${c < 0 ? "bg-cut-red" : "bg-cut-green"}`}
              style={{ height: changes[i] ? `${0.2 + (changes[i] / most) * 2.5}rem` : 0, transition: `height ${220 * pace()}ms ease-out` }}
            />
            <div className={`mt-1 w-full border-t border-ink/45 pt-0.5 text-center font-pencil leading-none ${i === at ? "text-2xl font-bold" : "text-lg text-ink/80"}`}>
              <span className="flex h-5 items-center justify-center">{sign(c)}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
