"use client";

import { ReactNode, useLayoutEffect, useRef } from "react";
import type { Card, Rank } from "@/lib/cards";
import { SYSTEMS, initialCount, roundTc } from "@/lib/counting";
import { fmtDecks, fmtSigned } from "@/lib/engine";
import { pressOn } from "@/lib/motion";
import { EXERCISES, ExerciseId, Settings, withFewest, withMost } from "@/lib/settings";
import { sfx } from "@/lib/sound";
import { Segmented, Stepper } from "./controls";
import { PlayingCard } from "./PlayingCard";
import { cardEdges } from "./paper";
import { Sketch } from "./Sketches";
import { LimitRow, OptionGrid, OptionRow, SessionRow, SystemRow } from "./homeRows";

type Set = <K extends keyof Settings>(k: K, v: Settings[K]) => void;

const cards = (ranks: string): Card[] => [...ranks].map((r, i) => ({ rank: r as Rank, suit: (["s", "h", "c", "d"] as const)[i % 4] }));
const seconds = (ms: number) => `${Number((ms / 1000).toFixed(2))}s`;

/** The Drills section of the notebook: pick a drill, a crib sheet for it, and the options it uses. */
export function DrillPage({ s, set, setSettings }: { s: Settings; set: Set; setSettings: (s: Settings) => void }) {
  return (
    <>
      <div role="group" aria-label="Drill" className="grid grid-cols-2 gap-2 @sm:grid-cols-4">
        {EXERCISES.map((e) => (
          <DrillCard key={e.id} id={e.id} name={e.label} on={s.exercise === e.id} onPick={() => set("exercise", e.id)} />
        ))}
      </div>

      <div className="relative mt-5">
        {/* Peeping over the top. */}
        <Sketch of="cat" className="absolute -top-[2.65rem] right-[4.5rem] -z-1 h-[5rem] rotate-12" />
        {[
          ["-left-3 -top-2 -rotate-[38deg]", 0],
          ["-right-3 -top-2 rotate-[38deg]", 1],
        ].map(([place]) => (
          <span key={place} className={`absolute z-10 h-4 w-12 bg-[rgb(214_190_140/0.75)] ${place}`} aria-hidden />
        ))}
        <div className="paper edge-3 flex min-h-[8.75rem] flex-col gap-2 px-3 py-3 [&>:last-child]:my-auto @sm:px-4 [--sheet:#fbf6e2]">
          <Crib s={s} />
        </div>
      </div>

      <OptionGrid>
        <SessionRow s={s} setSettings={setSettings} />
        <LimitRow s={s} set={set} label="Time limit" />
        {s.exercise === "flash" && (
          <OptionRow label="Counting">
            <SystemRow s={s} set={set} />
          </OptionRow>
        )}
        {s.exercise !== "add" && (
          <OptionRow label="Decks">
            <Segmented value={s.drillDecks} onChange={(v) => set("drillDecks", v)} options={[1, 2, 4, 6, 8].map((n) => ({ value: n, label: String(n) }))} />
          </OptionRow>
        )}
        {s.exercise === "flash" && (
          <>
            <OptionRow label="Cards">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <Stepper value={s.flashCards} min={3} max={52} onChange={(v) => set("flashCards", v)} />
                <span className="text-[0.8125rem] text-ink/80">every</span>
                <Stepper value={s.flashSpeed} min={150} max={2500} step={50} onChange={(v) => set("flashSpeed", v)} format={seconds} />
              </div>
            </OptionRow>
            <OptionRow label="At once">
              <Segmented value={s.flashGroup} onChange={(v) => set("flashGroup", v)} options={[1, 2, 3, 4].map((n) => ({ value: n, label: String(n) }))} />
            </OptionRow>
          </>
        )}
        {(s.exercise === "truecount" || s.exercise === "decks") && (
          <>
            <OptionRow label="Nearest">
              <Segmented
                value={s.deckStep}
                onChange={(v) => set("deckStep", v)}
                options={[
                  { value: 1, label: "Deck" },
                  { value: 0.5, label: "Half" },
                  { value: 0.25, label: "Quarter" },
                ]}
              />
            </OptionRow>
          </>
        )}
        {s.exercise === "truecount" && (
          <OptionRow label="Rounding">
            <Segmented
              value={s.rounding}
              onChange={(v) => set("rounding", v)}
              options={[
                { value: "round", label: "Round", title: "To the nearest whole number" },
                { value: "floor", label: "Floor", title: "Always down" },
                { value: "truncate", label: "Truncate", title: "Drop the decimals" },
              ]}
            />
          </OptionRow>
        )}
        {s.exercise === "add" && (
          <>
            <OptionRow label="Cards show" open={!s.decisionLimit} title={s.decisionLimit ? "The time limit sets this" : undefined}>
              <Stepper value={s.addTime} min={300} max={6000} step={100} onChange={(v) => set("addTime", v)} format={seconds} />
            </OptionRow>
            <OptionRow label="Fewest cards">
              <Segmented value={s.addFewest} onChange={(v) => setSettings(withFewest(s, v))} options={[2, 3, 4, 5, 6].map((n) => ({ value: n, label: String(n) }))} />
            </OptionRow>
            <OptionRow label="Most cards">
              <Segmented value={Math.min(6, s.addCards)} onChange={(v) => setSettings(withMost(s, v))} options={[2, 3, 4, 5, 6].map((n) => ({ value: n, label: String(n) }))} />
            </OptionRow>
          </>
        )}
      </OptionGrid>

      {/* Whatever is left at the foot of the page, if that's enough for a doodle. It never makes the page longer. */}
      <div className="relative -mt-6 min-h-0 flex-1 [container-type:size]">
        <Sketch of="coffee" className="absolute bottom-1 right-[48%] hidden h-[4.75rem] -rotate-12 [@container(min-height:5.75rem)]:block" />
      </div>
    </>
  );
}

