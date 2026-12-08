import { Card, Shoe, cardOfValue, handTotal, isPair, pick, randInt, upValue, value } from "./cards";
import { SYSTEMS, estimateDecks, initialCount, roundTc, tag } from "./counting";
import { INSURANCE_INDEX, IndexPlay, PlayLimits, bestPlay, closePlays, correctPlay, describeIndex, evsFor, indexPlays } from "./evDeviations";
import { rulesOf } from "./settings";
import type { HandType, Settings } from "./settings";
import { ACTION_LABEL, Action, Rules, allowedFor, doubleAllowed, handLabel, upLabel } from "./strategy";

export type Category = HandType | "deviations" | "bet" | "count" | "truecount" | "insurance" | "countcheck" | "decks" | "duel";

interface Base {
  id: number;
  category: Category;
  /** cards seen by the player that also count in the shoe (for display only) */
  notice?: string;
  /** the shoe was reshuffled before this question */
  shuffled?: boolean;
}

export interface PlayQ extends Base {
  kind: "play";
  dealer: Card;
  hand: Card[];
  others: Card[];
  tc?: number;
  showTc: boolean;
  allowed: Action[];
  answer: Action;
  /** other plays close enough in EV to also count as correct, with the EV each gives up */
  close?: { a: Action; gap: number }[];
  explain: string;
  /** training round with no decision to make: the hand is just dealt out to count */
  watch?: boolean;
  /** natural dealing: the dealer's hole card, dealt face down (not yet counted) */
  hole?: Card;
  /** a later decision in the same hand (playing the whole hand through) */
  step?: PlayStep;
}

export interface PlayStep {
  /** every player hand so far (more than one after a split); `active` is being decided */
  hands: Card[][];
  active: number;
  /** cards of the active hand already on the table before this decision */
  shown: number;
  /** stakes so far, in units (for the betting circle) */
  staked: number;
}

/** Plays a hand out one decision at a time: yields each later decision, returns the result. */
export type PlaySteps = Generator<PlayQ, Outcome, Action>;

export interface InsuranceQ extends Base {
  kind: "insurance";
  hole?: Card;
  dealer: Card;
  hand: Card[];
  others: Card[];
  tc: number;
  showTc: boolean;
  answer: boolean;
  explain: string;
}

export interface BetQ extends Base {
  kind: "bet";
  tc: number;
  rc?: number;
  decksLeft?: number;
  hidden: boolean;
  options: number[];
  answer: number;
  explain: string;
}

export interface NumberQ extends Base {
  kind: "number";
  /** cards flashed before asking (count drill) */
  flash: Card[];
  prompt: string;
  sub?: string;
  answer: number;
  /** optional second numeric question (true count) */
  second?: { prompt: string; sub?: string; answer: number };
  /** answers this close to `answer` also count (deck estimation) */
  tolerance?: number;
  /** discard tray drill: cards in the tray out of the whole shoe */
  tray?: { played: number; total: number };
  explain: string;
}

/** One side of an EV duel: a hand against an upcard, played perfectly. */
export interface DuelSpot {
  hand: Card[];
  dealer: Card;
  play: Action;
  ev: number;
}

export interface DuelQ extends Base {
  kind: "duel";
  spots: [DuelSpot, DuelSpot];
  /** index of the spot worth more */
  answer: 0 | 1;
  explain: string;
}

export type Question = PlayQ | InsuranceQ | BetQ | NumberQ | DuelQ;

export interface HandOutcome {
  cards: Card[];
  bet: number;
  result: number;
  note: string;
}

export interface Outcome {
  dealer: Card[];
  hands: HandOutcome[];
  insurance?: number;
  net: number;
}

export type Answer = Action | boolean | number | [number, number?];

let qid = 0;

export class Engine {
  shoe!: Shoe;
  rc = 0;
  playsSinceCheck = 0;
  /** training: next round starts with a bet */
  private stage: "bet" | "play" = "bet";
  /** training: the player sat out this round, so the hand is dealt for them to watch */
  sittingOut = false;
  /** bankroll mode: dollars available and units riding on the next hand (set before each question) */
  bank = Infinity;
  wager = 1;

  private get bankroll() {
    return this.s.scoreMode === "bankroll";
  }

  /** Whole units the player can still put on the table. */
  private get budget() {
    return this.bankroll ? Math.floor(this.bank / this.s.unit) : Infinity;
  }

  /** What a hand staked at `units` can't afford: doubling or splitting needs the stake again. */
  private limits(units = Math.max(1, this.wager)): PlayLimits {
    const short = this.budget < 2 * units;
    return { noDouble: short, noSplit: short };
  }

  private canInsure(units = Math.max(1, this.wager)) {
    return this.budget * this.s.unit >= units * this.s.unit * 1.5;
  }
  /** the shoe was reshuffled while building the current question */
  private shuffled = false;

  constructor(public s: Settings) {
    this.reset();
  }

  get rules(): Rules {
    return rulesOf(this.s);
  }

  reset() {
    this.shoe = new Shoe(this.s.decks, this.s.penetration);
    this.rc = initialCount(this.s.system, this.s.decks);
    this.playsSinceCheck = 0;
  }

