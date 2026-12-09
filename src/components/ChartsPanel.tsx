"use client";

import { Settings2, X } from "lucide-react";
import { useMemo, useState } from "react";
import { Card, isPair, upValue } from "@/lib/cards";
import type { Question } from "@/lib/engine";
import { fmtEv } from "@/lib/ev";
import { evCode, evsFor, rowKeyFor } from "@/lib/evDeviations";
import { PLAY_COLOR, evBackground } from "@/lib/palette";
import { PRESETS, fmtEdge, houseEdge, matchPreset, ruleTags, rulesOf } from "@/lib/settings";
import type { Settings } from "@/lib/settings";
import { ACTION_LABEL, Action, Code, Rules } from "@/lib/strategy";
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

/** A small segmented control for the rules bar. */
function Mini<T extends string | number | boolean>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; title?: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="text-[0.6875rem] text-white/40">{label}</span>
      <div className="flex rounded-md bg-white/5 p-0.5" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={o.value === value}
            title={o.title}
            onClick={() => onChange(o.value)}
            className={`rounded px-2 py-0.5 text-[0.6875rem] transition-colors ${
              o.value === value ? "bg-white font-medium text-zinc-900" : "text-white/60 hover:text-white"
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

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
    <div className="overflow-hidden rounded-lg border-2 border-zinc-800 bg-white text-zinc-950 shadow-lg shadow-black/30">
      <table className="w-full table-fixed border-collapse text-center text-[0.8125rem] font-bold tabular-nums">
        <colgroup>
          <col className="w-12 @lg:w-16" />
        </colgroup>
        <thead>
          <tr>
            <th rowSpan={2} className={`${GRID} bg-zinc-100 px-1 text-[0.6875rem] leading-tight`}>
              {title}
            </th>
            <th colSpan={10} className={`${GRID} bg-zinc-100 py-0.5 text-[0.6875rem] font-semibold`}>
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
                // Every cell is the highest-EV play (and its fallback) for these rules at this count,
                // the same rule the trainer marks you on. A deviation is where the play changes from neutral.
                const code = evCode(r.hand, u, rules, tc ?? 0);
                const isDev = tc !== null && lead(code) !== lead(evCode(r.hand, u, rules, 0));
                const all = evsFor(r.hand, u, rules, tc ?? 0);
                const ev = all[lead(code)] ?? 0;
                const label = CODE_TEXT[code];
                const styleKey = code;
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
  s,
  q,
  onChange,
  onClose,
}: {
  s: Settings;
  q: Question | null;
  onChange: (s: Settings) => void;
  onClose: () => void;
}) {
  const [view, setView] = useState<View>("strategy");
  const [stop, setStop] = useState(() => {
    const t = initialTc(q);
    return STOPS.indexOf(t === null ? null : Math.min(TC_MAX, Math.max(TC_MIN, t)));
  });
  const tc = STOPS[stop];

  const rules: Rules = useMemo(() => rulesOf(s), [s]);
  const preset = matchPreset(s);
  const [editRules, setEditRules] = useState(false);
  const set = (patch: Partial<Settings>) => onChange({ ...s, ...patch });

  const hl = q && (q.kind === "play" || q.kind === "insurance") ? { row: rowKeyFor(q.hand), up: upValue(q.dealer) } : undefined;
  const chartProps = { rules, tc, view, hl };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-[min(1.5rem,2vw)]" onMouseDown={onClose}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-[2px]" />
      <div
        className="@container relative flex max-h-full w-full max-w-3xl flex-col rounded-2xl border border-white/10 bg-zinc-950 text-white shadow-2xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between gap-4 border-b border-white/10 px-3 py-3 @lg:px-5">
          <h2 className="text-sm font-medium text-white/90">Strategy charts</h2>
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
            <button onClick={onClose} title="Close (Esc)" className="flex h-7 w-7 items-center justify-center rounded-md text-white/50 hover:bg-white/10 hover:text-white">
              <X size="1rem" />
            </button>
          </div>
        </header>

        <div className="min-h-0 overflow-y-auto">
        {/* Pinned above the charts when there is height to spare. */}
        <div className="z-20 space-y-3 border-b border-white/10 bg-zinc-950 px-3 py-3 @lg:px-5 [@media(min-width:40rem)_and_(min-height:40rem)]:sticky [@media(min-width:40rem)_and_(min-height:40rem)]:top-0">
          <div className="flex flex-col gap-1.5 @lg:flex-row @lg:items-center @lg:gap-3">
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
          <div className="flex flex-col gap-1.5 @lg:flex-row @lg:items-center @lg:gap-3">
            <span className="w-24 shrink-0 text-xs text-white/45">House rules</span>
            <div className="flex flex-1 flex-wrap items-center gap-1">
              {ruleTags(s).map((t) => (
                <span key={t} className="rounded-full bg-white/8 px-2.5 py-0.5 text-[0.6875rem] text-white/60">
                  {t}
                </span>
              ))}
              <button
                type="button"
                onClick={() => setEditRules((x) => !x)}
                title={editRules ? "Hide rule controls" : "Change house rules"}
                aria-label="Change house rules"
                aria-expanded={editRules}
                className={`ml-0.5 flex h-6 w-6 items-center justify-center rounded-full transition-colors ${
                  editRules ? "bg-white text-zinc-900" : "text-white/45 hover:bg-white/10 hover:text-white"
                }`}
              >
                <Settings2 size="0.8125rem" />
              </button>
            </div>
          </div>
          {editRules && (
          <div className="flex items-start gap-3">
            <span className="hidden w-24 shrink-0 @lg:block" />
            <div className="flex flex-1 flex-col gap-2 rounded-lg bg-white/[0.03] p-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Rule preset"
                  value={preset?.id ?? ""}
                  onChange={(e) => {
                    const p = PRESETS.find((x) => x.id === e.target.value);
                    if (p) onChange({ ...s, ...p.rules, presetId: p.id });
                  }}
                  className="h-7 rounded-md border border-white/10 bg-zinc-900 px-2 text-xs text-white/90 outline-none hover:border-white/25 focus:border-emerald-400"
                >
                  {!preset && <option value="">Custom</option>}
                  {PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <span className="text-[0.6875rem] text-white/40">
                  House edge ≈ <span className="text-white/75">{fmtEdge(houseEdge(s))}</span>
                </span>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                <Mini label="Decks" value={s.decks} onChange={(v) => set({ decks: v })} options={[1, 2, 4, 6, 8].map((d) => ({ value: d, label: String(d) }))} />
                <Mini
                  label="Dealer"
                  value={s.h17}
                  onChange={(v) => set({ h17: v })}
                  options={[
                    { value: false, label: "S17", title: "Dealer stands on soft 17" },
                    { value: true, label: "H17", title: "Dealer hits soft 17" },
                  ]}
                />
                <Mini
                  label="Double"
                  value={s.doubleOn}
                  onChange={(v) => set({ doubleOn: v })}
                  options={[
                    { value: "any", label: "Any" },
                    { value: "9-11", label: "9–11" },
                    { value: "10-11", label: "10–11" },
                  ]}
                />
                <Mini
                  label="DAS"
                  value={s.das}
                  onChange={(v) => set({ das: v })}
                  options={[
                    { value: true, label: "On", title: "Double after split allowed" },
                    { value: false, label: "Off" },
                  ]}
                />
                <Mini
                  label="Surrender"
                  value={s.surrender}
                  onChange={(v) => set({ surrender: v })}
                  options={[
                    { value: true, label: "On", title: "Late surrender allowed" },
                    { value: false, label: "Off" },
                  ]}
                />
                <Mini
                  label="Hole card"
                  value={!s.enhc ? "peek" : s.obo ? "obo" : "all"}
                  onChange={(v) => set({ enhc: v !== "peek", obo: v === "obo" })}
                  options={[
                    { value: "peek", label: "Peek", title: "The dealer checks for blackjack before you act" },
                    { value: "all", label: "No peek", title: "No hole card: a dealer blackjack takes doubles and splits too" },
                    { value: "obo", label: "No peek, OBO", title: "No hole card, but a dealer blackjack takes only the original bet" },
                  ]}
                />
              </div>
            </div>
          </div>
          )}
        </div>

        <div className="px-3 py-4 @lg:px-5">
          <div className="space-y-6">
            <Chart title="Hard total" rows={HARD} {...chartProps} />
            <Chart title="Soft total" rows={SOFT} {...chartProps} />
            <Chart title="Pairs" rows={PAIRS} {...chartProps} />
            <div className="overflow-hidden rounded-lg border-2 border-zinc-800 bg-white text-zinc-950 shadow-lg shadow-black/30">
              <div className="border-b border-zinc-700 bg-zinc-100 px-3 py-1 text-center text-[0.6875rem] font-semibold">Key</div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-2.5 p-3 @lg:grid-cols-3 @lg:gap-x-6 @lg:p-4">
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
              Every cell is the highest-EV play for these rules, worked out for a {s.decks}-deck shoe
              {tc === null ? " with a neutral count" : ` at Hi-Lo TC ${sign(tc)}`}, with your two cards and the upcard taken out
              {s.enhc ? "; no hole card, so the dealer's blackjack is priced in" : "; the dealer has checked for blackjack"}. The second
              letter (DS, RS, RP) is the best play when the first isn&apos;t allowed, e.g. after a hit. EV is per unit bet for the charted play;
              hover a cell for every option&apos;s EV. Splits are worked out as one split.
            </p>
          </div>
        </div>
        </div>
      </div>
    </div>
  );
}
