"use client";

import { Settings2, X } from "lucide-react";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { openLeaflet } from "@/lib/motion";
import { SuitShape } from "./PlayingCard";
import { Card, isPair, upValue } from "@/lib/cards";
import type { Question } from "@/lib/engine";
import { fmtEv } from "@/lib/ev";
import { evCode, evsFor, rowKeyFor } from "@/lib/evDeviations";
import { PLAY_COLOR, PlayColors, evBackground } from "@/lib/palette";
import { PRESETS, fmtEdge, houseEdge, matchPreset, ruleTags, rulesOf } from "@/lib/settings";
import type { RuleFields, Settings } from "@/lib/settings";
import { sfx } from "@/lib/sound";
import { ACTION_LABEL, Action, Code, Rules } from "@/lib/strategy";
import { CountSlider } from "./CountSlider";
import { PlayColorPicker } from "./PlayColors";
import { RuleRows } from "./RuleRows";
import { Chip, Segmented } from "./controls";

const UPS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const upName = (u: number) => (u === 11 ? "A" : String(u));

const TC_MIN = -5;
const TC_MAX = 8;
const COUNTS = Array.from({ length: TC_MAX - TC_MIN + 1 }, (_, i) => TC_MIN + i);

type View = "strategy" | "ev" | "both";

const DEV_RING = "shadow-[inset_0_0_0_3px_var(--play-ring)]";
const CURRENT = "shadow-[inset_0_0_0_3px_#18181b]";
const GRID = "border border-ink";

const CODE_TEXT: Record<Code, string> = { H: "H", S: "S", D: "D", Ds: "DS", P: "P", R: "R", Rs: "RS", Rp: "RP" };

const LEGEND: [string, string, string][] = [
  ["H", "H", "Hit"],
  ["S", "S", "Stand"],
  ["D", "D", "Double, else hit"],
  ["Ds", "DS", "Double, else stand"],
  ["P", "P", "Split"],
  ["R", "R", "Surrender, else hit"],
  ["Rs", "RS", "Surrender, else stand"],
  ["Rp", "RP", "Surrender, else split"],
];

const v = (n: number): Card => ({ rank: n === 1 ? "A" : n === 10 ? "T" : (String(n) as Card["rank"]), suit: "s" });

type RowDef = { key: string; label: string; hand: Card[] };

const HARD: RowDef[] = [
  ...[5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16].map((t) => ({ key: `h${t}`, label: String(t), hand: t <= 12 ? [v(2), v(t - 2)] : [v(10), v(t - 10)] })),
  { key: "h17", label: "17+", hand: [v(10), v(7)] },
];
const SOFT: RowDef[] = [2, 3, 4, 5, 6, 7, 8, 9].map((n) => ({ key: `s${n + 11}`, label: `A,${n}`, hand: [v(1), v(n)] }));
const PAIRS: RowDef[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 1].map((n) => ({
  key: `p${n}`,
  label: n === 1 ? "A,A" : n === 10 ? "T,T" : `${n},${n}`,
  hand: [v(n), v(n)],
}));

/** The play a code starts with (DS → Double, RS → Surrender). */
const lead = (c: Code) => c[0] as Action;

/** How many plays on the charts differ from basic strategy at each count. */
const changesAt = (rules: Rules) => {
  const cells = [...HARD, ...SOFT, ...PAIRS].flatMap((r) => UPS.map((u) => ({ hand: r.hand, u, basic: lead(evCode(r.hand, u, rules, 0)) })));
  return COUNTS.map((tc) => (tc ? cells.filter((c) => lead(evCode(c.hand, c.u, rules, tc)) !== c.basic).length : 0));
};

const RULES = Object.keys(PRESETS[0].rules) as (keyof RuleFields)[];

const sign = (n: number) => (n > 0 ? `+${n}` : String(n));