  /**
   * A new shoe. At the table the count starts again; in drills (e.g. a continuous card flash)
   * the running count carries on, since resetting it mid-exercise is just confusing.
   */
  private reshuffle() {
    if (this.training) {
      this.reset();
      this.shuffled = true;
    } else {
      this.shoe = new Shoe(this.s.decks, this.s.penetration);
    }
  }

  /** Index plays being practised: [lowest, highest] index. */
  get devRange(): [number, number] {
    return [this.s.devMin, this.s.devMax];
  }

  /** Insurance is practised when it's on and its index is in the range. */
  private get insuring() {
    return this.s.insurance && INSURANCE_INDEX >= this.s.devMin && INSURANCE_INDEX <= this.s.devMax;
  }

  update(next: Settings) {
    const prev = this.s;
    this.s = next;
    if (prev.decks !== next.decks || prev.system !== next.system || prev.penetration !== next.penetration) this.reset();
  }

  /** Every round comes off the top of the shoe. Bankroll training is always dealt naturally. */
  get natural() {
    return this.training && (this.s.scoreMode === "bankroll" || this.s.dealing === "natural");
  }

  /** Training sessions deal every card from one shoe, so the count is real. */
  get live() {
    return this.s.sessionType === "training";
  }

  get training() {
    return this.s.sessionType === "training";
  }

  /** Training without count tracking: show the true count so deviations and bets can still be practised. */
  private get showLiveTc() {
    return this.training && !this.s.train.count;
  }

  get balanced() {
    return SYSTEMS[this.s.system].balanced;
  }

  decksLeft() {
    return estimateDecks(this.shoe.remaining, this.s.deckStep);
  }

  liveTc() {
    return roundTc(this.rc / this.decksLeft(), this.s.rounding);
  }

  private see(c: Card) {
    this.rc += tag(c, this.s.system);
  }

  private shuffleIfNeeded(extra = 0) {
    if (this.shoe.needsShuffle(extra)) {
      this.reshuffle();
    }
  }

  /** Card of a given value; drawn from the shoe (and counted) in live mode. */
  private card(v: number): Card {
    if (!this.live) return cardOfValue(v);
    let c = this.shoe.takeValue(v);
    if (!c) {
      this.reshuffle();
      c = this.shoe.takeValue(v)!;
    }
    this.see(c);
    return c;
  }

  private randomCard(): Card {
    if (!this.live) return cardOfValue(pickWeightedValue());
    return this.dealFromShoe();
  }

  /** Draw the top card of the shoe and add it to the running count. */
  private dealFromShoe(): Card {
    let c = this.shoe.draw();
    if (!c) {
      this.reshuffle();
      c = this.shoe.draw()!;
    }
    this.see(c);
    return c;
  }

  private others(): Card[] {
    if (!this.live) return [];
    return Array.from({ length: this.s.otherCards }, () => this.randomCard());
  }

  private handTypes(): HandType[] {
    return (Object.keys(this.s.hands) as HandType[]).filter((k) => this.s.hands[k]);
  }

  /** Why a session can't start with these settings, or null if it can. */
  startProblem(): string | null {
    const hands = this.handTypes().length > 0;
    if (this.training) {
      const t = this.s.train;
      if (!t.strategy && !t.deviations && !t.count && !t.bet) return "Pick at least one thing to train.";
      if ((t.strategy || t.deviations) && !hands) return "Pick a hand type to play.";
      return null;
    }
    switch (this.s.exercise) {
      case "strategy":
        return hands ? null : "Pick a hand type.";
      case "deviations":
        return this.deviationPool().length ? null : "No deviations match these hands and settings.";
      case "truecount":
        return this.balanced ? null : `${SYSTEMS[this.s.system].name} is unbalanced, so there's no true count to convert.`;
      default:
        return null;
    }
  }

  /** Index plays worked out from EV for these rules, limited to the hand types being practised. */
  private deviationPool(): ("ins" | IndexPlay)[] {
    const [lo, hi] = this.devRange;
    const pool: ("ins" | IndexPlay)[] = indexPlays(this.rules).filter((d) => this.s.hands[d.type] && d.index >= lo && d.index <= hi);
    if (this.insuring) pool.push("ins");
    return pool;
  }

  next(): Question {
    this.shuffled = false;
    const problem = this.startProblem();
    if (problem) throw new Error(problem);
    const q = this.training ? this.nextTraining() : this.nextExercise();
    if (q.kind === "play" && !q.watch) {
      const close = closePlays(q.hand, upValue(q.dealer), this.rules, q.tc ?? 0, q.allowed, q.answer, this.s.leewayU);
      if (close.length) q.close = close;
    }
    if (this.shuffled) {
      q.shuffled = true;
      // Only worth saying when you're keeping the count yourself.
      if (this.training && this.s.train.count) q.notice = "Shuffle — count resets";
    }
    return q;
  }

