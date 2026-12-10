"use client";

import { RefObject, useEffect, useRef } from "react";
import { rattle, everyFrame } from "@/lib/motion";
import { sfx } from "@/lib/sound";

const EDGE = { stroke: "rgb(43 30 10 / 0.28)", strokeWidth: 0.8, strokeLinejoin: "round" } as const;
const [CX, CY, R] = [60, 72, 33];
const at = (turn: number, r: number) => [CX + r * Math.sin(turn * 2 * Math.PI), CY - r * Math.cos(turn * 2 * Math.PI)];

/** The slice of the face from the hand round to twelve: the time still left. */
const slice = (gone: number) => {
  if (gone >= 1) return "";
  if (gone <= 0) return `M${CX} ${CY - R}A${R} ${R} 0 1 1 ${CX - 0.01} ${CY - R}Z`;
  const [x, y] = at(gone, R);
  return `M${CX} ${CY}L${x.toFixed(2)} ${y.toFixed(2)}A${R} ${R} 0 ${gone < 0.5 ? 1 : 0} 1 ${CX} ${CY - R}Z`;
};

const FULL = slice(0);

/**
 * The time limit as a cut-paper alarm clock. One trip round the face is the whole limit, with a mark for each second,
 * so the red slice left is the time left. It ticks, fidgets as time runs short, and goes off when it's up.
 */
export function AlarmClock({ limit, start, running, ready, spent, question, rang }: {
  /** milliseconds allowed */
  limit: number;
  /** when the question was asked, on the performance.now() clock */
  start: RefObject<number>;
  running: boolean;
  /** wound up and waiting, while cards are still being shown */
  ready: boolean;
  /** the time has been used up, without that being a mistake: it sits at zero and doesn't ring */
  spent: boolean;
  question: number | string;
  rang: boolean;
}) {
  const clock = useRef<HTMLDivElement>(null);
  const red = useRef<SVGPathElement>(null);
  const hand = useRef<SVGGElement>(null);
  /** milliseconds showing */
  const shown = useRef(limit);

  useEffect(() => {
    if (!running && !ready) return;
    let second = Infinity;
    return everyFrame((dt) => {
      const left = ready ? limit : Math.max(0, Math.min(limit, limit - (performance.now() - start.current)));
      // A new question winds it back up, quickly but not at once.
      shown.current = left > shown.current ? Math.min(left, shown.current + (limit * dt) / 220) : left;
      const gone = 1 - shown.current / limit;
      red.current?.setAttribute("d", slice(gone));
      hand.current?.setAttribute("transform", `rotate(${(gone * 360).toFixed(2)} ${CX} ${CY})`);
      const now = Math.ceil(left / 1000);
      if (now < second && now > 0 && left < limit && clock.current?.offsetWidth) {
        const late = left <= Math.max(1000, limit / 3);
        rattle(clock.current, late ? "late" : "tick");
        sfx.ambient("tick", late ? 0.9 : 0.5);
      }
      second = now;
    });
  }, [running, ready, limit, start, question]);

  useEffect(() => {
    if (!rang && !spent) return;
    red.current?.setAttribute("d", "");
    hand.current?.setAttribute("transform", `rotate(0 ${CX} ${CY})`);
    shown.current = 0;
  }, [rang, spent]);

  useEffect(() => {
    if (!rang || !clock.current?.offsetWidth) return;
    sfx.play("alarm");
    return rattle(clock.current, "ring");
  }, [rang]);

  const seconds = limit / 1000;
  const marks = Number.isInteger(seconds) && seconds <= 20 ? seconds : 12;
  return (
    <div ref={clock} className="relative h-36 w-[8.25rem] @min-[68rem]/timing:h-44 @min-[68rem]/timing:w-[10.1rem]" aria-hidden>
      {/* The parts that stay put keep the shadow, so moving the hand never redraws it. */}
      <svg viewBox="5 0 110 120" className="absolute inset-0 h-full w-full overflow-visible" style={{ filter: "drop-shadow(0.15rem 0.3rem 0.25rem rgb(43 30 10 / 0.4))" }}>
        <path d="M33 99L23 114L32 115L44 106ZM87 99L97 114L88 115L76 106Z" fill="#5a4a38" {...EDGE} />
        <path d="M50 22Q50 8 60 8T70 22" fill="none" stroke="#5a4a38" strokeWidth="4.5" strokeLinecap="round" />
        <g data-hammer>
          <path d="M58.600 32L58.400 17L61.600 17L61.400 32Z" fill="#5a4a38" />
          <path d="M54 13.500L66 13L66.400 19L54.200 19.400Z" fill="#8fb1de" {...EDGE} />
        </g>
        <g>
          <path d="M22 45Q15 24 33 20Q47 18 49 31Z" fill="#f2d35d" {...EDGE} />
          <path d="M28 20L31 15L35 18L33 21Z" fill="#eda767" />
        </g>
        <g>
          <path d="M98 45Q105 24 87 20Q73 18 71 31Z" fill="#f2d35d" {...EDGE} />
          <path d="M92 20L89 15L85 18L87 21Z" fill="#eda767" />
        </g>
        <path d="M60 29.500L77 33L91 42.500L101 57L103 73L99 90L89 104L75 112.500L59 115L43 112L29 102L20 88L17.500 71L21 55L31 41L44.500 32.500Z" fill="#8fb1de" {...EDGE} />
        <path d="M60 36L74 38.500L86 46.500L94 58.500L96 72.500L93 86.500L85 98L73 105.500L59 108L45.500 105L34 97L26.500 85L24 71.500L27 58L35 46.500L46.500 38.500Z" fill="#f6f4ee" {...EDGE} />
      </svg>
      <svg viewBox="5 0 110 120" className="absolute inset-0 h-full w-full">
        <path ref={red} d={FULL} fill="#e57f75" />
        {Array.from({ length: marks }, (_, i) => {
          const [a, b] = [at(i / marks, R - 4.5), at(i / marks, R)];
          return <path key={i} d={`M${a.map((n) => n.toFixed(2))}L${b.map((n) => n.toFixed(2))}`} stroke="#2b2622" strokeWidth={i ? 1.6 : 2.6} strokeLinecap="round" />;
        })}
        <g ref={hand}>
          <path d={`M${CX - 2} ${CY + 7}L${CX - 1.3} ${CY - 25}L${CX} ${CY - 29}L${CX + 1.5} ${CY - 25}L${CX + 2.1} ${CY + 7}Z`} fill="#2b2622" />
        </g>
        <circle cx={CX} cy={CY} r="3.6" fill="#f2d35d" stroke="#2b2622" strokeWidth="1" />
      </svg>
    </div>
  );
}
