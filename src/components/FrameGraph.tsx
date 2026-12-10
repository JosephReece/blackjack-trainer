"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

/** How much each graph remembers. */
const FRAMES = 240;
const SECONDS = 60;
/** The tallest frame the lower graph can show; anything slower is cut off at the top. */
const TALLEST = 60;
const INK = "#2b2622";
const FAINT = "rgb(43 38 34 / 0.22)";
const STEADY = "#4f9149";
const SLOW = "#ad2f29";

interface Second {
  fps: number;
  worst: number;
}

interface Log {
  frames: number[];
  seconds: Second[];
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const empty = (): Log => ({ frames: [], seconds: [] });

/** A canvas cleared and scaled for the screen, ready to draw on in CSS pixels. */
function page(canvas: HTMLCanvasElement | null) {
  const g = canvas?.getContext("2d");
  if (!canvas || !g) return null;
  const [w, h, d] = [canvas.clientWidth, canvas.clientHeight, window.devicePixelRatio || 1];
  if (!w) return null;
  if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) Object.assign(canvas, { width: Math.round(w * d), height: Math.round(h * d) });
  g.setTransform(d, 0, 0, d, 0, 0);
  g.clearRect(0, 0, w, h);
  g.font = "10px sans-serif";
  return { g, w, h };
}

function guide(g: CanvasRenderingContext2D, w: number, y: number, label: string) {
  g.strokeStyle = FAINT;
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(0, Math.round(y) + 0.5);
  g.lineTo(w, Math.round(y) + 0.5);
  g.stroke();
  g.fillStyle = INK;
  g.fillText(label, 3, y - 3);
}

/** Frames a second, one point a second, with the newest at the right. */
function drawRate(canvas: HTMLCanvasElement | null, seconds: Second[], usual: number) {
  const p = page(canvas);
  if (!p) return;
  const { g, w, h } = p;
  const top = Math.max(60, Math.round(1000 / usual / 10) * 10) * 1.25;
  const y = (fps: number) => h - (Math.min(fps, top) / top) * h;
  for (const n of top > 100 ? [60, 120] : [30, 60]) guide(g, w, y(n), String(n));
  const x = (i: number) => w - 3 - ((seconds.length - 1 - i) / (SECONDS - 1)) * (w - 6);
  g.strokeStyle = STEADY;
  g.lineWidth = 2;
  g.lineJoin = "round";
  g.beginPath();
  seconds.forEach((s, i) => g.lineTo(x(i), y(s.fps)));
  g.stroke();
}

/** The time each frame took, a bar apiece, with the newest at the right. */
function drawFrames(canvas: HTMLCanvasElement | null, frames: number[], usual: number) {
  const p = page(canvas);
  if (!p) return;
  const { g, w, h } = p;
  const y = (ms: number) => h - (Math.min(ms, TALLEST) / TALLEST) * h;
  const bar = w / FRAMES;
  frames.forEach((ms, i) => {
    g.fillStyle = ms > usual * 1.5 ? SLOW : STEADY;
    g.fillRect(w - (frames.length - i) * bar, y(ms), Math.max(0.75, bar - 0.4), h);
  });
  guide(g, w, y(16.7), "17 ms");
  guide(g, w, y(33.3), "33 ms");
}

/**
 * Developer tool: how smoothly the app is drawing. It's a plain panel that floats over everything and can be dragged
 * by its heading. It only redraws its graphs a few times a second, so it hardly affects what it measures.
 */
