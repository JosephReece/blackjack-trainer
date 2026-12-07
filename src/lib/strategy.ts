import { Card, handTotal, isPair, value } from "./cards";

export type Action = "H" | "S" | "D" | "P" | "R";
export const ACTION_LABEL: Record<Action, string> = {
  H: "Hit",
  S: "Stand",
  D: "Double",
  P: "Split",
  R: "Surrender",
};

/** Chart codes (worked out from EV in evDeviations): D = double else hit, Ds = double else stand, R* = surrender else hit/stand/split. */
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
  /** no hole card, but the dealer's blackjack only takes original bets (plays like a peek game) */
  obo?: boolean;
  bjPays?: BjPays;
  /** most hands a pair can be split into */
  splitHands?: number;
  resplitAces?: boolean;
  hitSplitAces?: boolean;
}

export type BjPays = "3:2" | "6:5";

/** Whether the rules let you double this hand (two cards assumed). */
export function doubleAllowed(hand: Card[], r: Rules): boolean {
  const on = r.doubleOn ?? "any";
  if (on === "any") return true;
  const { total, soft } = handTotal(hand);
  if (soft) return false;
  return on === "9-11" ? total >= 9 && total <= 11 : total >= 10 && total <= 11;
}

export interface Allowed {
  canDouble: boolean;
  canSplit: boolean;
  canSurrender: boolean;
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
