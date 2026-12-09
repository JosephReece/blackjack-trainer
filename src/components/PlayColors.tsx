"use client";

import { PLAY_COLOR, PLAY_COLORS, PlayColors, playVars } from "@/lib/palette";
import { PencilRing } from "./paper";

/** Pick the colours of the strategy charts and play buttons, each shown as a strip cut from a chart. */
export function PlayColorPicker({ value, onChange }: { value: PlayColors; onChange: (v: PlayColors) => void }) {
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-2 @lg:grid-cols-4">
      {(Object.keys(PLAY_COLORS) as PlayColors[]).map((k) => (
        <button
          key={k}
          type="button"
          aria-pressed={k === value}
          onClick={() => onChange(k)}
          className={`relative flex flex-col items-center gap-1 px-2 py-2 text-xs ${k === value ? "font-semibold" : "text-ink/80 hover:text-ink"}`}
        >
          <span className="flex border border-ink" style={playVars(k)} aria-hidden>
            {["H", "S", "D", "P", "R"].map((c) => (
              <span key={c} className={`flex h-6 w-5 items-center justify-center border-ink text-[0.6875rem] font-bold not-first:border-l ${PLAY_COLOR[c]}`}>
                {c}
              </span>
            ))}
          </span>
          {PLAY_COLORS[k].label}
          <PencilRing seed={`colours-${k}`} on={k === value} />
        </button>
      ))}
    </div>
  );
}