  private nextExercise(): Question {
    switch (this.s.exercise) {
      case "flash":
        return this.countQ();
      case "truecount":
        return this.trueCountQ();
      case "deviations":
        return this.deviationQ();
      case "bet":
        return this.betQ();
      case "strategy":
        return this.playQ(pick(this.handTypes()));
      case "decks":
        return this.trayQ();
      case "duel":
        return this.duelQ();
    }
  }

  /** A table session: optional bet, then the hand, with count checks every few hands. */
  private nextTraining(): Question {
    const t = this.s.train;
    if (t.count && this.s.countCheckEvery > 0 && this.playsSinceCheck >= this.s.countCheckEvery) {
      this.playsSinceCheck = 0;
      return this.countCheck();
    }
    if (t.bet && this.stage === "bet") {
      this.stage = "play";
      this.shuffleIfNeeded(15);
      return this.betQ();
    }
    this.stage = "bet";
    this.shuffleIfNeeded(15);
    this.playsSinceCheck++;
    // Sat out: the round is still dealt (the cards count) but there is nothing to decide.
    if (t.bet && this.sittingOut) return this.natural ? this.naturalRound(true) : this.watchRound();
    if (this.natural) return this.naturalRound(false);
    if (t.deviations && (!t.strategy || Math.random() < 0.35)) return this.deviationQ();
    if (t.strategy) return this.playQ(pick(this.handTypes()));
    return this.watchRound();
  }

  /** Deal a natural round and play it with correct strategy: count practice without decisions. */
  private watchRound(): PlayQ {
    const dealer = this.dealFromShoe();
    const hand = [this.dealFromShoe(), this.dealFromShoe()];
    const others = this.others();
    const up = upValue(dealer);
    const tc = this.s.train.deviations ? this.liveTc() : undefined;
    const lim = this.limits();
    const res = correctPlay(hand, up, this.rules, tc, lim, this.devRange);
    return {
      id: ++qid,
      kind: "play",
      category: "count",
      dealer,
      hand,
      others,
      tc,
      showTc: false,
      allowed: allowedActions(hand, this.rules, lim),
      answer: res.action,
      explain: this.playExplain(hand, up, res.action),
      watch: true,
    };
  }

  // ---------- Natural dealing ----------

  /** Draw the top card face down: it joins the count only when it's turned over. */
  private dealHidden(): Card {
    let c = this.shoe.draw();
    if (!c) {
      this.reshuffle();
      c = this.shoe.draw()!;
    }
    return c;
  }

  /** Whether a naturally dealt hand is one of the hand types being practised. */
  private practising(hand: Card[]): HandType | null {
    const h = this.s.hands;
    const trivial = this.s.skipTrivial;
    const { total, soft } = handTotal(hand);
    if (isPair(hand)) return h.pairs && !(trivial && value(hand[0]) === 10) ? "pairs" : null;
    if (soft) return h.soft && !(trivial && total >= 20) ? "soft" : null;
    const hi = this.s.h17 && this.s.surrender ? 17 : 16;
    return h.hard && (!trivial || (total >= 8 && total <= hi)) ? "hard" : null;
  }

  /**
   * A round dealt off the top like a real table: you, dealer, you, then the hole card face down.
   * Blackjacks settle at once; hands you're practising ask for a decision, the rest play out for you.
   */
  private naturalRound(watchOnly: boolean): PlayQ | InsuranceQ {
    const first = this.dealFromShoe();
    const dealer = this.dealFromShoe();
    const hand = [first, this.dealFromShoe()];
    const hole = this.dealHidden();
    const others = this.others();
    const up = upValue(dealer);
    const t = this.s.train;
    const playerBj = handTotal(hand).total === 21;
    const dealerBj = handTotal([dealer, hole]).total === 21;
    const useDev = t.deviations;
    const tc = useDev ? this.liveTc() : undefined;

    // Insurance is offered before anything else when the dealer shows an ace.
    if (!watchOnly && up === 11 && !playerBj && useDev && this.insuring && this.canInsure()) {
      const itc = this.liveTc();
      const take = itc >= INSURANCE_INDEX;
      return {
        id: ++qid,
        kind: "insurance",
        category: "insurance",
        dealer,
        hand,
        others,
        hole,
        tc: itc,
        showTc: this.showLiveTc,
        answer: take,
        explain: `Insurance: take at TC ≥ +${INSURANCE_INDEX} (TC ${fmtSigned(itc)}) → ${take ? "Yes" : "No"}`,
      };
    }

    const type = this.practising(hand);
    // No decision when the round is already settled (a blackjack, or a peeked dealer blackjack).
    const settled = playerBj || (dealerBj && !this.s.enhc);
    const decide = !watchOnly && !settled && (t.strategy || t.deviations) && type !== null;
    const lim = this.limits();
    const res = correctPlay(hand, up, this.rules, tc, lim, this.devRange);
    return {
      id: ++qid,
      kind: "play",
      category: decide ? type! : "count",
      dealer,
      hand,
      others,
      hole,
      tc,
      showTc: decide && useDev && this.showLiveTc,
      allowed: allowedActions(hand, this.rules, lim),
      answer: res.action,
      explain: this.playExplain(hand, up, res.action, decide && res.note ? res.note : undefined, tc),
      watch: !decide,
    };
  }

