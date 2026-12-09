"use client";

import { useEffect, useRef, useState } from "react";

const SECONDS = 10;

/**
 * "Keep this scale?" after a UI scale change, like a display resolution prompt: unless it's
 * confirmed in time the old scale comes back, so a scale that's unusable undoes itself.
 */
export function ScaleConfirm({ scale, previous, onKeep, onRevert }: { scale: number; previous: number; onKeep: () => void; onRevert: () => void }) {
  const [left, setLeft] = useState(SECONDS);
  // The latest handlers, so the timer and key listener never need restarting.
  const revert = useRef(onRevert);
  useEffect(() => {
    revert.current = onRevert;
  });

  useEffect(() => {
    const end = performance.now() + SECONDS * 1000;
    const timer = setInterval(() => {
      const ms = end - performance.now();
      if (ms <= 0) {
        clearInterval(timer);
        revert.current();
      } else setLeft(Math.ceil(ms / 1000));
    }, 100);
    // Captured first, so Escape doesn't also close Settings and no key reaches the table.
    const onKey = (e: KeyboardEvent) => {
      e.stopImmediatePropagation();
      if (e.key === "Escape") revert.current();
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      clearInterval(timer);
      window.removeEventListener("keydown", onKey, true);
    };
  }, []);

  const pct = (n: number) => `${Math.round(n * 100)}%`;
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4" onMouseDown={(e) => e.stopPropagation()}>
      <div role="alertdialog" aria-label="Keep this UI scale?" className="max-h-full w-full max-w-sm overflow-y-auto rounded-2xl border border-white/10 bg-zinc-950 p-5 text-white shadow-2xl">
        <h2 className="text-base font-medium">Keep the scale at {pct(scale)}?</h2>
        <p className="mt-1.5 text-sm text-white/60">
          Going back to {pct(previous)} in <span className="tabular-nums text-white">{left}</span> second{left === 1 ? "" : "s"}.
        </p>
        <div className="mt-4 h-1 overflow-hidden rounded-full bg-white/10">
          <div className="h-full rounded-full bg-emerald-400 transition-[width] duration-1000 ease-linear" style={{ width: `${((left - 1) / SECONDS) * 100}%` }} />
        </div>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button autoFocus onClick={onRevert} className="rounded-lg border border-white/15 px-4 py-2 text-sm text-white/80 hover:bg-white/10">
            Go back
          </button>
          <button onClick={onKeep} className="rounded-lg bg-emerald-400 px-4 py-2 text-sm font-semibold text-emerald-950 hover:bg-emerald-300">
            Keep {pct(scale)}
          </button>
        </div>
      </div>
    </div>
  );
}
