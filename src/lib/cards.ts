export type Rank = "A" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "T" | "J" | "Q" | "K";
export type Suit = "s" | "h" | "d" | "c";

export interface Card {
  rank: Rank;
  suit: Suit;
}

export const RANKS: Rank[] = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "T", "J", "Q", "K"];
export const SUITS: Suit[] = ["s", "h", "d", "c"];

export const rand = (n: number) => Math.floor(Math.random() * n);
export const randInt = (min: number, max: number) => min + rand(max - min + 1);
export const pick = <T,>(arr: T[]): T => arr[rand(arr.length)];

/** Blackjack value with ace = 1, faces = 10. */
export function value(c: Card): number {
  if (c.rank === "A") return 1;
  if (c.rank === "T" || c.rank === "J" || c.rank === "Q" || c.rank === "K") return 10;
  return Number(c.rank);
}

/** Dealer upcard key 2..11 (ace = 11). */
export function upValue(c: Card): number {
  const v = value(c);
  return v === 1 ? 11 : v;
}

export function handTotal(cards: Card[]): { total: number; soft: boolean } {
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    const v = value(c);
    total += v;
    if (v === 1) aces++;
  }
  const soft = aces > 0 && total + 10 <= 21;
  return { total: soft ? total + 10 : total, soft };
}

export function isPair(cards: Card[]) {
  return cards.length === 2 && value(cards[0]) === value(cards[1]);
}

/** A random card with the given blackjack value (1..10). */
export function cardOfValue(v: number): Card {
  const rank: Rank = v === 1 ? "A" : v === 10 ? pick<Rank>(["T", "J", "Q", "K"]) : (String(v) as Rank);
  return { rank, suit: pick(SUITS) };
}

export function shuffle<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export class Shoe {
  cards: Card[] = [];
  constructor(public decks: number, public penetration: number) {
    for (let d = 0; d < decks; d++) for (const s of SUITS) for (const r of RANKS) this.cards.push({ rank: r, suit: s });
    shuffle(this.cards);
  }
  get total() {
    return this.decks * 52;
  }
  get remaining() {
    return this.cards.length;
  }
  needsShuffle(extra = 0) {
    return this.remaining - extra < this.total * (1 - this.penetration);
  }
  draw(): Card | null {
    return this.cards.pop() ?? null;
  }
  /** Remove and return a card of the given value (searching from the top). */
  takeValue(v: number): Card | null {
    for (let i = this.cards.length - 1; i >= 0; i--) {
      if (value(this.cards[i]) === v) return this.cards.splice(i, 1)[0];
    }
    return null;
  }
}

