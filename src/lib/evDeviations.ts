import { Card, cardOfValue, handTotal, isPair, value } from "./cards";
import { compositionFor, handEvs, makeContext } from "./ev";
import type { ActionEvs, EvContext } from "./ev";
import { ACTION_LABEL, Action, Allowed, Code, Rules, allowedFor } from "./strategy";

/**
 * Strategy worked out from expected value, for the table rules in play.
 *
 * The chart is the highest-EV play with a neutral shoe, after taking the player's cards and the
 * dealer's upcard out of a shoe of the table's deck count (so 1-deck and 8-deck charts differ).
 * Count-based plays work the same way: at each true count the shoe composition shifts, and a
 * deviation is any hand where the highest-EV play differs from the neutral-shoe play.
 */

export const DEV_TC_MIN = -5;
export const DEV_TC_MAX = 8;

type HandType = "hard" | "soft" | "pairs";

// ---------- EV, cached per rule set, count and cards seen ----------

const contexts = new Map<string, EvContext>();
const rulesKey = (r: Rules) => JSON.stringify(r);
const cardVal = (c: Card) => value(c);

/**
 * Dealer and drawing odds for upcard `up` (2..11) at true count `tc`, with `seen` (card values,
 * 1 = ace) already out of the shoe.
 */
function contextFor(r: Rules, tc: number, up: number, seen: number[]): EvContext {
  const upV = up === 11 ? 1 : up;
  const removed = [...seen, upV].sort((a, b) => a - b);
  const key = `${rulesKey(r)}|${tc}|${upV}|${removed.join(",")}`;
  let c = contexts.get(key);
  if (!c) {
    if (contexts.size > 5000) contexts.clear();
    c = makeContext(upV, compositionFor(tc, r.decks, removed), r);
    contexts.set(key, c);
  }
  return c;
}

/** EV per unit bet of every play the rules offer on this hand (two-card plays included). */
export function evsFor(hand: Card[], up: number, r: Rules, tc = 0): ActionEvs {
  return handEvs(contextFor(r, tc, up, hand.map(cardVal)), hand, r);
}

// ---------- Best play ----------

export interface PlayLimits {
  noDouble?: boolean;
  noSplit?: boolean;
  noSurrender?: boolean;
}

/** What the rules (and, in bankroll mode, the money) let you do with this hand. */
export function allowedWith(hand: Card[], r: Rules, limits?: PlayLimits): Allowed {
  const a = allowedFor(hand, r);
  if (limits?.noDouble) a.canDouble = false;
  if (limits?.noSplit) a.canSplit = false;
  if (limits?.noSurrender) a.canSurrender = false;
  return a;
}

/** Plays ranked by EV, best first, limited to those allowed. */
function ranked(hand: Card[], up: number, r: Rules, tc: number, allowed: Allowed): Action[] {
  const evs = evsFor(hand, up, r, tc);
  const ok = (a: Action) =>
    (a !== "D" || allowed.canDouble) && (a !== "P" || (allowed.canSplit && isPair(hand))) && (a !== "R" || allowed.canSurrender);
  return (Object.entries(evs) as [Action, number][])
    .filter(([a]) => ok(a))
    .sort((x, y) => y[1] - x[1])
    .map(([a]) => a);
}

/** Highest-EV play among those allowed, for upcard `up` (2..11) at true count `tc`. */
export function bestPlay(hand: Card[], up: number, r: Rules, tc: number, allowed = allowedFor(hand, r)): Action {
  return ranked(hand, up, r, tc, allowed)[0] ?? "S";
}

/**
 * Other allowed plays that give up no more than `leeway` units of EV (per unit bet) against the
 * best play, with how much each gives up. Used to accept close calls as correct.
 */
export function closePlays(hand: Card[], up: number, r: Rules, tc: number, allowed: Action[], best: Action, leeway: number): { a: Action; gap: number }[] {
  if (leeway <= 0) return [];
  const evs = evsFor(hand, up, r, tc);
  const top = evs[best];
  if (top === undefined) return [];
  return allowed
    .filter((a) => a !== best && evs[a] !== undefined && top - evs[a]! <= leeway + 1e-12)
    .map((a) => ({ a, gap: Math.max(0, top - evs[a]!) }));
}

/** The chart's play with a neutral shoe: the highest-EV play allowed. */
export function chartPlay(hand: Card[], up: number, r: Rules, allowed = allowedFor(hand, r)): Action {
  return bestPlay(hand, up, r, 0, allowed);
}

/**
 * The chart code for a two-card hand: the best play, plus what to do when it isn't allowed
 * (D = double else hit, Ds = double else stand, R/Rs/Rp = surrender else hit/stand/split),
 * each from EV. Pairs are coded as pairs; a pair you can't split is the total's row.
 */
export function evCode(hand: Card[], up: number, r: Rules, tc = 0): Code {
  const order = ranked(hand, up, r, tc, allowedFor(hand, r));
  const best = order[0] ?? "S";
  const next = (opts: Action[]) => order.find((a) => opts.includes(a));
  if (best === "D") return next(["H", "S"]) === "S" ? "Ds" : "D";
  if (best === "R") {
    const f = next(["H", "S", "P"]);
    return f === "S" ? "Rs" : f === "P" ? "Rp" : "R";
  }
  return best;
}

// ---------- Index plays ----------