  // ---------- Basic strategy ----------

  private handValues(d: "hard" | "soft" | "pairs"): number[] {
    const trivial = this.s.skipTrivial;
    if (d === "pairs") {
      const opts = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].filter((v) => !trivial || v !== 10);
      const v = pick(opts);
      return [v, v];
    }
    if (d === "soft") {
      if (this.s.multiCard && Math.random() < 0.3) {
        // soft hand of 3 cards: A + two small cards totalling 2..8
        const rest = randInt(4, trivial ? 8 : 9);
        const a = randInt(2, rest - 2);
        return [1, a, rest - a];
      }
      const other = randInt(2, trivial ? 8 : 9);
      return Math.random() < 0.5 ? [1, other] : [other, 1];
    }
    // hard
    const [lo, hi] = trivial ? [8, this.s.h17 && this.s.surrender ? 17 : 16] : [5, 19];
    const t = randInt(lo, hi);
    if (this.s.multiCard && Math.random() < 0.3 && t >= 7) {
      for (let i = 0; i < 50; i++) {
        const a = randInt(2, Math.min(10, t - 4));
        const b = randInt(2, Math.min(10, t - a - 2));
        const c = t - a - b;
        if (c >= 2 && c <= 10) return [a, b, c];
      }
    }
    return twoCardHard(t);
  }

  private playQ(d: "hard" | "soft" | "pairs"): PlayQ {
    const vals = this.handValues(d);
    const dealer = this.card(pickWeightedValue());
    const hand = vals.map((v) => this.card(v));
    const others = this.others();
    const useDev = this.training && this.s.train.deviations;
    const tc = useDev ? this.liveTc() : undefined;
    const up = upValue(dealer);
    const lim = this.limits();
    const res = correctPlay(hand, up, this.rules, tc, lim, this.devRange);
    return {
      id: ++qid,
      kind: "play",
      category: d,
      dealer,
      hand,
      others,
      tc,
      showTc: useDev && this.showLiveTc,
      allowed: allowedActions(hand, this.rules, lim),
      answer: res.action,
      explain: this.playExplain(hand, up, res.action, res.note ? res.note : undefined, tc),
    };
  }

  private playExplain(hand: Card[], up: number, a: Action, dev?: string, tc?: number) {
    let s = `${handLabel(hand)} vs ${upLabel(up)} → ${ACTION_LABEL[a]}`;
    if (dev) s += `. ${dev}${tc !== undefined ? ` (TC ${fmtSigned(tc)})` : ""}`;
    return s;
  }

  // ---------- Deviations ----------

  private deviationQ(): PlayQ | InsuranceQ {
    const r = this.rules;
    const pool = this.deviationPool();
    if (pool.length === 0) return this.playQ(pick(this.handTypes()) ?? "hard");
    const dev = pick(pool);
    const spread = this.s.tcSpread;

    // Can't cover the insurance half-bet: deal an ordinary hand instead.
    if (dev === "ins" && !this.canInsure()) return this.playQ(pick(this.handTypes()) ?? "hard");
    if (dev === "ins") {
      const dealer = this.card(1);
      const hand = [this.card(randInt(2, 10)), this.card(randInt(2, 9))];
      const others = this.others();
      const tc = this.live ? this.liveTc() : INSURANCE_INDEX + randInt(-spread, spread);
      const take = tc >= INSURANCE_INDEX;
      return {
        id: ++qid,
        kind: "insurance",
        category: "insurance",
        dealer,
        hand,
        others,
        tc,
        showTc: !this.live || this.showLiveTc,
        answer: take,
        explain: `Insurance: take at TC ≥ +${INSURANCE_INDEX} (TC ${fmtSigned(tc)}) → ${take ? "Yes" : "No"}`,
      };
    }

    const idx = dev.index;
    // Hard totals get a random two-card make-up; soft hands and pairs are what they are.
    const vals = dev.type === "hard" ? twoCardHard(dev.values[0] + dev.values[1]) : dev.values;
    const dealer = this.card(dev.up === 11 ? 1 : dev.up);
    const hand = vals.map((v) => this.card(v));
    const others = this.others();
    const tc = this.live ? this.liveTc() : idx + randInt(-spread, spread);
    const lim = this.limits();
    const res = correctPlay(hand, dev.up, r, tc, lim, this.devRange);
    return {
      id: ++qid,
      kind: "play",
      category: "deviations",
      dealer,
      hand,
      others,
      tc,
      showTc: !this.live || this.showLiveTc,
      allowed: allowedActions(hand, r, lim),
      answer: res.action,
      explain: this.playExplain(hand, dev.up, res.action, res.note ?? describeIndex(dev), tc),
    };
  }

  // ---------- Playing hands out (bankroll mode) ----------

  /** Draw a card (from the shoe in live mode, so it is counted) that satisfies pred. */
  drawCard(pred: (c: Card) => boolean = () => true): Card {
    if (!this.live) {
      for (;;) {
        const c = cardOfValue(pickWeightedValue());
        if (pred(c)) return c;
      }
    }
    for (let attempt = 0; attempt < 2; attempt++) {
      const cards = this.shoe.cards;
      for (let i = cards.length - 1; i >= 0; i--) {
        if (pred(cards[i])) {
          const c = cards.splice(i, 1)[0];
          this.see(c);
          return c;
        }
      }
      this.reshuffle();
    }
    return cardOfValue(10);
  }

  private dealerPlay(cards: Card[]) {
    for (;;) {
      const { total, soft } = handTotal(cards);
      if (total > 17 || (total === 17 && !(soft && this.s.h17))) return;
      cards.push(this.drawCard());
    }
  }

  /**
   * Resolve a play or insurance question with the player's choice, playing any later decisions
   * (hits, split hands) with the correct play. Amounts are in betting units relative to `units`.
   */
  playOut(q: PlayQ | InsuranceQ, choice: Action | boolean | null, units: number): Outcome {
    const g = this.playSteps(q, choice, units);
    let r = g.next(undefined as never);
    while (!r.done) r = g.next(r.value.answer);
    return r.value;
  }

  /**
   * The same, one decision at a time: each later decision is yielded as a question and the
   * player's action is sent back in, until the hand is settled.
   */
  *playSteps(q: PlayQ | InsuranceQ, choice: Action | boolean | null, units: number): PlaySteps {
    const up = upValue(q.dealer);
    const dealer = [q.dealer];
    const isBj = (cards: Card[]) => cards.length === 2 && handTotal(cards).total === 21;

    // Natural dealing already dealt the hole card face down; turning it over adds it to the count.
    const turnHole = (fallback: () => Card) => {
      if (!q.hole) return fallback();
      this.see(q.hole);
      return q.hole;
    };

    if (q.kind === "insurance") {
      const hole = turnHole(() => this.drawCard());
      dealer.push(hole);
      const insured = choice === true;
      const insurance = insured ? (value(hole) === 10 ? units : -units / 2) : 0;
      if (isBj(dealer)) {
        const r = isBj(q.hand) ? 0 : -units;
        return { dealer, hands: [{ cards: q.hand, bet: units, result: r, note: r === 0 ? "Push, both blackjack" : "Dealer blackjack" }], insurance, net: r + insurance };
      }
      const insCost = insured ? units / 2 : 0;
      const short = this.budget < 2 * units + insCost;
      const allowed = allowedActions(q.hand, this.rules, { noDouble: short, noSplit: short });
      const a = yield this.stepQ(q, [q.hand], 0, q.hand.length, allowed, units);
      return yield* this.finishHands(q, q.hand, a, up, dealer, units, insurance);
    }

    // With a peek the hole card can't make blackjack; with no hole card (European) anything goes.
    const hole = turnHole(() =>
      this.s.enhc ? this.drawCard() : this.drawCard((c) => !((up === 11 && value(c) === 10) || (up === 10 && value(c) === 1))),
    );
    dealer.push(hole);
    // Naturals settle before anyone acts: blackjack pays 3:2 or 6:5 (a push against a dealer
    // blackjack), and a peeking dealer with blackjack takes the bet straight away.
    if (isBj(q.hand)) {
      const result = isBj(dealer) ? 0 : units * (this.s.bjPays === "6:5" ? 1.2 : 1.5);
      return { dealer, hands: [{ cards: q.hand, bet: units, result, note: result ? `Blackjack pays ${this.s.bjPays}` : "Push, both blackjack" }], net: result };
    }
    if (isBj(dealer) && !this.s.enhc) {
      return { dealer, hands: [{ cards: q.hand, bet: units, result: -units, note: "Dealer blackjack" }], net: -units };
    }
    if (choice === null) {
      return { dealer, hands: [{ cards: q.hand, bet: units, result: -units, note: "Too slow" }], net: -units };
    }
    return yield* this.finishHands(q, q.hand, choice as Action, up, dealer, units, 0);
  }

  /** A later decision in the hand being played out, marked like any other play. */
  private stepQ(q: PlayQ | InsuranceQ, hands: Card[][], active: number, shown: number, allowed: Action[], staked: number): PlayQ {
    const cards = hands[active];
    const up = upValue(q.dealer);
    const tc = q.tc === undefined ? undefined : this.live ? this.liveTc() : q.tc;
    const lim: PlayLimits = { noDouble: !allowed.includes("D"), noSplit: !allowed.includes("P"), noSurrender: !allowed.includes("R") };
    const res = correctPlay(cards, up, this.rules, tc, lim, this.devRange);
    const { soft } = handTotal(cards);
    const type: HandType = isPair(cards) && allowed.includes("P") ? "pairs" : soft ? "soft" : "hard";
    const close = closePlays(cards, up, this.rules, tc ?? 0, allowed, res.action, this.s.leewayU);
    return {
      id: ++qid,
      kind: "play",
      category: res.note ? "deviations" : type,
      dealer: q.dealer,
      hand: cards,
      others: q.others,
      tc,
      showTc: q.showTc,
      allowed,
      answer: res.action,
      close: close.length ? close : undefined,
      explain: this.playExplain(cards, up, res.action, res.note, tc),
      hole: q.hole,
      step: { hands: hands.map((h) => [...h]), active, shown, staked },
    };
  }

  /**
   * Play one hand from `cards` until it stands, busts or doubles. `first` allows the two-card plays
   * (double, and split when `canSplit`); returns "split" if the player splits it.
   */
  private *playHand(
    q: PlayQ | InsuranceQ,
    hands: Card[][],
    active: number,
    opts: { canDouble: boolean; canSplit: boolean; staked: number; first: boolean },
  ): Generator<PlayQ, { doubled: boolean; split: boolean }, Action> {
    const cards = hands[active];
    let first = opts.first;
    let shown = cards.length - 1;
    for (;;) {
      if (handTotal(cards).total >= 21) return { doubled: false, split: false };
      const allowed: Action[] = ["H", "S"];
      if (first && opts.canDouble && cards.length === 2 && doubleAllowed(cards, this.rules)) allowed.push("D");
      if (first && opts.canSplit) allowed.push("P");
      const a = yield this.stepQ(q, hands, active, shown, allowed, opts.staked);
      if (a === "P" && allowed.includes("P")) return { doubled: false, split: true };
      if (a === "S" || a === "R") return { doubled: false, split: false };
      shown = cards.length;
      cards.push(this.drawCard());
      if (a === "D" && allowed.includes("D")) return { doubled: true, split: false };
      first = false;
    }
  }

  private *finishHands(
    q: PlayQ | InsuranceQ,
    hand: Card[],
    a: Action,
    up: number,
    dealer: Card[],
    units: number,
    insurance: number,
  ): Generator<PlayQ, Outcome, Action> {
    if (a === "R") {
      // No hole card: surrender comes too late against a dealer blackjack, which takes the whole bet.
      if (dealer.length === 2 && handTotal(dealer).total === 21) {
        return { dealer, hands: [{ cards: hand, bet: units, result: -units, note: "Dealer blackjack" }], insurance: insurance || undefined, net: -units + insurance };
      }
      return { dealer, hands: [{ cards: hand, bet: units, result: -units / 2, note: "Surrendered" }], insurance: insurance || undefined, net: -units / 2 + insurance };
    }
    const played: { cards: Card[]; bet: number }[] = [];
    if (a === "P") {
      let staked = units * 2;
      let count = 2;
      const aces = value(hand[0]) === 1;
      const queue = [...hand];
      while (queue.length) {
        const c = queue.shift()!;
        const h = [c, this.drawCard()];
        const canResplit = value(h[1]) === value(c) && count < this.s.splitHands && (!aces || this.s.resplitAces) && staked + units <= this.budget;
        // Split aces aren't played: resplit them when allowed, otherwise one card each.
        if (aces && !this.s.hitSplitAces) {
          if (canResplit) {
            queue.unshift(c, h[1]);
            count++;
            staked += units;
          } else played.push({ cards: h, bet: units });
          continue;
        }
        const hands = [...played.map((p) => p.cards), h, ...queue.map((x) => [x])];
        // Double after split only when the bankroll covers one more stake (never on split aces).
        const r = yield* this.playHand(q, hands, played.length, {
          canDouble: !aces && this.s.das && staked + units <= this.budget,
          canSplit: canResplit,
          staked,
          first: true,
        });
        if (r.split) {
          queue.unshift(c, h[1]);
          count++;
          staked += units;
          continue;
        }
        if (r.doubled) staked += units;
        played.push({ cards: h, bet: r.doubled ? units * 2 : units });
      }
    } else if (a === "D") {
      played.push({ cards: [...hand, this.drawCard()], bet: units * 2 });
    } else if (a === "H") {
      const cards = [...hand, this.drawCard()];
      yield* this.playHand(q, [cards], 0, { canDouble: false, canSplit: false, staked: units, first: false });
      played.push({ cards, bet: units });
    } else {
      played.push({ cards: hand, bet: units });
    }

    if (dealer.length === 2 && handTotal(dealer).total === 21) {
      // No-hole-card blackjack: every bet on the table is lost, doubles and splits included,
      // unless the table only takes original bets (the rest is handed back).
      const hands = played.map((h, i) =>
        this.s.obo
          ? { ...h, result: i === 0 ? -units : 0, note: i === 0 ? "Dealer blackjack" : "Returned, original bets only" }
          : { ...h, result: -h.bet, note: "Dealer blackjack" },
      );
      return { dealer, hands, insurance: insurance || undefined, net: hands.reduce((x, h) => x + h.result, 0) + insurance };
    }
    if (played.some((h) => handTotal(h.cards).total <= 21)) this.dealerPlay(dealer);
    const d = handTotal(dealer).total;
    const hands: HandOutcome[] = played.map((h) => {
      const t = handTotal(h.cards).total;
      if (t > 21) return { ...h, result: -h.bet, note: "Bust" };
      if (d > 21) return { ...h, result: h.bet, note: "Dealer busts" };
      if (t > d) return { ...h, result: h.bet, note: `${t} beats ${d}` };
      if (t < d) return { ...h, result: -h.bet, note: `${t} loses to ${d}` };
      return { ...h, result: 0, note: "Push" };
    });
    const net = hands.reduce((x, h) => x + h.result, 0) + insurance;
    return { dealer, hands, insurance: insurance || undefined, net };
  }

  // ---------- Betting ----------

  betFor(tc: number) {
    if (this.s.wongOut && tc < this.s.wongOutBelow) return 0;
    const i = Math.min(Math.max(tc, 1), 6) - 1;
    return this.s.ramp[i];
  }

  betOptions() {
    const set = new Set(this.s.ramp);
    if (this.s.wongOut) set.add(0);
    return [...set].sort((a, b) => a - b);
  }

  private betQ(): BetQ {
    let tc: number;
    let rc: number | undefined;
    let decksLeft: number | undefined;
    const hidden = this.training && this.s.train.count;
    if (this.training) {
      tc = this.liveTc();
    } else if (this.s.betShowRc && this.balanced) {
      const step = this.s.deckStep;
      const steps = Math.max(1, Math.round(this.s.decks / step));
      decksLeft = randInt(1, steps) * step;
      rc = randInt(Math.round(-3 * decksLeft), Math.round(8 * decksLeft));
      tc = roundTc(rc / decksLeft, this.s.rounding);
    } else {
      tc = randInt(-3, 8);
    }
    const ramp = this.betFor(tc);
    // In bankroll mode you can't bet more than you have. Keeping a double in reserve means the bet
    // must leave at least the same amount behind (bet ≤ half the bankroll); if even one unit can't
    // do that, fall back to whatever you can afford.
    const reserve = Math.floor(this.budget / 2);
    const afford = this.s.keepDoubleReserve && reserve >= 1 ? reserve : this.budget;
    const units = ramp === 0 ? 0 : Math.min(ramp, Math.max(1, afford));
    const capped = units < ramp;
    return {
      id: ++qid,
      kind: "bet",
      category: "bet",
      tc,
      rc,
      decksLeft,
      hidden,
      options: this.betOptions(),
      answer: units,
      explain: `TC ${fmtSigned(tc)} → ${units === 0 ? "Sit out" : `${units} unit${units > 1 ? "s" : ""} ($${units * this.s.unit})`}${
        capped ? `, capped from ${ramp} by your bankroll${this.s.keepDoubleReserve ? " (keeping enough to double)" : ""}` : ""
      }`,
    };
  }

  // ---------- Counting ----------

  private countQ(): NumberQ {
    const n = this.s.flashCards;
    const continuous = this.s.countContinuous || this.live;
    if (continuous) {
      this.shuffleIfNeeded(n);
      const flash = Array.from({ length: n }, () => this.dealFromShoe());
      const askTc = this.s.askTcAfterCount && this.balanced;
      const dl = this.decksLeft();
      const tc = roundTc(this.rc / dl, this.s.rounding);
      return {
        id: ++qid,
        kind: "number",
        category: "count",
        flash,
        prompt: "Running count?",
        answer: this.rc,
        second: askTc ? { prompt: "True count?", sub: `${decksLeftLabel(dl)}`, answer: tc } : undefined,
        explain: `Running count ${fmtSigned(this.rc)}${askTc ? `, TC ${fmtSigned(tc)} (${fmtSigned(this.rc)} ÷ ${fmtDecks(dl)})` : ""}`,
      };
    }
    const tmp = new Shoe(1, 1);
    const flash = Array.from({ length: n }, () => tmp.draw() ?? cardOfValue(randInt(1, 10)));
    const net = flash.reduce((a, c) => a + tag(c, this.s.system), 0);
    return {
      id: ++qid,
      kind: "number",
      category: "count",
      flash,
      prompt: "Net count of those cards?",
      answer: net,
      explain: `Net count ${fmtSigned(net)}`,
    };
  }

  private countCheck(): NumberQ {
    return {
      id: ++qid,
      kind: "number",
      category: "countcheck",
      flash: [],
      prompt: "Count check — running count?",
      sub: `${this.shoe.total - this.shoe.remaining} cards dealt`,
      answer: this.rc,
      explain: `Running count ${fmtSigned(this.rc)}`,
    };
  }

  /** Discard tray: how many decks are left, judged from the tray's height alone. */
  private trayQ(): NumberQ {
    const total = this.s.decks * 52;
    const step = this.s.deckStep;
    // Somewhere between a few rounds in and the cut card.
    const played = randInt(Math.round(total * 0.08), Math.round(total * 0.85));
    const exact = (total - played) / 52;
    const answer = estimateDecks(total - played, step);
    return {
      id: ++qid,
      kind: "number",
      category: "decks",
      flash: [],
      prompt: "Decks left?",
      sub: `${this.s.decks}-deck shoe · nearest ${fmtDecks(step)}`,
      answer,
      tolerance: step,
      tray: { played, total },
      explain: `${played} cards in the tray, ${total - played} left = ${exact.toFixed(2)} decks → ${fmtDecks(answer)}`,
    };
  }

  /** EV duel: which of two spots is worth more, each played perfectly? */
  private duelQ(): DuelQ {
    const r = this.rules;
    for (let tries = 0; ; tries++) {
      const x = duelSpot(r);
      const y = duelSpot(r);
      const gap = Math.abs(x.ev - y.ev);
      // Not a coin flip, not a giveaway; widen the window if we're unlucky.
      if (gap < 0.02 || (gap > 0.35 && tries < 50)) continue;
      const answer = x.ev > y.ev ? 0 : 1;
      return {
        id: ++qid,
        kind: "duel",
        category: "duel",
        spots: [x, y],
        answer,
        explain: `${spotLabel(x)}: ${ACTION_LABEL[x.play]} ${fmtEv(x.ev)} · ${spotLabel(y)}: ${ACTION_LABEL[y.play]} ${fmtEv(y.ev)}`,
      };
    }
  }

  private trueCountQ(): NumberQ {
    const step = this.s.deckStep;
    const steps = Math.max(1, Math.round(this.s.decks / step));
    const dl = randInt(1, steps) * step;
    const rc = randInt(Math.round(-4 * Math.max(dl, 1)), Math.round(7 * Math.max(dl, 1)));
    const tc = roundTc(rc / dl, this.s.rounding);
    return {
      id: ++qid,
      kind: "number",
      category: "truecount",
      flash: [],
      prompt: `RC ${fmtSigned(rc)} with ${decksLeftLabel(dl)}`,
      sub: "True count?",
      answer: tc,
      explain: `${fmtSigned(rc)} ÷ ${fmtDecks(dl)} = ${(rc / dl).toFixed(2)} → ${fmtSigned(tc)} (${this.s.rounding})`,
    };
  }
}

