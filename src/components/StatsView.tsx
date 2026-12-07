"use client";

import { ArrowLeft, ChevronRight, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { fmtSigned } from "@/lib/engine";
import { MistakeRecord, errorType, fmtUnits } from "@/lib/review";
import { CATEGORY_LABEL, SessionRecord } from "@/lib/settings";
import { Segmented } from "./controls";

const OLD_LABEL = CATEGORY_LABEL;
const CAT_LABEL = CATEGORY_LABEL;

const fmtDate = (d: number) => new Date(d).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
const dollars = (n: number) => {
  const a = Math.round(Math.abs(n) * 100) / 100;
  return `$${a.toLocaleString(undefined, { minimumFractionDigits: Number.isInteger(a) ? 0 : 2, maximumFractionDigits: 2 })}`;
};
const fmtMoney = (n: number) => `${n < 0 ? "−" : n > 0 ? "+" : ""}${dollars(n)}`;
const fmtDollars = (n: number) => `$${n < 10 ? n.toFixed(2) : Math.round(n).toLocaleString()}`;
const pct = (c: number, t: number) => (t ? Math.round((c / t) * 100) : 0);
const label = "mb-2 text-[11px] uppercase tracking-[0.14em] text-white/35";

function DeleteButton({ onDelete, compact }: { onDelete: () => void; compact?: boolean }) {
  const [armed, setArmed] = useState(false);
  return (
    <button
      onClick={(e) => {
        e.stopPropagation();
        if (armed) onDelete();
        else setArmed(true);
      }}
      onMouseLeave={() => setArmed(false)}
      title="Delete session"
      className={`flex h-7 items-center gap-1 rounded-md px-2 text-xs transition-colors ${
        armed ? "bg-rose-500/25 text-rose-200" : "text-white/30 hover:bg-white/10 hover:text-white/80"
      }`}
    >
      <Trash2 size={14} />
      {(armed || !compact) && <span>{armed ? "Delete?" : "Delete"}</span>}
    </button>
  );
}

function Bar({ value, max, tone = "bg-rose-400/70" }: { value: number; max: number; tone?: string }) {
  return (
    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
      <div className={`h-full rounded-full ${tone}`} style={{ width: `${max ? (value / max) * 100 : 0}%` }} />
    </div>
  );
}

function Kpis({ items }: { items: [string, string][] }) {
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
      {items.map(([k, v]) => (
        <div key={k}>
          <div className="text-xs text-white/40">{k}</div>
          <div className="mt-1 text-lg tabular-nums">{v}</div>
        </div>
      ))}
    </div>
  );
}

function ErrorTypes({ mistakes }: { mistakes: MistakeRecord[] }) {
  const rows = useMemo(() => {
    const m = new Map<string, { n: number; ev: number }>();
    for (const x of mistakes) {
      const k = errorType(x);
      const r = m.get(k) ?? { n: 0, ev: 0 };
      r.n++;
      r.ev += x.evLoss ?? 0;
      m.set(k, r);
    }
    return [...m.entries()].sort((a, b) => b[1].n - a[1].n);
  }, [mistakes]);
  if (!rows.length) return <p className="text-xs text-white/35">No mistakes recorded.</p>;
  const max = rows[0][1].n;
  return (
    <div className="space-y-2">
      {rows.map(([k, r]) => (
        <div key={k} className="flex items-center gap-3 text-xs">
          <span className="w-32 text-white/70">{k}</span>
          <Bar value={r.n} max={max} />
          <span className="w-10 text-right tabular-nums text-white/60">{r.n}</span>
          <span className="w-16 text-right tabular-nums text-white/40">{r.ev > 0 ? fmtUnits(r.ev) : "—"}</span>
        </div>
      ))}
      <div className="flex justify-end gap-3 text-[10px] text-white/25">
        <span className="w-10 text-right">count</span>
        <span className="w-16 text-right">EV lost</span>
      </div>
    </div>
  );
}

