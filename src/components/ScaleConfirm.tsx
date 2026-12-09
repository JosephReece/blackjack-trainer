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
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#2b1e0a]/50 p-4" onMouseDown={(e) => e.stopPropagation()}>
      <div role="alertdialog" aria-label="Keep this UI scale?" className="paper edge-2 w-full max-w-sm p-6">
        <h2 className="font-cut text-3xl leading-tight">Keep the scale at {pct(scale)}?</h2>
        <p className="mt-1.5 text-sm">
          Going back to {pct(previous)} in <span className="font-pencil text-xl leading-none">{left}</span> second{left === 1 ? "" : "s"}.
        </p>
        <div className="mt-4 h-2.5 bg-ink/10">
          <div className="stock-rough h-full bg-cut-red transition-[width] duration-1000 ease-linear" style={{ width: `${((left - 1) / SECONDS) * 100}%` }} />
        </div>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button autoFocus onClick={onRevert} className="paper paper-button px-4 py-2 text-sm [--sheet:#fffdf8]">
            Go back
          </button>
          <button onClick={onKeep} className="paper paper-button construction edge-3 px-5 py-2 font-cut text-xl leading-none [--sheet:var(--color-cut-yellow)]">
            Keep {pct(scale)}
          </button>
        </div>
      </div>
    </div>
  );
}