/** A drill to pick: a picture of what it's about, with coloured paper stuck behind the one that's chosen. */
function DrillCard({ id, name, on, onPick }: { id: ExerciseId; name: string; on: boolean; onPick: () => void }) {
  const piece = useRef<HTMLSpanElement>(null);
  const was = useRef(on);
  useLayoutEffect(() => {
    const picked = on && !was.current;
    was.current = on;
    return picked && piece.current ? pressOn(piece.current) : undefined;
  }, [on]);
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => {
        if (on) return;
        sfx.play("snip");
        onPick();
      }}
      className={`guide relative isolate flex flex-col items-center gap-1.5 px-1 pb-2 pt-2.5 hover:border-ink ${on ? "" : "text-ink/85 hover:text-ink"}`}
    >
      {on && <span ref={piece} data-piece className="paper construction absolute -inset-px -z-1 [--sheet:var(--color-cut-yellow)]" />}
      <span className="flex h-16 items-center justify-center" aria-hidden>
        <DrillPicture id={id} />
      </span>
      <span className="whitespace-nowrap font-cut text-lg leading-none">{name}</span>
    </button>
  );
}

function DrillPicture({ id }: { id: ExerciseId }) {
  if (id === "flash")
    return (
      <span className="flex">
        {cards("6K2").map((c, i) => (
          <span key={i} className="-mx-1.5 w-9" style={{ rotate: `${(i - 1) * 13}deg`, translate: `0 ${i === 1 ? -0.2 : 0.1}rem` }}>
            <PlayingCard size="deck" card={c} />
          </span>
        ))}
      </span>
    );
  if (id === "truecount")
    return (
      <span className="flex items-center gap-1.5 whitespace-nowrap font-pencil text-2xl leading-none">
        <span className="flex flex-col items-center">
          <span className="border-b-2 border-ink/80 px-1.5 pb-1">+6</span>
          <span className="pt-1">2</span>
        </span>
        = +3
      </span>
    );
  if (id === "decks") return <MiniTray played={0.45} className="h-15" />;
  return (
    <span className="flex items-center">
      <span className="z-10 -mr-1 flex h-9 w-9 -rotate-6 items-center justify-center rounded-full border-2 border-ink/80 bg-sheet font-pencil text-2xl leading-none">+4</span>
      {cards("A7").map((c, i) => (
        <span key={i} className="-mx-1 w-9" style={{ rotate: `${i ? 8 : -5}deg` }}>
          <PlayingCard size="deck" card={c} />
        </span>
      ))}
    </span>
  );
}

const MiniTray = ({ played, className }: { played: number; className: string }) => (
  <span className={`cutout relative block aspect-[1/2] rounded-[0.15rem] border-x-[0.18rem] border-b-[0.24rem] border-kraft ${className}`}>
    <span className="absolute inset-x-0.5 bottom-0" style={{ height: `${played * 100}%`, background: cardEdges("top") }} />
  </span>
);

