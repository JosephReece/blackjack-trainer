import { upValue } from "./cards";
import type { Answer, Category, Question } from "./engine";
import { fmtSigned } from "./engine";
import { EvContext, compositionFor, evTable, handEvs } from "./ev";
import { rulesOf } from "./settings";
import type { Settings } from "./settings";
import { Action, Rules, handLabel, upLabel } from "./strategy";

/** One wrong answer, stored with the session so it can be reviewed later. */
export interface MistakeRecord {
  cat: Category;
  /** e.g. "Hard 16 vs 10" */
  situation: string;
  given: string;
  correct: string;
  /** play questions: the actions as codes, for grouping */
  ga?: Action;
  ca?: Action;
  tc?: number;
  /** expected value given up, in betting units (undefined when not measurable) */
  evLoss?: number;
  /** extra detail, e.g. "off by +2" or "over-bet" */
  note?: string;
  explain: string;
  ms: number;
  timeout?: boolean;
}

const tables = new Map<string, Record<number, EvContext>>();
function evFor(r: Rules, tc: number | null) {
  const key = `${r.h17}${r.das}${r.surrender}${r.enhc}${r.doubleOn}|${tc}`;
  let t = tables.get(key);
  if (!t) {
    t = evTable(r, tc);
    tables.set(key, t);
  }
  return t;
}

/** Rough Hi-Lo player edge per unit bet at a true count (≈ −0.5% off the top, +0.5% per TC). */
export const edgeAt = (tc: number) => -0.005 + 0.005 * tc;

/** Describe and quantify a wrong answer. */
export function assessMistake(q: Question, a: Answer | null, given: string, correct: string, ms: number, s: Settings): MistakeRecord {
  const rules: Rules = rulesOf(s);
  const base = { cat: q.category, given, correct, explain: q.explain, ms, timeout: a === null || undefined };

  if (q.kind === "play") {
    const up = upValue(q.dealer);
    const tc = q.tc ?? null;
    const evs = handEvs(evFor(rules, tc)[up], q.hand, rules);
    let evLoss: number | undefined;
    if (a !== null) {
      const right = evs[q.answer];
      const wrong = evs[a as Action];
      if (right !== undefined && wrong !== undefined) evLoss = Math.max(0, right - wrong);
    }
    return {
      ...base,
      situation: `${handLabel(q.hand)} vs ${upLabel(up)}`,
      ga: a === null ? undefined : (a as Action),
      ca: q.answer,
      tc: q.tc,
      evLoss,
    };
  }

  if (q.kind === "insurance") {
    // Insurance pays 2:1 on half a unit: EV = 0.5 × (3p − 1), p = chance the hole card is a ten.
    const p = compositionFor(q.tc)[10];
    const insEv = 0.5 * (3 * p - 1);
    return { ...base, situation: "Insurance", tc: q.tc, evLoss: a === null ? undefined : Math.abs(insEv) };
  }

  if (q.kind === "bet") {
    const chosen = a === null ? null : (a as number);
    let evLoss: number | undefined;
    let note: string | undefined;
    if (chosen !== null) {
      // Betting more than the ramp at a positive edge gains EV but adds risk; only count real losses.
      const diff = (q.answer - chosen) * edgeAt(q.tc);
      evLoss = Math.max(0, diff);
      note = chosen > q.answer ? "over-bet" : "under-bet";
    }
    return { ...base, situation: `Bet at TC ${fmtSigned(q.tc)}`, tc: q.tc, evLoss, note };
  }

  // Number questions (running count / true count).
  const [x, y] = Array.isArray(a) ? a : [a as number | null, undefined];
  let note: string | undefined;
  if (x !== null && x !== undefined) {
    const off = x - q.answer;
    note = off !== 0 ? `off by ${fmtSigned(off)}` : undefined;
    if (q.second && y !== undefined) {
      const off2 = y - q.second.answer;
      if (off2 !== 0) note = `${note ? `${note}, ` : ""}TC off by ${fmtSigned(off2)}`;
    }
  }
  const situation = q.category === "truecount" ? q.prompt : q.category === "countcheck" ? "Count check" : "Running count";
  return { ...base, situation, note };
}

export type ErrorType =
  | "Hit / stand"
  | "Missed double"
  | "Bad double"
  | "Missed split"
  | "Bad split"
  | "Missed surrender"
  | "Bad surrender"
  | "Deviation"
  | "Insurance"
  | "Bet sizing"
  | "Running count"
  | "True count"
  | "Too slow";

export function errorType(m: MistakeRecord): ErrorType {
  if (m.timeout) return "Too slow";
  if (m.cat === "insurance") return "Insurance";
  if (m.cat === "bet") return "Bet sizing";
  if (m.cat === "count" || m.cat === "countcheck") return "Running count";
  if (m.cat === "truecount") return "True count";
  if (m.cat === "deviations") return "Deviation";
  const { ga, ca } = m;
  if (ca === "D") return "Missed double";
  if (ga === "D") return "Bad double";
  if (ca === "P") return "Missed split";
  if (ga === "P") return "Bad split";
  if (ca === "R") return "Missed surrender";
  if (ga === "R") return "Bad surrender";
  return "Hit / stand";
}

export function fmtUnits(u: number) {
  return `${u.toFixed(u < 0.1 ? 3 : 2)}u`;
}

