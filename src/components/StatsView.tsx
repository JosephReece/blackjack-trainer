"use client";

import { ArrowLeft, ArrowRight, Check, ChevronRight, Trash2, X } from "lucide-react";
import { ReactNode, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { CutWord } from "./paper";
import { growStrips, pace, pullReport } from "@/lib/motion";
import { fmtSigned } from "@/lib/engine";
import { MistakeRecord, errorType, fmtUnits } from "@/lib/review";
import { CATEGORY_LABEL, SessionRecord } from "@/lib/settings";
import { Segmented } from "./controls";

const fmtDate = (d: number) => new Date(d).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
const dollars = (n: number) => {
  const a = Math.round(Math.abs(n) * 100) / 100;
  return `$${a.toLocaleString(undefined, { minimumFractionDigits: Number.isInteger(a) ? 0 : 2, maximumFractionDigits: 2 })}`;
};
const fmtMoney = (n: number) => `${n < 0 ? "−" : n > 0 ? "+" : ""}${dollars(n)}`;
const fmtDollars = (n: number) => (n > 0 && n < 0.01 ? "under 1¢" : `$${n < 10 ? n.toFixed(2) : Math.round(n).toLocaleString()}`);
const pct = (c: number, t: number) => (t ? Math.round((c / t) * 100) : 0);
const times = (n: number) => (n === 1 ? "once" : n === 2 ? "twice" : `${n} times`);
const areas = (h: SessionRecord) => h.drills.map((d) => CATEGORY_LABEL[d] ?? d).join(", ");
const result = (h: SessionRecord) => (h.mode === "bankroll" ? fmtMoney(h.net ?? 0) : `${h.score.toLocaleString()} pts`);

/** Most rows a list shows before "Show all". */
const SHORT = 5;

function DeleteButton({ onDelete, compact }: { onDelete: () => void; compact?: boolean }) {
  const [armed, setArmed] = useState(false);
  return (
    <button
      onClick={() => (armed ? onDelete() : setArmed(true))}
      onMouseLeave={() => setArmed(false)}
      onBlur={() => setArmed(false)}
      title="Delete session"
      className={`flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-sm transition-colors ${
        armed ? "bg-cut-red text-ink" : "text-ink/75 hover:bg-ink/10 hover:text-ink/90"
      }`}
    >
      <Trash2 size="1rem" />
      {(armed || !compact) && <span>{armed ? "Delete?" : "Delete"}</span>}
    </button>
  );
}

function BackButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button onClick={onClick} className="paper paper-button mb-4 flex items-center gap-1.5 px-3 py-1.5 text-sm">
      <ArrowLeft size="1rem" /> {children}
    </button>
  );
}