/** What you need to know for the drill, worked out from the options below it. */
function Crib({ s }: { s: Settings }) {
  const title = (x: string) => <div className="font-cut text-xl leading-none">{x}</div>;

  if (s.exercise === "flash") {
    const sys = SYSTEMS[s.system];
    const start = initialCount(s.system, s.drillDecks);
    return (
      <>
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          {title(`What each card counts in ${sys.name}`)}
          {/* Unbalanced systems don't start from zero, and nothing else says so. */}
          {start !== 0 && s.countContinuous && <span className="whitespace-nowrap font-pencil text-xl font-bold leading-none">start at {fmtSigned(start)}</span>}
        </div>
        <div className="grid grid-cols-10 gap-1">
          {sys.tags.map((_, i) => {
            // Twos first, aces last, the way the count is learned.
            const v = (i + 1) % 10;
            const t = sys.tags[v];
            return (
              <div key={v} className="flex flex-col items-center gap-1">
                <span className="flex h-9 w-full max-w-8 items-center justify-center rounded-[0.2rem] border border-ink/25 bg-white font-cut text-lg leading-none">{v === 0 ? "A" : v + 1}</span>
                <span className={`whitespace-nowrap font-pencil text-base font-bold leading-none @sm:text-xl @sm:leading-none ${t > 0 ? "text-pos" : t < 0 ? "text-neg" : "text-ink/75"}`}>{s.system === "red7" && v === 6 ? <span className="flex flex-col items-center" title="Red 7s are +1, black 7s are 0"><span className="text-neg">+1</span><span className="text-ink">0</span></span> : half(t)}</span>
              </div>
            );
          })}
        </div>
      </>
    );
  }

  if (s.exercise === "truecount") {
    // A shoe a bit over half full, and a count where each way of rounding can give a different answer.
    const left = Math.max(s.deckStep, Math.round((s.drillDecks * 0.6) / s.deckStep) * s.deckStep);
    const part = (n: number) => (n / left) % 1;
    const counts = [9, 8, 10, 7, 11];
    const rc = counts.find((n) => part(n) > 0.5) ?? counts.find((n) => part(n) > 0) ?? 9;
    return (
      <>
        {title("Running count ÷ decks left = true count")}
        <div className="grid w-fit grid-cols-[auto_auto_auto] items-baseline gap-x-2 gap-y-1 whitespace-nowrap font-pencil text-lg leading-none @sm:gap-x-3 @sm:text-2xl @sm:leading-none">
          {[rc, -rc].map((n) => {
            const exact = n / left;
            return (
              <div key={n} className="contents">
                <span>
                  {fmtSigned(n)} ÷ {fmtDecks(left)}
                </span>
                <span>= {Number(exact.toFixed(2))}</span>
                <span className="font-bold">→ {fmtSigned(roundTc(exact, s.rounding))}</span>
              </div>
            );
          })}
        </div>
      </>
    );
  }

  if (s.exercise === "decks") {
    const n = s.drillDecks;
    const marks = n === 1 ? [0.75, 0.5, 0.25] : Array.from({ length: n - 1 }, (_, i) => n - 1 - i);
    return (
      <>
        {title(n === 1 ? "Decks left from a single deck" : `Decks left in a ${n}-deck shoe`)}
        <div className="flex justify-start gap-3 @md:gap-5">
          {marks.map((left) => (
            <div key={left} className="flex flex-col items-center gap-1">
              <MiniTray played={1 - left / n} className="h-16" />
              <span className="font-pencil text-lg font-bold leading-none">{fmtDecks(left)}</span>
            </div>
          ))}
        </div>
      </>
    );
  }

  // Soft 18 in as many cards as you'll be dealt at most.
  const hand = cards(["A7", "A25", "A223", "AA222", "AAAA22"][Math.min(6, Math.max(2, s.addCards)) - 2]);
  const step = (name: string, body: ReactNode) => (
    <div className="flex flex-col items-center gap-1.5">
      <div className="flex h-12 items-center justify-center whitespace-nowrap font-pencil text-2xl leading-none">{body}</div>
      <span className="whitespace-nowrap text-xs text-ink/80">{name}</span>
    </div>
  );
  return (
    <>
      {title("Hold the count while you add")}
      <div className="flex flex-wrap items-center justify-between gap-1 @sm:flex-nowrap">
        {step("Remember", "+4")}
        <Arrow />
        {step(
          "Add up",
          <span className="flex">
            {hand.map((c, i) => (
              <span key={i} className={`w-7 @md:w-8 ${i ? "-ml-[1.4rem] @md:-ml-4" : ""}`}>
                <PlayingCard size="deck" card={c} />
              </span>
            ))}
          </span>,
        )}
        <Arrow />
        {step("Total", "soft 18")}
        <Arrow />
        {step("Recall", "+4")}
      </div>
    </>
  );
}

const half = (t: number) => (Number.isInteger(t) ? fmtSigned(t) : `${t > 0 ? "+" : "-"}${Math.abs(t) > 1 ? Math.floor(Math.abs(t)) : ""}½`);

const Arrow = () => (
  <svg viewBox="0 0 24 12" className="pencil mb-5 hidden w-5 shrink-0 @min-[26rem]:block" style={{ strokeWidth: 1.5 }} aria-hidden>
    <path d="M1 6.500C8 5 14 6.800 22 6M17 1.500C18.500 3.500 20 5 22 6C20 7 18 9 17.200 11" />
  </svg>
);
