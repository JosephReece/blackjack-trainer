"use client";

import { X } from "lucide-react";
import { useMemo, useState } from "react";
import { Card, handTotal, isPair, upValue, value } from "@/lib/cards";
import { SYSTEMS, ROUNDING_LABEL } from "@/lib/counting";
import { FAB4, I18, INSURANCE_INDEX, correctPlay } from "@/lib/deviations";
import type { Question } from "@/lib/engine";
import { EvContext, evTable, fmtEv, handEvs } from "@/lib/ev";
import { PLAY_COLOR, evBackground } from "@/lib/palette";
import { ruleTags, rulesOf } from "@/lib/settings";
import type { Settings } from "@/lib/settings";
import { ACTION_LABEL, Action, Code, Rules, allowedFor, basicCode, resolve } from "@/lib/strategy";
import { Segmented } from "./controls";

const UPS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const upName = (u: number) => (u === 11 ? "A" : String(u));

/** Count chips: true counts with the neutral (0) position shown as basic strategy. */
const TC_MIN = -5;
const TC_MAX = 8;
const STOPS: (number | null)[] = Array.from({ length: TC_MAX - TC_MIN + 1 }, (_, i) => (TC_MIN + i === 0 ? null : TC_MIN + i));

type View = "strategy" | "ev" | "both";

const CODE_STYLE = PLAY_COLOR;
const DEV_RING = "shadow-[inset_0_0_0_3px_#c026d3]";
const CURRENT = "shadow-[inset_0_0_0_3px_#18181b]";
const GRID = "border border-zinc-700";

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
  { key: "h8", label: "5–8", hand: [v(2), v(6)] },
  ...[9, 10, 11, 12, 13, 14, 15, 16].map((t) => ({ key: `h${t}`, label: String(t), hand: t <= 12 ? [v(2), v(t - 2)] : [v(10), v(t - 10)] })),
  { key: "h17", label: "17+", hand: [v(10), v(7)] },
];
const SOFT: RowDef[] = [2, 3, 4, 5, 6, 7, 8, 9].map((n) => ({ key: `s${n + 11}`, label: `A,${n}`, hand: [v(1), v(n)] }));
const PAIRS: RowDef[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 1].map((n) => ({
  key: `p${n}`,
  label: n === 1 ? "A,A" : n === 10 ? "T,T" : `${n},${n}`,
  hand: [v(n), v(n)],
}));

/** Which chart row the current question's hand sits in. */
function rowKeyFor(hand: Card[]): string {
  if (isPair(hand)) return `p${value(hand[0])}`;
  const { total, soft } = handTotal(hand);
  if (soft) return `s${Math.min(Math.max(total, 13), 20)}`;
  if (total <= 8) return "h8";
  if (total >= 17) return "h17";
  return `h${total}`;
}

function shown(code: Code, r: Rules): Code {
  if (r.surrender) return code;
  return code === "R" ? "H" : code === "Rs" ? "S" : code === "Rp" ? "P" : code;
}


const sign = (n: number) => (n > 0 ? `+${n}` : String(n));