function CategoryAccuracy({ byCat }: { byCat: Record<string, { c: number; t: number }> }) {
  const rows = Object.entries(byCat).sort((a, b) => pct(a[1].c, a[1].t) - pct(b[1].c, b[1].t));
  if (!rows.length) return null;
  return (
    <div className="space-y-2">
      {rows.map(([k, v]) => {
        const p = pct(v.c, v.t);
        return (
          <div key={k} className="flex items-center gap-3 text-xs">
            <span className="w-32 text-white/70">{CAT_LABEL[k] ?? k}</span>
            <Bar value={p} max={100} tone={p >= 90 ? "bg-emerald-400" : p >= 70 ? "bg-amber-300" : "bg-rose-400"} />
            <span className="w-10 text-right tabular-nums text-white/80">{p}%</span>
            <span className="w-14 text-right tabular-nums text-white/35">
              {v.c}/{v.t}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function CostliestSpots({ mistakes, unit }: { mistakes: MistakeRecord[]; unit: number }) {
  const rows = useMemo(() => {
    const m = new Map<string, { situation: string; given: string; correct: string; n: number; ev: number }>();
    for (const x of mistakes) {
      if (x.timeout) continue;
      const k = `${x.situation}|${x.given}`;
      const r = m.get(k) ?? { situation: x.situation, given: x.given, correct: x.correct, n: 0, ev: 0 };
      r.n++;
      r.ev += x.evLoss ?? 0;
      m.set(k, r);
    }
    return [...m.values()].sort((a, b) => b.ev - a.ev || b.n - a.n).slice(0, 12);
  }, [mistakes]);
  if (!rows.length) return <p className="text-xs text-white/35">No mistakes recorded.</p>;
  return (
    <table className="w-full text-left text-xs tabular-nums">
      <thead className="text-white/35">
        <tr>
          <th className="py-1 font-normal">Spot</th>
          <th className="font-normal">You</th>
          <th className="font-normal">Correct</th>
          <th className="text-right font-normal">Times</th>
          <th className="text-right font-normal">EV lost</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={`${r.situation}|${r.given}`} className="border-t border-white/5">
            <td className="py-1.5 text-white/85">{r.situation}</td>
            <td className="text-rose-300/80">{r.given}</td>
            <td className="text-emerald-300/80">{r.correct}</td>
            <td className="text-right text-white/60">{r.n}</td>
            <td className="text-right text-white/80">
              {r.ev > 0 ? (
                <>
                  {fmtUnits(r.ev)} <span className="text-white/35">{fmtDollars(r.ev * unit)}</span>
                </>
              ) : (
                <span className="text-white/30">—</span>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Review({ rec, onBack, onDelete }: { rec: SessionRecord; onBack: () => void; onDelete: () => void }) {
  const [sort, setSort] = useState<"order" | "ev">("order");
  const unit = rec.unit ?? 25;
  const mistakes = useMemo(() => {
    const m = (rec.mistakes ?? []).map((x, i) => ({ ...x, i: i + 1 }));
    return sort === "ev" ? [...m].sort((a, b) => (b.evLoss ?? -1) - (a.evLoss ?? -1)) : m;
  }, [rec.mistakes, sort]);
  const evLost = rec.evLost ?? 0;

  return (
    <div className="space-y-8">
      <div className="flex items-start justify-between gap-4">
        <div>
          <button onClick={onBack} className="mb-3 flex items-center gap-1 text-xs text-white/40 hover:text-white/80">
            <ArrowLeft size={14} /> All sessions
          </button>
          <h2 className="text-2xl font-light">{fmtDate(rec.date)}</h2>
          <div className="mt-1 text-xs text-white/40">{rec.drills.map((d) => OLD_LABEL[d] ?? d).join(", ")}</div>
        </div>
        <DeleteButton onDelete={onDelete} />
      </div>

      <Kpis
        items={[
          [rec.mode === "bankroll" ? "Result" : "Score", rec.mode === "bankroll" ? fmtMoney(rec.net ?? 0) : rec.score.toLocaleString()],
          ["Accuracy", `${pct(rec.correct, rec.total)}% (${rec.correct}/${rec.total})`],
          ["EV lost", rec.mistakes ? `${fmtUnits(evLost)}  (${fmtDollars(evLost * unit)})` : "—"],
          ["Avg time", rec.avgMs ? `${(rec.avgMs / 1000).toFixed(1)}s` : "—"],
        ]}
      />

      {!rec.mistakes ? (
        <p className="text-sm text-white/40">This session was recorded before detailed reviews were added, so only the totals are available.</p>
      ) : (
        <>
          <div className="grid gap-8 md:grid-cols-2">
            <div>
              <div className={label}>Errors by type</div>
              <ErrorTypes mistakes={rec.mistakes} />
            </div>
            {rec.byCat && (
              <div>
                <div className={label}>Accuracy by area</div>
                <CategoryAccuracy byCat={rec.byCat} />
              </div>
            )}
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <div className={label + " mb-0"}>Mistakes ({mistakes.length})</div>
              <Segmented
                value={sort}
                onChange={setSort}
                options={[
                  { value: "order", label: "In order" },
                  { value: "ev", label: "Most costly" },
                ]}
              />
            </div>
            {mistakes.length === 0 ? (
              <p className="text-sm text-emerald-300/80">Clean session — no mistakes.</p>
            ) : (
              <table className="w-full text-left text-xs tabular-nums">
                <thead className="text-white/35">
                  <tr>
                    <th className="w-8 py-1 font-normal">#</th>
                    <th className="font-normal">Spot</th>
                    <th className="font-normal">TC</th>
                    <th className="font-normal">You</th>
                    <th className="font-normal">Correct</th>
                    <th className="font-normal">Type</th>
                    <th className="text-right font-normal">EV lost</th>
                    <th className="text-right font-normal">Time</th>
                  </tr>
                </thead>
                <tbody>
                  {mistakes.map((m) => (
                    <tr key={m.i} className="border-t border-white/5 align-top" title={m.explain}>
                      <td className="py-1.5 text-white/30">{m.i}</td>
                      <td className="text-white/85">
                        {m.situation}
                        {m.note && <div className="text-[10px] text-white/35">{m.note}</div>}
                      </td>
                      <td className="text-white/50">{m.tc !== undefined ? fmtSigned(m.tc) : "—"}</td>
                      <td className="text-rose-300/80">{m.given}</td>
                      <td className="text-emerald-300/80">{m.correct}</td>
                      <td className="text-white/45">{errorType(m)}</td>
                      <td className="text-right text-white/80">
                        {m.evLoss !== undefined ? (
                          <>
                            {fmtUnits(m.evLoss)}
                            <div className="text-[10px] text-white/35">{fmtDollars(m.evLoss * unit)}</div>
                          </>
                        ) : (
                          <span className="text-white/30">—</span>
                        )}
                      </td>
                      <td className="text-right text-white/40">{(m.ms / 1000).toFixed(1)}s</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <p className="mt-3 text-[11px] leading-relaxed text-white/30">
              EV lost is per unit bet, valued at ${unit}/unit: the expected cost of your play versus the correct one at that count (infinite-deck model).
              Bets use ≈0.5% edge per true count, and only under-betting an edge counts as lost EV. Count mistakes show how far off you were instead.
            </p>
          </div>
        </>
      )}
    </div>
  );
}

export function StatsView({
  history,
  initial,
  onBack,
  onDelete,
}: {
  history: SessionRecord[];
  initial?: number;
  onBack: () => void;
  onDelete: (date: number) => void;
}) {
  const [selected, setSelected] = useState<number | undefined>(initial);
  const [range, setRange] = useState<"all" | "10" | "30d">("all");
  const [since, setSince] = useState(0);
  const rec = selected !== undefined ? history.find((h) => h.date === selected) : undefined;

  const scope = useMemo(() => {
    if (range === "10") return history.slice(0, 10);
    if (range === "30d") return history.filter((h) => h.date > since);
    return history;
  }, [history, range, since]);

  const agg = useMemo(() => {
    const mistakes = scope.flatMap((h) => h.mistakes ?? []);
    const byCat: Record<string, { c: number; t: number }> = {};
    let correct = 0;
    let total = 0;
    let ev = 0;
    let decisions = 0;
    for (const h of scope) {
      correct += h.correct;
      total += h.total;
      ev += h.evLost ?? 0;
      decisions += h.decisions ?? 0;
      for (const [k, v] of Object.entries(h.byCat ?? {})) {
        const r = (byCat[k] ??= { c: 0, t: 0 });
        r.c += v.c;
        r.t += v.t;
      }
    }
    const unit = scope[0]?.unit ?? 25;
    return { mistakes, byCat, correct, total, ev, decisions, unit };
  }, [scope]);

  return (
    <div className="mx-auto w-full max-w-3xl flex-1 overflow-y-auto px-6 py-6">
      {rec ? (
        <Review
          rec={rec}
          onBack={() => setSelected(undefined)}
          onDelete={() => {
            onDelete(rec.date);
            setSelected(undefined);
          }}
        />
      ) : (
        <div className="space-y-10">
          <div className="flex items-start justify-between gap-4">
            <div>
              <button onClick={onBack} className="mb-3 flex items-center gap-1 text-xs text-white/40 hover:text-white/80">
                <ArrowLeft size={14} /> Home
              </button>
              <h2 className="text-2xl font-light">Stats</h2>
            </div>
            <Segmented
              value={range}
              onChange={(v) => {
                setRange(v);
                setSince(Date.now() - 30 * 86_400_000);
              }}
              options={[
                { value: "all", label: "All" },
                { value: "10", label: "Last 10" },
                { value: "30d", label: "30 days" },
              ]}
            />
          </div>

          {scope.length === 0 ? (
            <p className="text-sm text-white/40">No sessions yet. Finish a session and it will show up here.</p>
          ) : (
            <>
              <Kpis
                items={[
                  ["Sessions", String(scope.length)],
                  ["Accuracy", `${pct(agg.correct, agg.total)}% of ${agg.total.toLocaleString()}`],
                  ["EV lost", `${fmtUnits(agg.ev)}  (${fmtDollars(agg.ev * agg.unit)})`],
                  ["Per 100 hands", agg.decisions ? fmtUnits((agg.ev / agg.decisions) * 100) : "—"],
                ]}
              />

              <div className="grid gap-8 md:grid-cols-2">
                <div>
                  <div className={label}>Errors by type</div>
                  <ErrorTypes mistakes={agg.mistakes} />
                </div>
                <div>
                  <div className={label}>Accuracy by area</div>
                  <CategoryAccuracy byCat={agg.byCat} />
                </div>
              </div>

              <div>
                <div className={label}>Costliest spots</div>
                <CostliestSpots mistakes={agg.mistakes} unit={agg.unit} />
              </div>
            </>
          )}

          {history.length > 0 && (
            <div>
              <div className={label}>Sessions</div>
              <div className="divide-y divide-white/5">
                {history.map((h) => (
                  <div
                    key={h.date}
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelected(h.date)}
                    onKeyDown={(e) => e.key === "Enter" && setSelected(h.date)}
                    className="group flex cursor-pointer items-center gap-4 py-2 text-xs tabular-nums hover:bg-white/5"
                  >
                    <span className="w-32 pl-1 text-white/70">{fmtDate(h.date)}</span>
                    <span className="w-20 text-white/85">{h.mode === "bankroll" ? fmtMoney(h.net ?? 0) : `${h.score.toLocaleString()} pts`}</span>
                    <span className="w-12 text-white/60">{pct(h.correct, h.total)}%</span>
                    <span className="w-16 text-white/45">{h.evLost !== undefined ? fmtUnits(h.evLost) : "—"}</span>
                    <span className="flex-1 truncate text-white/35">{h.drills.map((d) => OLD_LABEL[d] ?? d).join(", ")}</span>
                    <DeleteButton compact onDelete={() => onDelete(h.date)} />
                    <ChevronRight size={14} className="text-white/20 group-hover:text-white/60" />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
