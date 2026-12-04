import { Card, handTotal, isPair, value } from "./cards";

export type Action = "H" | "S" | "D" | "P" | "R";
export const ACTION_LABEL: Record<Action, string> = {
  H: "Hit",
  S: "Stand",
  D: "Double",
  P: "Split",
  R: "Surrender",
};

/** Chart codes: D = double else hit, Ds = double else stand, R* = surrender else hit/stand/split. */
export type Code = "H" | "S" | "D" | "Ds" | "P" | "R" | "Rs" | "Rp";

export type DoubleOn = "any" | "9-11" | "10-11";

export interface Rules {
  decks: number;
  h17: boolean;
  das: boolean;
  surrender: boolean;
  /** European no-hole-card: dealer takes all bets on a blackjack (no peek) */
  enhc?: boolean;
  doubleOn?: DoubleOn;
}

/** Whether the rules let you double this hand (two cards assumed). */
export function doubleAllowed(hand: Card[], r: Rules): boolean {
  const on = r.doubleOn ?? "any";
  if (on === "any") return true;
  const { total, soft } = handTotal(hand);
  if (soft) return false;
  return on === "9-11" ? total >= 9 && total <= 11 : total >= 10 && total <= 11;
}

const row = (s: string) => s.split(" ") as Code[];
const all = (c: Code) => Array<Code>(10).fill(c);

// Columns: dealer 2 3 4 5 6 7 8 9 T A  (multi-deck charts)
function hardRow(t: number, r: Rules): Code[] {
  if (t <= 8) return all("H");
  if (t === 9) return row("H D D D D H H H H H");
  if (t === 10) return row("D D D D D D D D H H");
  if (t === 11) {
    if (r.enhc) return row("D D D D D D D D H H");
    return r.h17 ? all("D") : row("D D D D D D D D D H");
  }
  if (t === 12) return row("H H S S S H H H H H");
  if (t === 13 || t === 14) return row("S S S S S H H H H H");
  if (t === 15) return r.h17 ? row("S S S S S H H H R R") : row("S S S S S H H H R H");
  if (t === 16) return row("S S S S S H H R R R");
  if (t === 17) return r.h17 ? row("S S S S S S S S S Rs") : all("S");
  return all("S");
}

function softRow(t: number, r: Rules): Code[] {
  if (t <= 12) return all("H");
  if (t === 13 || t === 14) return row("H H H D D H H H H H");
  if (t === 15 || t === 16) return row("H H D D D H H H H H");
  if (t === 17) return row("H D D D D H H H H H");
  if (t === 18) return r.h17 ? row("Ds Ds Ds Ds Ds S S H H H") : row("S Ds Ds Ds Ds S S H H H");
  if (t === 19) return r.h17 ? row("S S S S Ds S S S S S") : all("S");
  return all("S");
}

function pairRow(v: number, r: Rules): Code[] {
  switch (v) {
    case 2:
    case 3:
      return r.das ? row("P P P P P P H H H H") : row("H H P P P P H H H H");
    case 4:
      return r.das ? row("H H H P P H H H H H") : all("H");
    case 5:
      return hardRow(10, r);
    case 6:
      return r.das ? row("P P P P P H H H H H") : row("H P P P P H H H H H");
    case 7:
      return row("P P P P P P H H H H");
    case 8:
      if (r.enhc) return row("P P P P P P P P H H");
      return r.h17 ? row("P P P P P P P P P Rp") : all("P");
    case 9:
      return row("P P P P P S P P S S");
    case 10:
      return all("S");
    default:
      return r.enhc ? row("P P P P P P P P P H") : all("P"); // aces
  }
}

export function basicCode(hand: Card[], up: number, r: Rules): Code {
  const i = up - 2;
  if (isPair(hand)) {
    const v = value(hand[0]);
    return pairRow(v === 1 ? 11 : v, r)[i];
  }
  const { total, soft } = handTotal(hand);
  return (soft ? softRow(total, r) : hardRow(total, r))[i];
}

/** Chart code by total only (used once a hand can no longer be split). */
export function codeByTotal(hand: Card[], up: number, r: Rules): Code {
  const { total, soft } = handTotal(hand);
  return (soft ? softRow(total, r) : hardRow(total, r))[up - 2];
}

export interface Allowed {
  canDouble: boolean;
  canSplit: boolean;
  canSurrender: boolean;
}

export function resolve(code: Code, a: Allowed): Action {
  switch (code) {
    case "D":
      return a.canDouble ? "D" : "H";
    case "Ds":
      return a.canDouble ? "D" : "S";
    case "R":
      return a.canSurrender ? "R" : "H";
    case "Rs":
      return a.canSurrender ? "R" : "S";
    case "Rp":
      return a.canSurrender ? "R" : "P";
    case "P":
      return a.canSplit ? "P" : "H";
    default:
      return code;
  }
}

export function allowedFor(hand: Card[], r: Rules): Allowed {
  const two = hand.length === 2;
  return { canDouble: two && doubleAllowed(hand, r), canSplit: isPair(hand), canSurrender: two && r.surrender };
}

export function upLabel(up: number) {
  return up === 11 ? "A" : String(up);
}

export function handLabel(hand: Card[]) {
  if (isPair(hand)) {
    const v = value(hand[0]);
    return `Pair of ${v === 1 ? "A" : v}s`;
  }
  const { total, soft } = handTotal(hand);
  return `${soft ? "Soft" : "Hard"} ${total}`;
}