function Chart({
  title,
  rows,
  rules,
  tc,
  s,
  evs,
  view,
  hl,
}: {
  title: string;
  rows: RowDef[];
  rules: Rules;
  tc: number | null;
  s: Settings;
  evs: Record<number, EvContext>;
  view: View;
  hl?: { row: string; up: number };
}) {
  const dev = { i18: s.i18, fab4: s.fab4 && s.surrender };
  return (
    <div className="overflow-hidden rounded-lg border-2 border-zinc-800 bg-white text-zinc-950 shadow-lg shadow-black/30">
      <table className="w-full table-fixed border-collapse text-center text-[13px] font-bold tabular-nums">
        <colgroup>
          <col className="w-16" />
        </colgroup>
        <thead>
          <tr>
            <th rowSpan={2} className={`${GRID} bg-zinc-100 px-1 text-[11px] leading-tight`}>
              {title}
            </th>
            <th colSpan={10} className={`${GRID} bg-zinc-100 py-0.5 text-[11px] font-semibold`}>
              Dealer upcard
            </th>
          </tr>
          <tr>
            {UPS.map((u) => (
              <th key={u} className={`${GRID} py-1 ${hl?.up === u ? "bg-yellow-200" : "bg-white"}`}>
                {upName(u)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <td className={`${GRID} py-1 ${hl?.row === r.key ? "bg-yellow-200" : "bg-white"}`}>{r.label}</td>
              {UPS.map((u) => {
                const allowed = allowedFor(r.hand, rules);
                let code = shown(basicCode(r.hand, u, rules), rules);
                // e.g. European "double on 9–11 only": show what you actually do instead of D.
                if ((code === "D" || code === "Ds") && !allowed.canDouble) code = resolve(code, allowed) as Code;
                const basicAction = resolve(code, allowed);
                const action: Action = tc === null ? basicAction : correctPlay(r.hand, u, rules, tc, dev).action;
                const isDev = action !== basicAction;
                const all = handEvs(evs[u], r.hand, rules);
                const ev = all[action] ?? 0;
                const label = isDev ? action : CODE_TEXT[code];
                const styleKey = isDev ? action : code;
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
                    className={`${GRID} py-1 ${view === "ev" ? "bg-white text-zinc-950" : CODE_STYLE[styleKey]} ${on ? CURRENT : isDev ? DEV_RING : ""}`}
                  >
                    {view !== "ev" && <div className={view === "both" ? "leading-tight" : ""}>{label}</div>}
                    {view !== "strategy" && (
                      <div className={view === "both" ? "text-[10px] font-semibold leading-tight" : "text-xs"}>{fmtEv(ev)}</div>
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

export function ChartsPanel({ s, q, onClose }: { s: Settings; q: Question | null; onClose: () => void }) {
  const [tab, setTab] = useState<"basic" | "tc">(
    q && (q.category === "deviations" || q.category === "insurance" || q.category === "bet" || q.category === "truecount") ? "tc" : "basic",
  );
  const [view, setView] = useState<View>("strategy");
  const [stop, setStop] = useState(() => {
    const t = initialTc(q);
    return STOPS.indexOf(t === null ? null : Math.min(TC_MAX, Math.max(TC_MIN, t)));
  });
  const tc = STOPS[stop];

  const rules: Rules = useMemo(() => rulesOf(s), [s]);
  const evs = useMemo(() => evTable(rules, tc), [rules, tc]);

  const hl = q && (q.kind === "play" || q.kind === "insurance") ? { row: rowKeyFor(q.hand), up: upValue(q.dealer) } : undefined;
  const hlId = q && q.kind === "play" && q.category === "deviations" ? `${handTotal(q.hand).total}v${upValue(q.dealer)}` : undefined;

  const devRows = [
    ...(s.insurance ? [{ id: "ins", hand: "Insurance", up: "A", idx: INSURANCE_INDEX, above: "Take", below: "Decline", set: "Insurance" }] : []),
    ...I18.filter((d) => !d.when || d.when(rules)).map((d) => ({
      id: `${d.total}v${d.up}`,
      hand: d.pair ? "T,T" : String(d.total),
      up: upName(d.up),
      idx: d.index(rules),
      above: ACTION_LABEL[d.above],
      below: ACTION_LABEL[d.below!],
      set: "I18",
    })),
    ...(s.surrender
      ? FAB4.map((d) => ({
          id: `f${d.total}v${d.up}`,
          hand: String(d.total),
          up: upName(d.up),
          idx: d.index(rules),
          above: "Surrender",
          below: "No surrender",
          set: "Fab 4",
        }))
      : []),
  ];

  const ramp = ["≤1", "2", "3", "4", "5", "6+"];
  const balanced = SYSTEMS[s.system].balanced;
  const rampIdx = tc === null ? -1 : Math.min(Math.max(tc, 1), 6) - 1;
  const sittingOut = tc !== null && s.wongOut && tc < s.wongOutBelow;
  const chartProps = { rules, tc, s, evs, view, hl };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-6" onMouseDown={onClose}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-[2px]" />
      <div
        className="relative flex max-h-full w-full max-w-3xl flex-col rounded-2xl border border-white/10 bg-zinc-950 text-white shadow-2xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between gap-4 border-b border-white/10 px-5 py-3">
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { value: "basic", label: "Basic strategy" },
              { value: "tc", label: "True count" },
            ]}
          />
          <div className="flex items-center gap-3">
            {tab === "basic" && (
              <Segmented
                value={view}
                onChange={setView}
                options={[
                  { value: "strategy", label: "Strategy" },
                  { value: "ev", label: "EV" },
                  { value: "both", label: "Both" },
                ]}
              />
            )}
            <button onClick={onClose} title="Close (Esc)" className="flex h-7 w-7 items-center justify-center rounded-md text-white/50 hover:bg-white/10 hover:text-white">
              <X size={16} />
            </button>
          </div>
        </header>

        <div className="space-y-3 border-b border-white/10 px-5 py-3">
          <div className="flex items-center gap-3">
            <span className="w-24 shrink-0 text-xs text-white/45">True count</span>
            <div className="flex flex-1 flex-wrap gap-1" role="radiogroup" aria-label="True count">
              {STOPS.map((t, i) => {
                const active = i === stop;
                const tone =
                  t === null
                    ? active
                      ? "bg-white text-zinc-900"
                      : "bg-white/10 text-white hover:bg-white/20"
                    : t < 0
                      ? active
                        ? "bg-rose-500 text-white"
                        : "bg-rose-500/15 text-rose-200 hover:bg-rose-500/35"
                      : active
                        ? "bg-emerald-500 text-white"
                        : "bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/35";
                return (
                  <button
                    key={i}
                    role="radio"
                    aria-checked={active}
                    onClick={() => setStop(i)}
                    className={`h-7 rounded-full text-xs font-medium tabular-nums transition-colors ${t === null ? "px-3.5" : "min-w-9 px-2"} ${tone}`}
                  >
                    {t === null ? "Basic" : sign(t)}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="w-24 shrink-0 text-xs text-white/45">House rules</span>
            <div className="flex flex-wrap gap-1">
              {ruleTags(s).map((t) => (
                <span key={t} className="rounded-full bg-white/8 px-2.5 py-0.5 text-[11px] text-white/60">
                  {t}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-y-auto px-5 py-4">
          {tab === "basic" ? (
            <div className="space-y-6">
              <Chart title="Hard total" rows={HARD} {...chartProps} />
              <Chart title="Soft total" rows={SOFT} {...chartProps} />
              <Chart title="Pairs" rows={PAIRS} {...chartProps} />
              <div className="overflow-hidden rounded-lg border-2 border-zinc-800 bg-white text-zinc-950 shadow-lg shadow-black/30">
                <div className="border-b border-zinc-700 bg-zinc-100 px-3 py-1 text-center text-[11px] font-semibold">Key</div>
                <div className="grid grid-cols-2 gap-x-6 gap-y-2.5 p-4 sm:grid-cols-3">
                  {view !== "ev" &&
                    LEGEND.filter(([c]) => s.surrender || !c.startsWith("R")).map(([c, t, l]) => (
                      <div key={c} className="flex items-center gap-2.5 text-sm">
                        <span className={`inline-flex h-7 w-10 shrink-0 items-center justify-center border border-zinc-700 font-bold ${CODE_STYLE[c]}`}>{t}</span>
                        <span className="font-medium">{l}</span>
                      </div>
                    ))}
                  {view === "ev" && (
                    <>
                      <div className="flex items-center gap-2.5 text-sm">
                        <span className="inline-flex h-7 w-10 shrink-0 items-center justify-center border border-zinc-700 text-xs font-bold" style={evBackground(0.4)}>
                          +.40
                        </span>
                        <span className="font-medium">Expected win per unit bet</span>
                      </div>
                      <div className="flex items-center gap-2.5 text-sm">
                        <span className="inline-flex h-7 w-10 shrink-0 items-center justify-center border border-zinc-700 text-xs font-bold" style={evBackground(-0.4)}>
                          −.40
                        </span>
                        <span className="font-medium">Expected loss per unit bet</span>
                      </div>
                    </>
                  )}
                  <div className="flex items-center gap-2.5 text-sm">
                    <span className={`inline-block h-7 w-10 shrink-0 bg-white ${DEV_RING}`} />
                    <span className="font-medium">{tc === null ? "Deviation (pick a count)" : `Deviation at TC ${sign(tc)}`}</span>
                  </div>
                  {hl && (
                    <div className="flex items-center gap-2.5 text-sm">
                      <span className={`inline-block h-7 w-10 shrink-0 bg-white ${CURRENT}`} />
                      <span className="font-medium">Your current hand</span>
                    </div>
                  )}
                </div>
              </div>
              <p className="text-xs leading-relaxed text-white/50">
                Multi-deck chart{s.enhc ? " for a no-hole-card game" : "; the dealer has checked for blackjack"}. EV is per unit bet for the charted play,
                from an infinite-deck model
                {tc === null ? " with a neutral shoe" : ` with a shoe at Hi-Lo TC ${sign(tc)}`}. Hover a cell for every option&apos;s EV.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              <div>
                <div className="mb-1.5 text-[11px] uppercase tracking-[0.14em] text-white/40">Index plays (Hi-Lo)</div>
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="text-white/40">
                    <tr>
                      <th className="py-1 font-normal">Hand</th>
                      <th className="font-normal">vs</th>
                      <th className="font-normal">Index</th>
                      <th className="font-normal">At or above</th>
                      <th className="font-normal">Below</th>
                      <th className="font-normal">Set</th>
                    </tr>
                  </thead>
                  <tbody>
                    {devRows.map((d) => {
                      const on = (hlId && (d.id === hlId || d.id === `f${hlId}`)) || (d.id === "ins" && q?.kind === "insurance");
                      const active = tc !== null && tc >= d.idx;
                      return (
                        <tr key={d.id} className={`border-t border-white/5 ${on ? "bg-white/10" : ""}`}>
                          <td className="py-1.5 text-white/85">{d.hand}</td>
                          <td className="text-white/70">{d.up}</td>
                          <td className="font-medium text-emerald-300">{sign(d.idx)}</td>
                          <td className={tc === null || active ? "text-white/90" : "text-white/35"}>{d.above}</td>
                          <td className={tc !== null && !active ? "text-white/90" : "text-white/45"}>{d.below}</td>
                          <td className="text-white/35">{d.set}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <p className="mt-2 text-[11px] text-white/30">
                  {tc === null ? "Pick a true count above to see which play applies." : `Bright column = the play at TC ${sign(tc)}.`} With late surrender on,
                  surrender hands stay surrendered unless a Fab 4 index says otherwise.
                </p>
              </div>

              <div className="grid gap-6 md:grid-cols-2">
                <div>
                  <div className="mb-1.5 text-[11px] uppercase tracking-[0.14em] text-white/40">Bet ramp</div>
                  <table className="w-full text-left text-xs tabular-nums">
                    <tbody>
                      {s.wongOut && (
                        <tr className={`border-t border-white/5 ${sittingOut ? "bg-white/10" : ""}`}>
                          <td className="py-1.5 text-white/70">TC &lt; {sign(s.wongOutBelow)}</td>
                          <td className="text-white/50">Sit out</td>
                        </tr>
                      )}
                      {s.ramp.map((u, i) => (
                        <tr key={i} className={`border-t border-white/5 ${!sittingOut && rampIdx === i ? "bg-white/10" : ""}`}>
                          <td className="py-1.5 text-white/70">TC {ramp[i]}</td>
                          <td className="text-white/85">
                            {u}u <span className="ml-2 text-white/40">${u * s.unit}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="space-y-2 text-xs text-white/60">
                  <div className="mb-1.5 text-[11px] uppercase tracking-[0.14em] text-white/40">True count</div>
                  {balanced ? (
                    <>
                      <p>
                        <span className="text-white/90">TC = running count ÷ decks remaining</span>
                      </p>
                      <p>
                        Rounding: <span className="text-white/90">{ROUNDING_LABEL[s.rounding]}</span>
                      </p>
                      <p>
                        Decks estimated to the nearest{" "}
                        <span className="text-white/90">{s.deckStep === 1 ? "deck" : s.deckStep === 0.5 ? "half deck" : "quarter deck"}</span>
                      </p>
                      <p className="text-white/40">e.g. RC +7 with 2.5 decks left → 2.8 → {s.rounding === "round" ? "+3" : "+2"}</p>
                    </>
                  ) : (
                    <p>{SYSTEMS[s.system].name} is unbalanced: bet from the running count against its pivot instead of converting.</p>
                  )}
                  <p className="pt-2 text-[11px] text-white/30">
                    Tags ({SYSTEMS[s.system].name}): A {sign(SYSTEMS[s.system].tags[0])}, 2–9{" "}
                    {SYSTEMS[s.system].tags
                      .slice(1, 9)
                      .map((t) => sign(t))
                      .join(" ")}
                    , T {sign(SYSTEMS[s.system].tags[9])}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