function Chart({
  title,
  rows,
  rules,
  tc,
  view,
  hl,
}: {
  title: string;
  rows: RowDef[];
  rules: Rules;
  tc: number | null;
  view: View;
  hl?: { row: string; up: number };
}) {
  return (
    <div className="border-2 border-ink bg-[#faf8f3]">
      <table className="w-full table-fixed border-collapse text-center text-[0.8125rem] font-bold tabular-nums">
        <colgroup>
          <col className="w-12 @lg:w-16" />
        </colgroup>
        <thead>
          <tr>
            <th rowSpan={2} className={`${GRID} bg-[#ebe6d8] px-1 text-[0.6875rem] leading-tight`}>
              {title}
            </th>
            <th colSpan={10} className={`${GRID} bg-[#ebe6d8] py-0.5 text-[0.6875rem] font-semibold`}>
              Dealer upcard
            </th>
          </tr>
          <tr>
            {UPS.map((u) => (
              <th key={u} className={`${GRID} py-1 ${hl?.up === u ? "bg-cut-yellow" : ""}`}>
                {upName(u)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <td className={`${GRID} py-1 ${hl?.row === r.key ? "bg-cut-yellow" : ""}`}>{r.label}</td>
              {UPS.map((u) => {
                // Every cell is the highest-EV play (and its fallback) for these rules at this count,
                // the same rule the trainer marks you on. A deviation is where the play changes from neutral.
                const code = evCode(r.hand, u, rules, tc ?? 0);
                const isDev = tc !== null && lead(code) !== lead(evCode(r.hand, u, rules, 0));
                const all = evsFor(r.hand, u, rules, tc ?? 0);
                const ev = all[lead(code)] ?? 0;
                const label = CODE_TEXT[code];
                const on = hl?.row === r.key && hl.up === u;
                const tip = (Object.keys(all) as Action[])
                  .filter((a) => a !== "P" || isPair(r.hand))
                  .map((a) => `${ACTION_LABEL[a]} ${fmtEv(all[a]!)}`)
                  .join("\n");
                return (
                  <td
                    key={u}
                    title={`${r.label} vs ${upName(u)}${isDev ? " (deviation)" : ""}\n${tip}`}
                    style={view === "ev" ? evBackground(ev) : undefined}
                    className={`${GRID} py-1 ${view === "ev" ? "text-ink" : PLAY_COLOR[code]} ${on ? CURRENT : isDev ? DEV_RING : ""}`}
                  >
                    {view !== "ev" && <div className={view === "both" ? "leading-tight" : ""}>{label}</div>}
                    {view !== "strategy" && (
                      <div className={view === "both" ? "text-[0.625rem] font-semibold leading-tight" : "text-[0.625rem] @lg:text-xs"}>{fmtEv(ev)}</div>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function initialTc(q: Question | null): number | null {
  if (!q) return null;
  if ((q.kind === "play" || q.kind === "insurance") && q.showTc && q.tc !== undefined) return q.tc || null;
  if (q.kind === "bet" && !q.hidden) return q.tc || null;
  return null;
}

export function ChartsPanel({
  s: table,
  q,
  onColors,
  onClose,
}: {
  s: Settings;
  onColors: (v: PlayColors) => void;
  q: Question | null;
  onClose: () => void;
}) {
  const [view, setView] = useState<View>("strategy");
  const [count, setCount] = useState(() => Math.min(TC_MAX, Math.max(TC_MIN, initialTc(q) ?? 0)));
  const tc = count || null;

  // The charts have their own copy of the rules, starting from the table's. Changing them here leaves the session alone.
  const [s, setRules] = useState(table);
  const rules: Rules = useMemo(() => rulesOf(s), [s]);
  const changes = useMemo(() => changesAt(rules), [rules]);
  const preset = matchPreset(s);
  const differs = RULES.some((k) => s[k] !== table[k]);
  const [editRules, setEditRules] = useState(false);
  const pages = useRef<HTMLDivElement>(null);

  const hl = q && (q.kind === "play" || q.kind === "insurance") ? { row: rowKeyFor(q.hand), up: upValue(q.dealer) } : undefined;
  const chartProps = { rules, tc, view, hl };

  const leaflet = useRef<HTMLDivElement>(null);
  const cover = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => (leaflet.current && cover.current ? openLeaflet(leaflet.current, cover.current) : undefined), []);

  return (
    <div data-dialog className="fixed inset-0 z-50 flex items-center justify-center p-[min(1.5rem,2vw)]" onMouseDown={onClose}>
      <div className="absolute inset-0 animate-in bg-[#2b1e0a]/45" />
      <div
        ref={leaflet}
        className="flat-paper @container relative isolate flex max-h-full w-full max-w-3xl flex-col text-ink"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="backing [--edge:var(--cut-4)]" />
        {/* The printed outside of the leaflet, only seen while it folds: front cover, the flap inside it, back cover. */}
        <div ref={cover} hidden aria-hidden>
          <div className="leaflet-cover absolute inset-0 flex items-center justify-center">
            <div className="flex flex-col items-center gap-3 border-[0.2rem] border-cut-red bg-[#fbf9f3] px-8 py-5 text-ink outline-[0.35rem] outline-[#fbf9f3]">
              <div className="font-cut text-[min(3.25rem,8vw)] font-black leading-none">Strategy charts</div>
              <div className="flex gap-3">
                {(["s", "h", "c", "d"] as const).map((x) => (
                  <span key={x} className={`w-6 ${x === "s" || x === "c" ? "" : "text-cut-red"}`}>
                    <SuitShape suit={x} />
                  </span>
                ))}
              </div>
            </div>
          </div>
          <div className="stock-rough absolute inset-0 flex flex-col items-center justify-center gap-2 bg-cut-blue">
            <div className="flex flex-wrap justify-center gap-x-6 font-cut text-[min(3rem,7vw)] font-black leading-none text-[#fbf9f3]">
              {["Hit?", "Stand?", "Double?", "Split?"].map((x, i) => (
                <span key={x} className={["-rotate-3", "rotate-2", "-rotate-2", "rotate-3"][i]}>{x}</span>
              ))}
            </div>
          </div>
          <div className="leaflet-cover absolute inset-0" />
        </div>
        <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b-2 border-dashed border-ink/40 px-4 py-3 @lg:px-6">
          <h2 className="font-cut text-3xl leading-none">Strategy charts</h2>
          <div className="flex items-center gap-3">
            <Segmented
              value={view}
              onChange={setView}
              options={[
                { value: "strategy", label: "Strategy" },
                { value: "ev", label: "EV" },
                { value: "both", label: "Both" },
              ]}
            />
            <button onClick={onClose} title="Close (Esc)" className="paper paper-button construction edge-3 flex h-8 w-8 items-center justify-center [--sheet:var(--color-cut-red)]">
              <X size="1rem" />
            </button>
          </div>
        </header>

        <div ref={pages} className="min-h-0 overflow-y-auto">
        {/* Pinned above the charts when there is height to spare. */}
        <div className="z-20 mx-1 space-y-2 border-b border-dashed border-ink/40 bg-sheet stock px-3 py-3 @lg:px-5 [@media(min-width:40rem)_and_(min-height:40rem)]:sticky [@media(min-width:40rem)_and_(min-height:40rem)]:top-0">
          <CountSlider counts={COUNTS} value={count} changes={changes} onChange={setCount} />
          <div className="flex items-center justify-between gap-3 pt-1">
            <p className="min-w-0 text-sm">
              <span className="font-semibold">{preset?.name ?? "Custom rules"}</span>
              <span className="text-ink/75"> {ruleTags(s).join(", ")}</span>
            </p>
            <button
              type="button"
              onClick={() => {
                sfx.play("click");
                setEditRules((x) => !x);
                // The rules are at the top of the page.
                if (!editRules) pages.current?.scrollTo({ top: 0 });
              }}
              aria-expanded={editRules}
              className={`paper paper-button flex shrink-0 items-center gap-1.5 px-3 py-1.5 text-sm ${editRules ? "construction [--sheet:var(--color-cut-yellow)]" : ""}`}
            >
              <Settings2 size="0.875rem" /> House rules
            </button>
          </div>
        </div>

        {editRules && (
          <div className="mx-1 space-y-5 border-b border-dashed border-ink/40 px-3 py-4 @lg:px-5">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <p className="text-sm">Only for these charts. Your table keeps its own rules.</p>
              <button type="button" onClick={() => setRules(table)} disabled={!differs} className="paper paper-button edge-3 px-3 py-1 text-sm disabled:opacity-45">
                Use my table&apos;s rules
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((p) => (
                <Chip key={p.id} active={preset?.id === p.id} title={`${p.region}: ${p.blurb}`} onClick={() => setRules({ ...s, ...p.rules, presetId: p.id })}>
                  {p.name}
                </Chip>
              ))}
            </div>
            <RuleRows r={s} onChange={(patch) => setRules({ ...s, ...patch })} />
            <p className="text-xs leading-relaxed text-ink/75">
              House edge ≈ {fmtEdge(houseEdge(s))}. The blackjack payout and the splitting rules change the edge but not the plays below; penetration changes neither.
            </p>
          </div>
        )}

        <div className="px-3 py-4 @lg:px-5">
          <div className="space-y-6">
            <Chart title="Hard total" rows={HARD} {...chartProps} />
            <Chart title="Soft total" rows={SOFT} {...chartProps} />
            <Chart title="Pairs" rows={PAIRS} {...chartProps} />
            <div className="border-2 border-ink bg-[#faf8f3]">
              <div className="border-b border-ink bg-[#ebe6d8] px-3 py-1 text-center text-[0.6875rem] font-semibold">Key</div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-2.5 p-3 @lg:grid-cols-3 @lg:gap-x-6 @lg:p-4">
                {view !== "ev" &&
                  LEGEND.filter(([c]) => s.surrender || !c.startsWith("R")).map(([c, t, l]) => (
                    <div key={c} className="flex items-center gap-2.5 text-sm">
                      <span className={`inline-flex h-7 w-10 shrink-0 items-center justify-center border border-ink font-bold ${PLAY_COLOR[c]}`}>{t}</span>
                      <span className="font-medium">{l}</span>
                    </div>
                  ))}
                {view === "ev" && (
                  <>
                    <div className="flex items-center gap-2.5 text-sm">
                      <span className="inline-flex h-7 w-10 shrink-0 items-center justify-center border border-ink text-xs font-bold" style={evBackground(0.4)}>
                        +.40
                      </span>
                      <span className="font-medium">Expected win per unit bet</span>
                    </div>
                    <div className="flex items-center gap-2.5 text-sm">
                      <span className="inline-flex h-7 w-10 shrink-0 items-center justify-center border border-ink text-xs font-bold" style={evBackground(-0.4)}>
                        −.40
                      </span>
                      <span className="font-medium">Expected loss per unit bet</span>
                    </div>
                  </>
                )}
                <div className="flex items-center gap-2.5 text-sm">
                  <span className={`inline-block h-7 w-10 shrink-0 ${DEV_RING}`} />
                  <span className="font-medium">{tc === null ? "Deviation (pick a count)" : `Deviation at TC ${sign(tc)}`}</span>
                </div>
                {hl && (
                  <div className="flex items-center gap-2.5 text-sm">
                    <span className={`inline-block h-7 w-10 shrink-0 ${CURRENT}`} />
                    <span className="font-medium">Your current hand</span>
                  </div>
                )}
              </div>
              {view !== "ev" && (
                <div className="border-t border-ink px-3 py-2 @lg:px-4">
                  <PlayColorPicker value={table.playColors} onChange={onColors} />
                </div>
              )}
            </div>
          </div>
        </div>
        </div>
      </div>
    </div>
  );
}