// ---------- minigames ----------

/** A random two-card spot (no naturals) with its best play and EV at a neutral count. */
function duelSpot(r: Rules): DuelSpot {
  for (;;) {
    const a = pickWeightedValue();
    const b = pickWeightedValue();
    if ((a === 1 && b === 10) || (a === 10 && b === 1)) continue;
    const hand = [cardOfValue(a), cardOfValue(b)];
    const dealer = cardOfValue(pickWeightedValue());
    const up = upValue(dealer);
    const evs = evsFor(hand, up, r, 0);
    const play = bestPlay(hand, up, r, 0);
    const ev = evs[play];
    if (ev === undefined) continue;
    return { hand, dealer, play, ev };
  }
}

export function fmtEv(ev: number) {
  const s = Math.abs(ev).toFixed(3);
  return ev > 0.0005 ? `+${s}u` : ev < -0.0005 ? `−${s}u` : `${s}u`;
}

function spotLabel(x: DuelSpot) {
  return `${handLabel(x.hand)} vs ${upLabel(upValue(x.dealer))}`;
}

// ---------- helpers ----------

/** Random card value 1..10 with natural frequencies (tens 4/13). */
function pickWeightedValue(): number {
  const r = randInt(0, 12);
  return r >= 9 ? 10 : r + 1;
}

