import { Card, handTotal, isPair, value } from "./cards";
import { Action, ACTION_LABEL, Rules, allowedFor, basicCode, resolve } from "./strategy";

export interface Deviation {
  id: string;
  name: string;
  set: "i18" | "fab4";
  /** Hard total (20 with pair = TT). */
  total: number;
  pair?: boolean;
  up: number;
  index: (r: Rules) => number;
  /** Action when TC >= index */
  above: Action;
  /** Action when TC < index (fab4: falls back to non-surrender play) */
  below?: Action;
  when?: (r: Rules) => boolean;
}

const k = (n: number) => () => n;

// Hi-Lo indices (multi-deck). Play the "above" action at true count >= index.
export const I18: Deviation[] = [
  { id: "16v10", name: "16 vs 10", set: "i18", total: 16, up: 10, index: k(0), above: "S", below: "H" },
  { id: "15v10", name: "15 vs 10", set: "i18", total: 15, up: 10, index: k(4), above: "S", below: "H" },
  { id: "TTv5", name: "10,10 vs 5", set: "i18", total: 20, pair: true, up: 5, index: k(5), above: "P", below: "S" },
  { id: "TTv6", name: "10,10 vs 6", set: "i18", total: 20, pair: true, up: 6, index: k(4), above: "P", below: "S" },
  { id: "10v10", name: "10 vs 10", set: "i18", total: 10, up: 10, index: k(4), above: "D", below: "H" },
  { id: "12v3", name: "12 vs 3", set: "i18", total: 12, up: 3, index: k(2), above: "S", below: "H" },
  { id: "12v2", name: "12 vs 2", set: "i18", total: 12, up: 2, index: k(3), above: "S", below: "H" },
  { id: "11vA", name: "11 vs A", set: "i18", total: 11, up: 11, index: k(1), above: "D", below: "H", when: (r) => !r.h17 },
  { id: "9v2", name: "9 vs 2", set: "i18", total: 9, up: 2, index: k(1), above: "D", below: "H" },
  { id: "10vA", name: "10 vs A", set: "i18", total: 10, up: 11, index: (r) => (r.h17 ? 3 : 4), above: "D", below: "H" },
  { id: "9v7", name: "9 vs 7", set: "i18", total: 9, up: 7, index: k(3), above: "D", below: "H" },
  { id: "16v9", name: "16 vs 9", set: "i18", total: 16, up: 9, index: k(5), above: "S", below: "H" },
  { id: "13v2", name: "13 vs 2", set: "i18", total: 13, up: 2, index: k(-1), above: "S", below: "H" },
  { id: "12v4", name: "12 vs 4", set: "i18", total: 12, up: 4, index: k(0), above: "S", below: "H" },
  { id: "12v5", name: "12 vs 5", set: "i18", total: 12, up: 5, index: k(-2), above: "S", below: "H" },
  { id: "12v6", name: "12 vs 6", set: "i18", total: 12, up: 6, index: k(-1), above: "S", below: "H" },
  { id: "13v3", name: "13 vs 3", set: "i18", total: 13, up: 3, index: k(-2), above: "S", below: "H" },
];

export const FAB4: Deviation[] = [
  { id: "s14v10", name: "Surrender 14 vs 10", set: "fab4", total: 14, up: 10, index: k(3), above: "R" },
  { id: "s15v10", name: "Surrender 15 vs 10", set: "fab4", total: 15, up: 10, index: k(0), above: "R" },
  { id: "s15v9", name: "Surrender 15 vs 9", set: "fab4", total: 15, up: 9, index: k(2), above: "R" },
  { id: "s15vA", name: "Surrender 15 vs A", set: "fab4", total: 15, up: 11, index: (r) => (r.h17 ? -1 : 1), above: "R" },
];

export const INSURANCE_INDEX = 3;

export interface DevConfig {
  i18: boolean;
  fab4: boolean;
}

export interface PlayResult {
  action: Action;
  base: Action;
  dev?: Deviation;
  devIndex?: number;
}

function matches(d: Deviation, hand: Card[], up: number, r: Rules) {
  if (d.up !== up || (d.when && !d.when(r))) return false;
  const pair = isPair(hand);
  const { total, soft } = handTotal(hand);
  if (d.pair) return pair && value(hand[0]) === 10;
  return !soft && !pair && total === d.total;
}

/** Correct play, including count-based deviations when a true count is given. */
export function correctPlay(hand: Card[], up: number, r: Rules, tc?: number, cfg?: DevConfig): PlayResult {
  const allowed = allowedFor(hand, r);
  const code = basicCode(hand, up, r);
  const base = resolve(code, allowed);
  if (tc === undefined || !cfg || (!cfg.i18 && !cfg.fab4)) return { action: base, base };

  const fix = (a: Action): Action => {
    if (a === "D" && !allowed.canDouble) return "H";
    if (a === "P" && !allowed.canSplit) return base;
    return a;
  };

  let effective = base;
  if (cfg.fab4 && allowed.canSurrender) {
    const f = FAB4.find((d) => matches(d, hand, up, r));
    if (f) {
      const idx = f.index(r);
      if (tc >= idx) return { action: "R", base, dev: f, devIndex: idx };
      effective = resolve(code, { ...allowed, canSurrender: false });
      // fall through to I18 with surrender off
      if (cfg.i18) {
        const d = I18.find((d) => matches(d, hand, up, r));
        if (d) {
          const i = d.index(r);
          return { action: fix(tc >= i ? d.above : d.below!), base, dev: f, devIndex: idx };
        }
      }
      return { action: effective, base, dev: f, devIndex: idx };
    }
  }
  if (effective === "R") return { action: "R", base };
  if (cfg.i18) {
    const d = I18.find((d) => matches(d, hand, up, r));
    if (d) {
      const i = d.index(r);
      return { action: fix(tc >= i ? d.above : d.below!), base, dev: d, devIndex: i };
    }
  }
  return { action: effective, base };
}

export function describeDev(d: Deviation, idx: number) {
  const sign = idx > 0 ? `+${idx}` : `${idx}`;
  return `${d.name}: ${ACTION_LABEL[d.above]} at TC ≥ ${sign}`;
}