function Panel({ title, hint, action, children }: { title: string; hint?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section data-slip className="paper squared edge-2 p-5 @md:p-7">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-cut text-2xl leading-tight">{title}</h3>
          {hint && <p className="mt-0.5 text-sm text-ink/75">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

interface Tile {
  label: string;
  value: string;
  /** what the number means, in words */
  note: string;
}

function Tiles({ items }: { items: Tile[] }) {
  // All the figures are one size, small enough for the longest to fit its card. A character is about half as wide as it's tall.
  const longest = Math.max(...items.map((x) => x.value.length));
  // The width inside a card one column wide: its share of the page, less the gaps and its padding.
  const room = `[--room:calc(50cqi-2.375rem)] ${items.length === 3 ? "@2xl:[--room:calc(33.3cqi-2.5rem)]" : "@2xl:[--room:calc(25cqi-2.5625rem)]"}`;
  return (
    <div className={`grid grid-cols-2 gap-3 ${items.length === 3 ? "@2xl:grid-cols-3" : "@2xl:grid-cols-4"}`}>
      {items.map((x, i) => (
        <div key={x.label} data-slip className={`paper construction p-4 ${room} ${["[--sheet:var(--color-cut-yellow)]", "edge-2 [--sheet:var(--color-cut-blue)]", "edge-3 [--sheet:var(--color-cut-orange)]", "edge-4 [--sheet:var(--color-cut-green)]"][i]} ${items.length === 3 && i === 2 ? "col-span-2 @2xl:col-span-1" : ""}`}>
          <div className="text-sm font-semibold">{x.label}</div>
          <div className="mt-1 whitespace-nowrap font-cut leading-none" style={{ fontSize: `min(3rem, var(--room) * ${(2.1 / longest).toFixed(3)})` }}>{x.value}</div>
          <div className="mt-1.5 text-sm">{x.note}</div>
        </div>
      ))}
    </div>
  );
}

function ShowAll({ total, open, onToggle }: { total: number; open: boolean; onToggle: () => void }) {
  if (total <= SHORT) return null;
  return (
    <button onClick={onToggle} aria-expanded={open} className="mt-3 rounded-lg px-2 py-1.5 text-sm text-ink/80 hover:bg-ink/10 hover:text-ink">
      {open ? "Show fewer" : `Show all ${total}`}
    </button>
  );
}

/** Two columns of bars, read across; one on a phone. */
const BARS = "grid gap-x-8 gap-y-4 @lg:grid-cols-2";

/** A name, a bar and one number; anything else goes underneath in words. */
function BarRow({ name, value, note, share, tone }: { name: string; value: string; note: string; share: number; tone: string }) {
  return (
    <li>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm text-ink">{name}</span>
        <span className="font-pencil text-xl leading-none">{value}</span>
      </div>
      <div className="ruled mt-1 h-4 border-b border-ink/60">
        <div data-strip className={`stock-rough h-full shadow-[0.06rem_0.1rem_0.1rem_rgb(43_30_10/0.35)] ${tone}`} style={{ width: `${share}%` }} />
      </div>
      <div className="mt-1 text-xs text-ink/75">{note}</div>
    </li>
  );
}

function Accuracy({ byCat }: { byCat: Record<string, { c: number; t: number }> }) {
  const rows = Object.entries(byCat)
    .filter(([, v]) => v.t > 0)
    .sort((a, b) => a[1].c / a[1].t - b[1].c / b[1].t);
  return (
    <Panel title="Accuracy by area" hint="Weakest first">
      {rows.length === 0 ? (
        <p className="text-sm text-ink/75">Nothing answered yet.</p>
      ) : (
        <ul className={BARS}>
          {rows.map(([k, v]) => {
            const p = pct(v.c, v.t);
            return (
              <BarRow
                key={k}
                name={CATEGORY_LABEL[k] ?? k}
                value={`${p}%`}
                note={`${v.c.toLocaleString()} of ${v.t.toLocaleString()} right`}
                share={p}
                tone={p >= 90 ? "bg-cut-green" : p >= 70 ? "bg-cut-yellow" : "bg-cut-red"}
              />
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

function MistakeTypes({ mistakes }: { mistakes: MistakeRecord[] }) {
  const [open, setOpen] = useState(false);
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
  return (
    <Panel title="Kinds of mistake" hint="Most common first">
      {rows.length === 0 ? (
        <p className="text-sm text-ink/75">No mistakes yet.</p>
      ) : (
        <ul className={BARS}>
          {rows.slice(0, open ? undefined : SHORT).map(([k, r]) => (
            <BarRow key={k} name={k} value={String(r.n)} note={r.ev > 0 ? `cost ${fmtUnits(r.ev)}` : "no EV cost"} share={(r.n / rows[0][1].n) * 100} tone="bg-cut-blue" />
          ))}
        </ul>
      )}
      <ShowAll total={rows.length} open={open} onToggle={() => setOpen(!open)} />
    </Panel>
  );
}

/** What you answered, then what was right. */
function Answers({ given, correct }: { given: string; correct: string }) {
  return (
    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-ink/90">
      <X size="0.875rem" strokeWidth={3} className="text-neg" aria-label="You answered" />
      <span>{given}</span>
      <ArrowRight size="0.875rem" className="text-ink/70" aria-hidden />
      <Check size="0.875rem" strokeWidth={3} className="text-pos" aria-label="Correct answer" />
      <span>{correct}</span>
    </div>
  );
}

interface Spot {
  situation: string;
  given: string;
  correct: string;
  n: number;
  ev: number;
}

/** Repeated mistakes grouped by hand and answer, most expensive first. */
function groupSpots(mistakes: MistakeRecord[]): Spot[] {
  const m = new Map<string, Spot>();
  for (const x of mistakes) {
    if (x.timeout) continue;
    const k = `${x.situation}|${x.given}|${x.correct}`;
    const r = m.get(k) ?? { situation: x.situation, given: x.given, correct: x.correct, n: 0, ev: 0 };
    r.n++;
    r.ev += x.evLoss ?? 0;
    m.set(k, r);
  }
  return [...m.values()].sort((a, b) => b.ev - a.ev || b.n - a.n);
}

function Spots({ spots, unit }: { spots: Spot[]; unit: number }) {
  const [open, setOpen] = useState(false);
  // Without an EV cost (counting answers, say) a spot can't be ranked by what it costs you.
  const rows = spots.filter((r) => r.ev > 0).slice(0, 20);
  if (!rows.length) return null;
  return (
    <Panel title="What to practise" hint="The hands costing you the most">
      <ul className="divide-y divide-dashed divide-ink/35">
        {rows.slice(0, open ? undefined : SHORT).map((r) => (
          <li key={`${r.situation}|${r.given}|${r.correct}`} className="flex items-center justify-between gap-4 py-3 first:pt-0">
            <div className="min-w-0">
              <div className="text-base">{r.situation}</div>
              <Answers given={r.given} correct={r.correct} />
            </div>
            <div className="shrink-0 text-right">
              <div className="font-pencil text-2xl leading-none">{fmtUnits(r.ev)}</div>
              <div className="mt-1 text-sm text-ink/75">
                {times(r.n)}, {fmtDollars(r.ev * unit)}
              </div>
            </div>
          </li>
        ))}
      </ul>
      <ShowAll total={rows.length} open={open} onToggle={() => setOpen(!open)} />
    </Panel>
  );
}

function EvNote({ unit }: { unit: number }) {
  return (
    <p data-slip className="paper edge-4 px-4 py-2 text-sm leading-relaxed">
      <span className="font-semibold">EV lost</span> is what your mistakes cost on average, compared with playing perfectly. It&apos;s in betting units (u): at ${unit} a
      unit, 0.1u is {fmtDollars(unit * 0.1)}.
    </p>
  );
}

function evTiles(ev: number, decisions: number, unit: number): Tile[] {
  const none = "Play some hands to see this";
  return [
    { label: "EV lost per hand", value: decisions ? fmtUnits(ev / decisions) : "—", note: decisions ? `${fmtDollars((ev / decisions) * unit)} a hand` : none },
    { label: "EV lost in total", value: decisions ? fmtUnits(ev) : "—", note: decisions ? `${fmtDollars(ev * unit)} over ${decisions.toLocaleString()} hand${decisions === 1 ? "" : "s"}` : none },
  ];
}

function Review({ rec, onBack, onDelete }: { rec: SessionRecord; onBack: () => void; onDelete: () => void }) {
  const [sort, setSort] = useState<"order" | "ev">("order");
  const [open, setOpen] = useState(false);
  const unit = rec.unit ?? 25;
  const mistakes = useMemo(() => {
    const m = (rec.mistakes ?? []).map((x, i) => ({ ...x, i: i + 1 }));
    return sort === "ev" ? [...m].sort((a, b) => (b.evLoss ?? -1) - (a.evLoss ?? -1)) : m;
  }, [rec.mistakes, sort]);
  const decisions = rec.decisions ?? 0;

  return (
    <div className="space-y-4">
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <div data-loose className="w-fit"><BackButton onClick={onBack}>All sessions</BackButton></div>
          <h2 data-loose data-title className="paper edge-3 inline-block px-4 py-1 font-cut text-3xl leading-tight">{fmtDate(rec.date)}</h2>
          <div data-loose className="paper mt-2 w-fit px-3 py-0.5 text-sm">{areas(rec)}</div>
        </div>
        <div data-loose className="paper">
          <DeleteButton onDelete={onDelete} />
        </div>
      </div>

      <Tiles
        items={[
          { label: "Accuracy", value: `${pct(rec.correct, rec.total)}%`, note: `${rec.correct.toLocaleString()} of ${rec.total.toLocaleString()} right` },
          { label: rec.mode === "bankroll" ? "Result" : "Score", value: rec.mode === "bankroll" ? fmtMoney(rec.net ?? 0) : rec.score.toLocaleString(), note: rec.avgMs ? `${(rec.avgMs / 1000).toFixed(1)}s per answer` : "points" },
          ...evTiles(rec.evLost ?? 0, decisions, unit),
        ]}
      />
      {decisions > 0 && <EvNote unit={unit} />}

      {!rec.mistakes ? (
        <p className="paper px-5 py-4 text-sm">This session was recorded before detailed reviews were added, so only the totals are available.</p>
      ) : (
        <>
          <Panel
            title={mistakes.length ? `Mistakes (${mistakes.length})` : "Mistakes"}
            action={
              mistakes.length > 1 && (
                <Segmented
                  value={sort}
                  onChange={setSort}
                  options={[
                    { value: "order", label: "In order" },
                    { value: "ev", label: "Most costly" },
                  ]}
                />
              )
            }
          >
            {mistakes.length === 0 ? (
              <p className="flex items-center gap-2 text-sm text-ink/90">
                <Check size="1rem" strokeWidth={3} className="text-pos" /> A clean session, no mistakes.
              </p>
            ) : (
              <ul className="divide-y divide-dashed divide-ink/35">
                {mistakes.slice(0, open ? undefined : SHORT * 2).map((m) => (
                  <li key={m.i} className="flex items-start justify-between gap-4 py-3 first:pt-0" title={m.explain}>
                    <div className="min-w-0">
                      <div className="text-base">
                        {m.situation}
                        {m.tc !== undefined && !m.situation.includes("TC") && <span className="ml-2 text-sm text-ink/75">at TC {fmtSigned(m.tc)}</span>}
                      </div>
                      <Answers given={m.given} correct={m.correct} />
                    </div>
                    <div className="shrink-0 text-right">
                      {m.evLoss !== undefined && m.evLoss > 0 && <div className="font-pencil text-2xl leading-none">{fmtUnits(m.evLoss)}</div>}
                      <div className="mt-1 text-sm text-ink/75">{m.note ?? errorType(m)}</div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {mistakes.length > SHORT * 2 && <ShowAll total={mistakes.length} open={open} onToggle={() => setOpen(!open)} />}
          </Panel>
          {rec.byCat && <Accuracy byCat={rec.byCat} />}
          {mistakes.length > 0 && <MistakeTypes mistakes={rec.mistakes} />}
        </>
      )}
    </div>
  );
}

function Sessions({ history, onSelect, onDelete }: { history: SessionRecord[]; onSelect: (date: number) => void; onDelete: (date: number) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <Panel title="Sessions" hint="Open one to go through its mistakes">
      <ul className="divide-y divide-dashed divide-ink/35">
        {history.slice(0, open ? undefined : SHORT).map((h) => (
          <li key={h.date} data-session={h.date} className="flex items-center gap-1">
            <button onClick={() => onSelect(h.date)} className="group -ml-2 flex min-w-0 flex-1 items-center gap-4 rounded-lg px-2 py-3 text-left hover:bg-ink/5">
              <span className="min-w-0 flex-1">
                <span className="block text-base">{fmtDate(h.date)}</span>
                <span className="mt-0.5 block truncate text-sm text-ink/75">{areas(h)}</span>
              </span>
              <span className="shrink-0 text-right">
                <span className="block font-pencil text-2xl leading-none">{pct(h.correct, h.total)}% right</span>
                <span className="mt-0.5 block text-sm tabular-nums text-ink/75">{result(h)}</span>
              </span>
              <ChevronRight size="1rem" className="shrink-0 text-ink/70 group-hover:text-ink/90" />
            </button>
            <DeleteButton compact onDelete={() => onDelete(h.date)} />
          </li>
        ))}
      </ul>
      <ShowAll total={history.length} open={open} onToggle={() => setOpen(!open)} />
    </Panel>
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

  const spots = useMemo(() => groupSpots(agg.mistakes), [agg.mistakes]);

  const page = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  useLayoutEffect(() => {
    const by = moved.current;
    moved.current = false;
    return page.current ? growStrips(page.current, by) : undefined;
  }, [selected, range]);

  /** Where the list was scrolled to, to come back to. */
  const place = useRef(0);
  const go = (date: number, into: boolean, also?: () => void) => {
    const main = document.documentElement;
    if (into) place.current = main.scrollTop;
    pullReport(page.current!, date, into, () => {
      moved.current = pace() > 0;
      flushSync(() => {
        also?.();
        setSelected(into ? date : undefined);
      });
      main.scrollTop = into ? 0 : place.current;
    });
  };

  return (
    <div ref={page} className="relative mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6">
      <div data-report className="@container">
        {rec ? (
          <Review
            rec={rec}
            onBack={() => go(rec.date, false)}
            onDelete={() => go(rec.date, false, () => onDelete(rec.date))}
          />
        ) : (
          <div className="space-y-4">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div data-loose>
                <BackButton onClick={onBack}>Home</BackButton>
                <h2><CutWord text="Report card" className="text-6xl font-black leading-none" /></h2>
              </div>
              {history.length > 0 && (
                <div data-loose className="paper edge-4 px-4 py-1.5">
                <Segmented
                  value={range}
                  onChange={(v) => {
                    setRange(v);
                    setSince(Date.now() - 30 * 86_400_000);
                  }}
                  options={[
                    { value: "all", label: "All time" },
                    { value: "10", label: "Last 10 sessions" },
                    { value: "30d", label: "30 days" },
                  ]}
                />
                </div>
              )}
            </div>

            {scope.length === 0 ? (
              <p className="paper w-fit px-5 py-4 text-base">{history.length ? "No sessions in the last 30 days." : "No sessions yet. Finish a session and it will show up here."}</p>
            ) : (
              <>
                <Tiles
                  items={[
                    { label: "Accuracy", value: `${pct(agg.correct, agg.total)}%`, note: `${agg.correct.toLocaleString()} of ${agg.total.toLocaleString()} right, in ${scope.length.toLocaleString()} session${scope.length === 1 ? "" : "s"}` },
                    ...evTiles(agg.ev, agg.decisions, agg.unit),
                  ]}
                />
                {agg.decisions > 0 && <EvNote unit={agg.unit} />}
                <Spots spots={spots} unit={agg.unit} />
                <Accuracy byCat={agg.byCat} />
                <MistakeTypes mistakes={agg.mistakes} />
              </>
            )}

            {history.length > 0 && <Sessions history={history} onSelect={(date) => go(date, true)} onDelete={onDelete} />}
          </div>
        )}
      </div>
    </div>
  );
}