export function twoCardHard(t: number): number[] {
  const opts: [number, number][] = [];
  for (let a = 2; a <= 10; a++) {
    const b = t - a;
    if (b >= 2 && b <= 10 && a !== b) opts.push([a, b]);
  }
  if (!opts.length) return [t - 2, 2];
  return pick(opts);
}

function allowedActions(hand: Card[], r: Rules, limits?: PlayLimits): Action[] {
  const a = allowedFor(hand, r);
  if (limits?.noDouble) a.canDouble = false;
  if (limits?.noSplit) a.canSplit = false;
  const out: Action[] = ["H", "S"];
  if (a.canDouble) out.push("D");
  if (a.canSplit) out.push("P");
  if (a.canSurrender) out.push("R");
  return out;
}

export function fmtSigned(n: number) {
  const s = Number.isInteger(n) ? String(n) : n.toFixed(1);
  return n > 0 ? `+${s}` : s;
}

export function decksLeftLabel(d: number) {
  return `${fmtDecks(d)} deck${d === 1 ? "" : "s"} left`;
}

export function fmtDecks(d: number) {
  return Number.isInteger(d) ? String(d) : d.toFixed(2).replace(/0$/, "");
}

export function checkAnswer(q: Question, a: Answer): boolean {
  switch (q.kind) {
    case "play":
      return a === q.answer || !!q.close?.some((c) => c.a === a);
    case "insurance":
      return a === q.answer;
    case "bet":
      return a === q.answer;
    case "duel":
      return a === q.answer;
    case "number": {
      const [x, y] = Array.isArray(a) ? a : [a as number, undefined];
      const ok1 = Math.abs(x - q.answer) < 1e-6 || (q.tray !== undefined && q.tolerance !== undefined && Math.abs(x - (q.tray.total - q.tray.played) / 52) <= q.tolerance + 1e-6);
      const ok2 = !q.second || (y !== undefined && Math.abs(y - q.second.answer) < 1e-6);
      return ok1 && ok2;
    }
  }
}

