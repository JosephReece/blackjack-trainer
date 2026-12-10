"use client";

import { CSSProperties, ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { drawPencil, liveTable, riffle, rubOut } from "@/lib/motion";
import { pencilRing, STRIPS, windowPath } from "@/lib/paper";
import { SuitShape } from "./PlayingCard";

const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7) >>> 0;

/** Card edges: a thin line every few pixels, like a real stack seen from the side. */
export const cardEdges = (dir: "top" | "right") => `repeating-linear-gradient(to ${dir}, #f9f7f1 0 2px, #b5aa97 2px 3px)`;

/** Room round the ring, in rem, for the line to wander outside the words. */
const RING_PAD = 0.75;

/** A pencil ring round whatever it's placed in: drawn when `on`, rubbed out when not. */
export function PencilRing({ seed, on = true }: { seed: string; on?: boolean }) {
  const ref = useRef<SVGSVGElement>(null);
  const was = useRef<boolean | null>(null);
  useLayoutEffect(() => {
    const svg = ref.current!;
    if (on) {
      // Measured in hundredths of a rem, so the line is the same weight round any option.
      const host = svg.parentElement!;
      const unit = parseFloat(getComputedStyle(document.documentElement).fontSize) / 100;
      const [w, h, pad] = [host.offsetWidth / unit, host.offsetHeight / unit, RING_PAD * 100];
      svg.setAttribute("viewBox", `${-pad} ${-pad} ${w + pad * 2} ${h + pad * 2}`);
      svg.firstElementChild!.setAttribute("d", pencilRing(hash(seed), w, h));
    }
    // Rings already on a sheet when it's brought out are just there; drawing them all as it moves makes it stutter.
    const found = was.current !== false && !!svg.closest("[data-dialog]");
    const stop = on ? drawPencil(svg, 0, found) : rubOut(svg, !!was.current);
    was.current = on;
    return stop;
  }, [on, seed]);
  return (
    <svg ref={ref} preserveAspectRatio="none" className="pencil absolute z-10" style={{ inset: `${-RING_PAD}rem`, width: `calc(100% + ${RING_PAD * 2}rem)`, height: `calc(100% + ${RING_PAD * 2}rem)` }} aria-hidden>
      <path />
    </svg>
  );
}

/** Words cut out of paper, every letter at its own angle. Read out as one word. */
export function CutWord({ text, className = "", paper = "" }: { text: string; className?: string; paper?: string }) {
  return (
    <span className={`font-cut ${className}`} aria-label={text} role="text">
      {[...text].map((c, i) => {
        const h = hash(`${text}${i}`);
        return (
          <span key={i} aria-hidden data-letter className="inline-block" style={{ rotate: `${(((h % 100) / 50 - 1) * 4).toFixed(1)}deg`, translate: `0 ${(((h >> 7) % 100) / 1600 - 0.03).toFixed(3)}em` }}>
            <span data-boil className="inline-block">
              <span data-gust className={`cut-letter ${paper}`}>
                {c}
              </span>
            </span>
          </span>
        );
      })}
    </span>
  );
}

/** `at` is how far down each suit starts, so the table is never empty. */
const FALLING = (
  [
    ["s", 4, 3.4, 60, 0.12, 34], ["h", 15, 2.2, 85, 0.55, 27], ["d", 25, 2.9, 40, 0.86, 31], ["c", 36, 2.1, 75, 0.3, 25], ["h", 44, 3.8, 35, 0.7, 38],
    ["s", 55, 2.4, 80, 0.02, 28], ["d", 66, 2, 70, 0.42, 24], ["c", 77, 3.3, 45, 0.92, 35], ["h", 87, 2.5, 65, 0.22, 29], ["s", 94, 2.9, 50, 0.62, 33],
  ] as const
).map(([suit, left, size, mix, at, secs]) => ({ suit, left, size, mix, at, secs }));