export function FrameGraph({ onClose }: { onClose: () => void }) {
  const log = useRef<Log>(empty());
  const rate = useRef<HTMLCanvasElement>(null);
  const bars = useRef<HTMLCanvasElement>(null);
  const [now, setNow] = useState<{ fps: number; low: number; worst: number; slow: number } | null>(null);
  const [frozen, setFrozen] = useState(false);
  const [small, setSmall] = useState(false);
  const [spot, setSpot] = useState<string | null>(null);
  const [place, setPlace] = useState({ x: 0, y: 0 });
  const grab = useRef<{ x: number; y: number } | null>(null);
  const usual = useRef(1000 / 60);

  useEffect(() => {
    if (frozen) return;
    let id = 0;
    let last = 0;
    let drawn = 0;
    let second: number[] = [];
    const frame = (t: number) => {
      id = requestAnimationFrame(frame);
      const dt = t - last;
      const first = !last;
      last = t;
      if (first || dt <= 0) return;
      const { frames, seconds } = log.current;
      frames.push(dt);
      if (frames.length > FRAMES) frames.shift();
      second.push(dt);
      if (second.reduce((a, b) => a + b, 0) >= 1000) {
        seconds.push({ fps: 1000 / mean(second), worst: Math.max(...second) });
        if (seconds.length > SECONDS) seconds.shift();
        second = [];
      }
      if (t - drawn < 200) return;
      drawn = t;
      const sorted = [...frames].sort((a, b) => a - b);
      // The screen's own pace: 60 a second on most, 120 on some.
      usual.current = sorted[sorted.length >> 1];
      const recent = frames.slice(-60);
      setNow({
        fps: 1000 / mean(recent),
        low: 1000 / mean(sorted.slice(-Math.max(1, Math.round(sorted.length / 100)))),
        worst: sorted[sorted.length - 1],
        slow: frames.filter((x) => x > usual.current * 1.5).length,
      });
      drawRate(rate.current, seconds, usual.current);
      drawFrames(bars.current, frames, usual.current);
    };
    // Nothing is drawn while the window is hidden, which isn't a slow frame.
    const hidden = () => (last = 0);
    document.addEventListener("visibilitychange", hidden);
    id = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(id);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, [frozen]);

  // Opening it up again gives it new, blank canvases.
  useEffect(() => {
    if (small) return;
    drawRate(rate.current, log.current.seconds, usual.current);
    drawFrames(bars.current, log.current.frames, usual.current);
  }, [small]);

  const clear = () => {
    log.current = empty();
    setNow(null);
    drawRate(rate.current, [], usual.current);
    drawFrames(bars.current, [], usual.current);
  };
  /** Read a value off a graph under the pointer. */
  const read = (e: React.PointerEvent, kind: "seconds" | "frames") => {
    const r = e.currentTarget.getBoundingClientRect();
    const back = (r.right - e.clientX) / r.width;
    const { seconds, frames } = log.current;
    if (kind === "frames") {
      const ms = frames[frames.length - 1 - Math.floor(back * FRAMES)];
      setSpot(ms === undefined ? null : `This frame took ${ms.toFixed(1)} ms`);
    } else {
      const ago = Math.round(back * (SECONDS - 1));
      const s = seconds[seconds.length - 1 - ago];
      setSpot(s === undefined ? null : `${ago}s ago: ${s.fps.toFixed(0)} fps, slowest ${s.worst.toFixed(0)} ms`);
    }
  };
  const button = "border border-ink/40 px-2 py-0.5 hover:bg-ink/10";

  return (
    <div
      // Keeps the keyboard with the game: without this, Space would press the last button clicked here.
      onMouseDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      className="fixed bottom-3 left-3 z-[80] w-[min(19rem,calc(100vw-1.5rem))] border border-ink/50 bg-sheet text-xs text-ink tabular-nums"
      style={{ transform: `translate(${place.x}px, ${place.y}px)` }}
    >
      <div
        className="flex cursor-move touch-none select-none items-center gap-2 px-2 py-1.5"
        onPointerDown={(e) => {
          if ((e.target as Element).closest("button")) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          grab.current = { x: e.clientX - place.x, y: e.clientY - place.y };
        }}
        onPointerMove={(e) => grab.current && setPlace({ x: e.clientX - grab.current.x, y: e.clientY - grab.current.y })}
        onPointerUp={() => (grab.current = null)}
        onPointerCancel={() => (grab.current = null)}
      >
        <span className="text-base font-semibold leading-none">{now ? `${now.fps.toFixed(0)} fps` : "Measuring"}</span>
        <button className={`ml-auto ${button}`} onClick={() => setSmall((x) => !x)}>
          {small ? "Show graphs" : "Hide graphs"}
        </button>
        <button className="p-1 hover:bg-ink/10" title="Turn off the framerate graphs" onClick={onClose}>
          <X size="0.875rem" />
        </button>
      </div>
      {!small && (
        <div className="space-y-2 px-2 pb-2">
          <div>
            <div className="mb-0.5">Frames per second, last minute</div>
            <canvas ref={rate} className="block h-16 w-full bg-white/70" onPointerMove={(e) => read(e, "seconds")} onPointerLeave={() => setSpot(null)} />
          </div>
          <div>
            <div className="mb-0.5">Time per frame, last {FRAMES} frames</div>
            <canvas ref={bars} className="block h-20 w-full bg-white/70" onPointerMove={(e) => read(e, "frames")} onPointerLeave={() => setSpot(null)} />
          </div>
          <div className="min-h-8 leading-4">
            {spot ??
              (now && (
                <>
                  Slowest 1%: {now.low.toFixed(0)} fps. Worst frame: {now.worst.toFixed(0)} ms.
                  <br />
                  <span className="mr-1 inline-block h-2 w-2" style={{ background: SLOW }} />
                  Slow frames: {now.slow}
                </>
              ))}
          </div>
          <div className="flex gap-2">
            <button className={button} onClick={() => setFrozen((x) => !x)}>
              {frozen ? "Carry on" : "Freeze"}
            </button>
            <button className={button} onClick={clear}>
              Clear
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
