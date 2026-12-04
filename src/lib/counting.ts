import { Card, value } from "./cards";

export type SystemId = "hilo" | "ko" | "hiopt1" | "hiopt2" | "omega2" | "zen" | "red7" | "halves";

export interface CountSystem {
  name: string;
  balanced: boolean;
  /** tags indexed by value 1 (ace) .. 10 */
  tags: number[];
  irc?: (decks: number) => number;
}

// index:          A   2   3   4    5   6   7    8   9    T
export const SYSTEMS: Record<SystemId, CountSystem> = {
  hilo: { name: "Hi-Lo", balanced: true, tags: [-1, 1, 1, 1, 1, 1, 0, 0, 0, -1] },
  ko: { name: "KO", balanced: false, tags: [-1, 1, 1, 1, 1, 1, 1, 0, 0, -1], irc: (d) => 4 - 4 * d },
  hiopt1: { name: "Hi-Opt I", balanced: true, tags: [0, 0, 1, 1, 1, 1, 0, 0, 0, -1] },
  hiopt2: { name: "Hi-Opt II", balanced: true, tags: [0, 1, 1, 2, 2, 1, 1, 0, 0, -2] },
  omega2: { name: "Omega II", balanced: true, tags: [0, 1, 1, 2, 2, 2, 1, 0, -1, -2] },
  zen: { name: "Zen", balanced: true, tags: [-1, 1, 1, 2, 2, 2, 1, 0, 0, -2] },
  red7: { name: "Red 7", balanced: false, tags: [-1, 1, 1, 1, 1, 1, 0, 0, 0, -1], irc: (d) => -2 * d },
  halves: { name: "Wong Halves", balanced: true, tags: [-1, 0.5, 1, 1, 1.5, 1, 0.5, 0, -0.5, -1] },
};

export function tag(c: Card, sys: SystemId): number {
  const s = SYSTEMS[sys];
  let t = s.tags[value(c) - 1];
  if (sys === "red7" && c.rank === "7" && (c.suit === "h" || c.suit === "d")) t = 1;
  return t;
}

export function initialCount(sys: SystemId, decks: number) {
  return SYSTEMS[sys].irc?.(decks) ?? 0;
}

export type Rounding = "floor" | "truncate" | "round";

export function roundTc(raw: number, how: Rounding) {
  const eps = 1e-9;
  if (how === "floor") return Math.floor(raw + eps);
  if (how === "truncate") return Math.trunc(raw + (raw < 0 ? -eps : eps));
  return Math.round(raw);
}

export function estimateDecks(cardsLeft: number, step: number) {
  const d = Math.round(cardsLeft / 52 / step) * step;
  return Math.max(step, d);
}

export const ROUNDING_LABEL: Record<Rounding, string> = {
  floor: "Floor",
  truncate: "Truncate",
  round: "Round",
};