/** Sheets of table paper with a window cut in each, stacked so you look down through them to the table. */
export function TableFrame({ deep }: { deep?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<[number, number] | null>(null);
  useEffect(() => {
    const el = ref.current!;
    const watch = new ResizeObserver(() => setSize([el.offsetWidth, el.offsetHeight]));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const rings = useMemo(() => {
    if (!size) return [];
    const unit = Math.min(...size) / 100;
    return (deep ? [7.5, 4.6, 2] : [3.4, 1.6]).map((inset, i) => ({ d: windowPath(...size, Math.min(inset * unit, 64), 17 + i * 6), mix: deep ? [30, 65, 100][i] : [45, 100][i] }));
  }, [size, deep]);
  const ready = !!size;
  useLayoutEffect(() => (deep && ready && ref.current ? liveTable(ref.current) : undefined), [deep, ready]);
  return (
    // Fixed to the window, so the table holds still while papers scroll over it or the page changes length.
    <div ref={ref} className="pointer-events-none fixed inset-0 overflow-hidden bg-felt" aria-hidden>
      {/* Cut-out suits drifting down between the table and the sheets above it. */}
      {deep &&
        FALLING.map((f, i) => (
          <div key={i} data-fall={f.at} className="absolute inset-x-0 top-0 h-full" style={{ "--fall": f.secs } as CSSProperties}>
            <div data-blow className="absolute" style={{ left: `${f.left}%`, width: `${f.size}rem`, color: `color-mix(in srgb, var(--felt-1) ${f.mix}%, var(--felt-2))` }}>
              {/* The shadow is on the piece that moves, so it is drawn once and then just carried along. */}
              <div data-rock style={{ filter: `drop-shadow(0.12rem ${0.2 + f.size * 0.08}rem 0.15rem rgb(43 30 10 / 0.35))` }}>
                <SuitShape suit={f.suit} />
              </div>
            </div>
          </div>
        ))}
      {rings.map((r, i) => (
        <div key={i} data-ring className="absolute -inset-[1px]">
          <div className="absolute inset-0" style={{ filter: "drop-shadow(0.15rem 0.35rem 0.35rem rgb(43 30 10 / 0.42))" }}>
          <div className="absolute inset-0" style={{ clipPath: `path(evenodd, "${r.d}")`, background: `var(--grain), color-mix(in srgb, var(--felt-1) ${r.mix}%, var(--felt-2))` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Under the reports and the receipt: the side of a cardboard box. Fixed, like the table. */
export function Cardboard() {
  return <div className="cardboard pointer-events-none fixed inset-0" aria-hidden />;
}

/** Big squares, as these sheets fill the window. */
const GRID = "linear-gradient(rgb(43 38 34 / 0.17) 0.08rem, transparent 0) 0 0 / 1.75rem 1.75rem, linear-gradient(90deg, rgb(43 38 34 / 0.17) 0.08rem, transparent 0) 0 0 / 1.75rem 1.75rem";

/** The sheets of grid paper pulled across when the screen changes (see turnPage), and where loose paper flies about. */
export function PageTurn() {
  return (
    <>
      <div id="sweep-layer" className="pointer-events-none fixed inset-0 z-40 overflow-hidden" aria-hidden />
      <div className="pointer-events-none fixed inset-0 z-[70] overflow-hidden" aria-hidden>
        {["var(--color-cut-yellow)", "var(--color-cut-red)", "var(--color-sheet)"].map((c, i) => (
          <div key={c} data-turn className="invisible absolute -inset-x-[8%] -inset-y-[10%]" style={{ filter: "drop-shadow(0 0 0.6rem rgb(43 30 10 / 0.45))" }}>
            <div className="absolute inset-0" style={{ clipPath: STRIPS[i], background: "#fffdf8" }} />
            <div className="absolute inset-x-0 inset-y-[0.3rem]" style={{ clipPath: STRIPS[(i + 1) % 3], background: `${GRID}, var(--grain), ${c}` }} />
          </div>
        ))}
      </div>
    </>
  );
}

/** Shown over the table while a new shoe is shuffled. */
export function Riffle({ back }: { back: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => (ref.current ? riffle(ref.current) : undefined), []);
  return (
    <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center" aria-hidden>
      <div ref={ref} className="invisible relative w-28" style={{ "--lift": 0.6 } as CSSProperties}>
        <div className="aspect-[5/7]" />
        {Array.from({ length: 12 }, (_, i) => (
          <div key={i} data-half={i % 2 ? "r" : "l"} className="absolute inset-x-0" style={{ top: `${-i * 0.14}rem` }}>
            {back}
          </div>
        ))}
      </div>
    </div>
  );
}
