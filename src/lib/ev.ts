import { Card, value } from "./cards";
import { doubleAllowed } from "./strategy";
import type { Action, Rules } from "./strategy";

/**
 * Expected value calculator (per unit bet). The shoe is the table's deck count with the cards
 * already seen taken out, then treated as fixed odds for the rest of the hand.
 * Assumes the dealer has peeked and does not have blackjack.
 * Splits are one split only (no re-splitting); split aces get one card.
 */

/** Card probabilities indexed by value 1 (ace) .. 10. */
export type Probs = number[];

/**
 * Shoe composition approximating a Hi-Lo true count: each +1 TC means roughly one
 * extra high card (T, A) and one fewer low card (2–6) per deck remaining.
 */
export function compositionFor(tc: number | null, decks?: number, removed: number[] = []): Probs {
  const w = [0, 4, 4, 4, 4, 4, 4, 4, 4, 4, 16];
  const t = tc ?? 0;
  for (let v = 2; v <= 6; v++) w[v] -= t / 10;
  w[10] += (t / 2) * 0.8;
  w[1] += (t / 2) * 0.2;
  for (let v = 1; v <= 10; v++) w[v] = Math.max(0.05, w[v]);
  if (decks) {
    // A finite shoe: take out the cards already seen this round (the player's and the upcard).
    for (let v = 1; v <= 10; v++) w[v] *= decks;
    for (const v of removed) w[v] = Math.max(0.05, w[v] - 1);
  }
  const sum = w.reduce((a, b) => a + b, 0);
  return w.map((x) => x / sum);
}

interface State {
  total: number;
  soft: boolean;
}

function add(s: State, v: number): State {
  let total = s.total;
  let soft = s.soft;
  if (v === 1 && total + 11 <= 21) {
    total += 11;
    soft = true;
  } else total += v;
  if (total > 21 && soft) {
    total -= 10;
    soft = false;
  }
  return { total, soft };
}

/** Dealer final distribution: index 0..4 = 17..21, 5 = bust. */
type DealerDist = number[];

function dealerDist(up: number, p: Probs, h17: boolean): DealerDist {
  const memo = new Map<string, DealerDist>();
  const play = (s: State): DealerDist => {
    if (s.total > 21) return [0, 0, 0, 0, 0, 1];
    if (s.total > 17 || (s.total === 17 && !(s.soft && h17))) {
      const d = [0, 0, 0, 0, 0, 0];
      d[s.total - 17] = 1;
      return d;
    }
    const key = `${s.total}${s.soft}`;
    const m = memo.get(key);
    if (m) return m;
    const out = [0, 0, 0, 0, 0, 0];
    for (let v = 1; v <= 10; v++) {
      const d = play(add(s, v));
      for (let i = 0; i < 6; i++) out[i] += p[v] * d[i];
    }
    memo.set(key, out);
    return out;
  };

  const start = add({ total: 0, soft: false }, up);
  // Hole card conditioned on no dealer blackjack.
  const excluded = up === 1 ? 10 : up === 10 ? 1 : 0;
  const norm = 1 - (excluded ? p[excluded] : 0);
  const out = [0, 0, 0, 0, 0, 0];
  for (let v = 1; v <= 10; v++) {
    if (v === excluded) continue;
    const d = play(add(start, v));
    for (let i = 0; i < 6; i++) out[i] += (p[v] / norm) * d[i];
  }
  return out;
}

export interface EvContext {
  stand: (t: number) => number;
  hit: (s: State) => number;
  best: (s: State, canDouble: boolean) => number;
  double: (s: State) => number;
  p: Probs;
  /** dealer upcard value 1..10 */
  up: number;
}

export function makeContext(up: number, p: Probs, rules: Rules): EvContext {
  const D = dealerDist(up, p, rules.h17);
  const standMemo = new Map<number, number>();
  const stand = (t: number): number => {
    if (t > 21) return -1;
    const m = standMemo.get(t);
    if (m !== undefined) return m;
    let ev = D[5];
    for (let i = 0; i < 5; i++) {
      const d = 17 + i;
      ev += d < t ? D[i] : d > t ? -D[i] : 0;
    }
    standMemo.set(t, ev);
    return ev;
  };
  const hitMemo = new Map<string, number>();
  const hit = (s: State): number => {
    const key = `${s.total}${s.soft}`;
    const m = hitMemo.get(key);
    if (m !== undefined) return m;
    let ev = 0;
    for (let v = 1; v <= 10; v++) {
      const n = add(s, v);
      ev += p[v] * (n.total > 21 ? -1 : Math.max(stand(n.total), hit(n)));
    }
    hitMemo.set(key, ev);
    return ev;
  };
  const double = (s: State): number => {
    let ev = 0;
    for (let v = 1; v <= 10; v++) ev += p[v] * stand(add(s, v).total);
    return 2 * ev;
  };
  const best = (s: State, canDouble: boolean) => Math.max(stand(s.total), hit(s), canDouble ? double(s) : -Infinity);
  return { stand, hit, double, best, p, up };
}

export type ActionEvs = Partial<Record<Action, number>>;

/** EVs for each available action on a two-card hand vs a dealer upcard (2..11). */
export function handEvs(ctx: EvContext, hand: Card[], rules: Rules): ActionEvs {
  let s: State = { total: 0, soft: false };
  for (const c of hand) s = add(s, value(c));
  const out: ActionEvs = { H: ctx.hit(s), S: ctx.stand(s.total) };
  if (doubleAllowed(hand, rules)) out.D = ctx.double(s);
  if (rules.surrender) out.R = -0.5;
  if (hand.length === 2 && value(hand[0]) === value(hand[1])) {
    const v = value(hand[0]);
    const start = add({ total: 0, soft: false }, v);
    let ev = 0;
    for (let x = 1; x <= 10; x++) {
      const n = add(start, x);
      ev += ctx.p[x] * (v === 1 ? ctx.stand(n.total) : ctx.best(n, rules.das));
    }
    out.P = 2 * ev;
  }
  // No hole card: the EVs above assume no dealer blackjack. Fold it back in; the dealer's
  // blackjack takes every bet placed, so doubles and splits lose two units (one if original bets only).
  if (rules.enhc && (ctx.up === 1 || ctx.up === 10)) {
    const pbj = ctx.up === 1 ? ctx.p[10] : ctx.p[1];
    for (const a of Object.keys(out) as Action[]) {
      const stake = (a === "D" || a === "P") && !rules.obo ? 2 : 1;
      out[a] = (1 - pbj) * out[a]! - pbj * (a === "R" ? 1 : stake);
    }
  }
  return out;
}

export function fmtEv(ev: number) {
  const s = Math.abs(ev).toFixed(2).replace(/^0/, "");
  return `${ev >= 0 ? "+" : "−"}${s}`;
}