export interface EvIndex {
  /** play `above` at TC ≥ index, `below` under it */
  index: number;
  above: Action;
  below: Action;
}

/**
 * The count at which the best play first changes, scanning up and down from neutral.
 * A hand can have one of each (e.g. double at +2 or more, hit below −3).
 */
export function evIndices(hand: Card[], up: number, r: Rules, allowed = allowedFor(hand, r)): EvIndex[] {
  const at = (tc: number) => bestPlay(hand, up, r, tc, allowed);
  const neutral = at(0);
  const out: EvIndex[] = [];
  for (let tc = 1; tc <= DEV_TC_MAX; tc++) {
    const a = at(tc);
    if (a !== neutral) {
      out.push({ index: tc, above: a, below: neutral });
      break;
    }
  }
  for (let tc = -1; tc >= DEV_TC_MIN; tc--) {
    const a = at(tc);
    if (a !== neutral) {
      out.push({ index: tc + 1, above: neutral, below: a });
      break;
    }
  }
  return out;
}

const sign = (n: number) => (n > 0 ? `+${n}` : String(n));

export function describeIndex(d: EvIndex): string {
  return d.index > 0 || (d.index === 0 && d.above !== d.below)
    ? `${ACTION_LABEL[d.above]} at TC ≥ ${sign(d.index)}, else ${ACTION_LABEL[d.below]}`
    : `${ACTION_LABEL[d.below]} below TC ${sign(d.index)}, else ${ACTION_LABEL[d.above]}`;
}

export interface PlayResult {
  action: Action;
  /** the chart play with a neutral count */
  base: Action;
  /** the index rule behind a count-based play */
  note?: string;
}

/** The correct play: the highest-EV play at this count (the chart's play when neutral). */
export function correctPlay(hand: Card[], up: number, r: Rules, tc?: number, limits?: PlayLimits, range?: [number, number]): PlayResult {
  const allowed = allowedWith(hand, r, limits);
  const base = chartPlay(hand, up, r, allowed);
  if (tc === undefined || tc === 0) return { action: base, base };
  const best = bestPlay(hand, up, r, tc, allowed);
  const neutral = base;
  if (best === neutral) return { action: base, base };
  // The count where it changes, for the explanation.
  const step = tc > 0 ? 1 : -1;
  let at = step;
  while (at !== tc && bestPlay(hand, up, r, at, allowed) === neutral) at += step;
  const d: EvIndex = tc > 0 ? { index: at, above: best, below: neutral } : { index: at + 1, above: neutral, below: best };
  // Index plays outside the range being practised are played by the chart.
  if (range && (d.index < range[0] || d.index > range[1])) return { action: base, base };
  return { action: best, base, note: describeIndex(d) };
}

export interface IndexPlay extends EvIndex {
  /** chart row key, e.g. h16, s18, p8 */
  row: string;
  label: string;
  type: HandType;
  up: number;
  /** a representative two-card hand (card values, 1 = ace) */
  values: number[];
}

const HARD_ROWS = [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17];
const playsCache = new Map<string, IndexPlay[]>();

/** Every index play for these rules between TC −5 and +8, counts nearest zero first. */
export function indexPlays(r: Rules): IndexPlay[] {
  const key = rulesKey(r);
  const hit = playsCache.get(key);
  if (hit) return hit;
  const rows: { row: string; label: string; type: HandType; values: number[] }[] = [
    ...HARD_ROWS.map((t) => ({
      row: `h${t}`,
      label: t === 17 ? "17+" : String(t),
      type: "hard" as const,
      values: t <= 12 ? [2, t - 2] : [10, t - 10],
    })),
    ...[2, 3, 4, 5, 6, 7, 8, 9].map((n) => ({ row: `s${n + 11}`, label: `A,${n}`, type: "soft" as const, values: [1, n] })),
    // 5,5 plays as a hard 10
    ...[2, 3, 4, 6, 7, 8, 9, 10, 1].map((n) => ({
      row: `p${n}`,
      label: n === 1 ? "A,A" : n === 10 ? "T,T" : `${n},${n}`,
      type: "pairs" as const,
      values: [n, n],
    })),
  ];
  const out: IndexPlay[] = [];
  for (const row of rows) {
    const hand = row.values.map(cardOfValue);
    for (let up = 2; up <= 11; up++) for (const d of evIndices(hand, up, r)) out.push({ ...row, ...d, up });
  }
  out.sort((a, b) => Math.abs(a.index) - Math.abs(b.index) || b.index - a.index);
  playsCache.set(key, out);
  return out;
}

/** Insurance pays 2:1, so it's worth taking once more than a third of the cards left are tens. */
export const INSURANCE_INDEX: number = (() => {
  for (let tc = DEV_TC_MIN; tc <= DEV_TC_MAX; tc++) if (compositionFor(tc)[10] > 1 / 3) return tc;
  return DEV_TC_MAX;
})();

/** The chart row a hand sits in (pairs by pair, otherwise by total). */
export function rowKeyFor(hand: Card[]): string {
  if (isPair(hand)) return `p${value(hand[0])}`;
  const { total, soft } = handTotal(hand);
  if (soft) return `s${Math.min(Math.max(total, 13), 20)}`;
  if (total <= 5) return "h5";
  if (total >= 17) return "h17";
  return `h${total}`;
}
