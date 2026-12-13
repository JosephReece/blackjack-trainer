import type { Rounding, SystemId } from "./counting";
import type { MistakeRecord } from "./review";
import type { BjPays, DoubleOn, Rules } from "./strategy";
import type { BackPattern, CardBack, CardFace, Felt, PlayColors } from "./palette";

export type HandType = "hard" | "soft" | "pairs";

/** A session is either table training (play real hands) or a single focused exercise. */
export type SessionType = "training" | "exercise";
export type TrainAspect = "strategy" | "deviations" | "count" | "bet";
export type ExerciseId = "flash" | "truecount" | "decks" | "add";

export const TRAIN_ASPECTS: { id: TrainAspect; label: string; usesHands: boolean }[] = [
  { id: "strategy", label: "Basic strategy", usesHands: true },
  { id: "deviations", label: "Deviations", usesHands: true },
  { id: "count", label: "Count tracking", usesHands: false },
  { id: "bet", label: "Bet spread", usesHands: false },
];

/** Drills are only for skills training can't practise on its own (strategy, deviations and bets live there). */
export const EXERCISES: { id: ExerciseId; label: string }[] = [
  { id: "flash", label: "Card flash" },
  { id: "truecount", label: "True count" },
  { id: "decks", label: "Discard tray" },
  { id: "add", label: "Quick add" },
];

export const HAND_TYPES: { id: HandType; label: string }[] = [
  { id: "hard", label: "Hard" },
  { id: "soft", label: "Soft" },
  { id: "pairs", label: "Pairs" },
];

export const HAND_LABEL = Object.fromEntries(HAND_TYPES.map((d) => [d.id, d.label])) as Record<HandType, string>;

/** Labels for stats categories (also covers ids saved by older versions). */
export const CATEGORY_LABEL: Record<string, string> = {
  ...HAND_LABEL,
  play: "Basic strategy",
  deviations: "Deviations",
  bet: "Bet spread",
  count: "Running count",
  truecount: "True count",
  insurance: "Insurance",
  countcheck: "Count check",
  decks: "Discard tray",
  add: "Quick add",
  duel: "EV duel",
};

export type ScoreMode = "points" | "bankroll";

/** splitHands for a table with no limit on resplitting. A number rather than Infinity, which JSON can't store. */
export const ANY_SPLITS = 99;

export interface Settings {
  /** settings format version, for one-off migrations */
  v?: number;
  sessionType: SessionType;
  train: Record<TrainAspect, boolean>;
  exercise: ExerciseId;
  hands: Record<HandType, boolean>;

  // Table rules
  decks: number;
  h17: boolean;
  das: boolean;
  surrender: boolean;
  enhc: boolean;
  /** with no hole card: a dealer blackjack only takes original bets */
  obo: boolean;
  doubleOn: DoubleOn;
  bjPays: BjPays;
  /** most hands one pair can become (2 = no resplitting, ANY_SPLITS = no limit) */
  splitHands: number;
  resplitAces: boolean;
  hitSplitAces: boolean;
  penetration: number;
  /** last house-rules preset picked (several casinos share the same rules) */
  presetId?: string;

  // Basic strategy
  skipTrivial: boolean;
  /** plays within this much EV of the best one, in units of your bet, also count as correct */
  leewayU: number;
  multiCard: boolean;

  // Deviations (index plays are worked out from EV for the table rules)
  insurance: boolean;
  /** only index plays whose index is in this range are practised and marked */
  devMin: number;
  devMax: number;

  // Counting
  system: SystemId;
  rounding: Rounding;
  deckStep: number;
  /** shoe size in drills, kept apart from the house rules */
  drillDecks: number;
  flashCards: number;
  flashSpeed: number;
  flashGroup: number;
  /** quick add: the fewest and most cards in a hand, and how long it shows (ms) when there's no time limit */
  addFewest: number;
  addCards: number;
  addTime: number;
  countContinuous: boolean;
  askTcAfterCount: boolean;
  otherCards: number;
  countCheckEvery: number;

  // Bet spread
  unit: number;
  ramp: number[]; // units for TC ≤1, 2, 3, 4, 5, ≥6
  wongOut: boolean;
  wongOutBelow: number;
  /** last betting strategy preset picked */
  betPreset?: string;
  /** extra seconds on the per-decision limit when placing a bet */
  betLeeway: number;
  /** bankroll mode: cap bets at half the bankroll so a double or split is always covered */
  keepDoubleReserve: boolean;

  // Scoring
  scoreMode: ScoreMode;
  /** training: "natural" deals every round off the top; "targeted" builds decision hands to order */
  dealing: "natural" | "targeted";
  /** decide every hit and split hand, not just the first decision */
  playThrough: boolean;
  bankroll: number;

  // Timer
  decisionLimit: number; // seconds, 0 = off
  sessionMode: "endless" | "timed" | "questions";
  sessionMinutes: number;
  sessionQuestions: number;
  showClock: boolean;

  // Feedback & display
  autoAdvanceMs: number;
  pauseOnMistake: boolean;
  showExplanations: boolean;
  keyHints: boolean;
  /** size of the whole interface, 1 = normal (cards always size themselves to the window) */
  uiScale: number;
  fourColor: boolean;

  // Sound & animation
  sound: boolean;
  volume: number; // 0–100
  /** the small noises of things moving on the table */
  ambience: boolean;
  music: boolean;
  musicVolume: number; // 0–100
  /** everything silenced for now, leaving the switches above as they were */
  muted: boolean;
  animations: "off" | "fast" | "normal";

  // Table & cards
  felt: Felt;
  cardBack: CardBack;
  backPattern: BackPattern;
  cardFace: CardFace;
  /** colours of the strategy charts and play buttons */
  playColors: PlayColors;
  zenHud: boolean;

  /** say when there's a newer version to download (desktop only) */
  updates: boolean;

  // Developer tools
  /** graphs of how smoothly the app is drawing */
  frameGraph: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  v: 7,
  sessionType: "training",
  train: { strategy: true, deviations: false, count: false, bet: false },
  exercise: "flash",
  hands: { hard: true, soft: true, pairs: true },

  decks: 6,
  h17: false,
  das: true,
  surrender: false,
  enhc: true,
  obo: false,
  doubleOn: "any",
  bjPays: "3:2",
  splitHands: ANY_SPLITS,
  resplitAces: true,
  hitSplitAces: true,
  penetration: 0.75,
  presetId: "grosvenor",

  skipTrivial: false,
  leewayU: 0.005,
  multiCard: false,

  insurance: true,
  devMin: -1,
  devMax: 5,

  system: "hilo",
  rounding: "round",
  deckStep: 0.5,
  drillDecks: 6,
  flashCards: 12,
  flashSpeed: 700,
  flashGroup: 1,
  addFewest: 2,
  addCards: 4,
  addTime: 2000,
  countContinuous: true,
  askTcAfterCount: false,
  otherCards: 0,
  countCheckEvery: 5,

  unit: 5,
  ramp: [1, 2, 4, 6, 8, 12],
  wongOut: false,
  wongOutBelow: -1,
  betPreset: "aggressive",
  betLeeway: 3,
  keepDoubleReserve: false,

  scoreMode: "points",
  dealing: "targeted",
  playThrough: false,
  bankroll: 200,

  decisionLimit: 0,
  sessionMode: "endless",
  sessionMinutes: 5,
  sessionQuestions: 50,
  showClock: true,

  autoAdvanceMs: 600,
  pauseOnMistake: true,
  showExplanations: true,
  keyHints: true,
  uiScale: 1,
  fourColor: false,

  sound: true,
  volume: 60,
  ambience: true,
  music: true,
  musicVolume: 50,
  muted: false,
  animations: "normal",

  felt: "green",
  cardBack: "red",
  backPattern: "stripes",
  cardFace: "classic",
  playColors: "classic",
  zenHud: false,

  updates: true,

  frameGraph: false,
};

/** How this session is scored. Drills are always for points; the choice is kept for training. */
export const scoringOf = (s: Settings): ScoreMode => (s.sessionType === "exercise" ? "points" : s.scoreMode);

/** Decks in the shoe being dealt from. */
export const decksOf = (s: Settings) => (s.sessionType === "exercise" ? s.drillDecks : s.decks);

export function rulesOf(s: Settings): Rules {
  return {
    decks: s.decks,
    h17: s.h17,
    das: s.das,
    surrender: s.surrender,
    enhc: s.enhc,
    obo: s.obo,
    doubleOn: s.doubleOn,
    bjPays: s.bjPays,
    splitHands: s.splitHands,
    resplitAces: s.resplitAces,
    hitSplitAces: s.hitSplitAces,
  };
}

export type RuleFields = Pick<
  Settings,
  "decks" | "h17" | "das" | "surrender" | "enhc" | "obo" | "doubleOn" | "bjPays" | "splitHands" | "resplitAces" | "hitSplitAces" | "penetration"
>;

export interface RulePreset {
  id: string;
  name: string;
  /** where the rules apply */
  region: string;
  blurb: string;
  rules: RuleFields;
  /** shown on the home screen without expanding "More" */
  main?: boolean;
}

/**
 * Rule sets that actually play differently. UK venues publish little, and the ones we found
 * (Grosvenor, Hippodrome, Aspers, Genting) all describe the same game, so they share one preset. Any pair can be resplit
 * as often as it comes, aces included.
 */
const UK: RuleFields = {
  decks: 6,
  h17: false,
  das: true,
  surrender: false,
  enhc: true,
  obo: false,
  doubleOn: "any",
  bjPays: "3:2",
  splitHands: ANY_SPLITS,
  resplitAces: true,
  hitSplitAces: true,
  penetration: 0.75,
};
const VEGAS: RuleFields = { ...UK, enhc: false, surrender: true, splitHands: 4, resplitAces: false, hitSplitAces: false };

const UK_PRESETS = ["grosvenor", "uk-surrender", "uk-h17", "uk-911"];

export const PRESETS: RulePreset[] = [
  {
    id: "grosvenor",
    name: "UK standard",
    region: "Grosvenor, Hippodrome, Aspers, Genting and most UK tables",
    blurb: "6 decks, dealer stands on soft 17, no hole card, double any two, resplit any pair, hit and double split aces",
    rules: UK,
    main: true,
  },
  {
    id: "uk-surrender",
    name: "UK surrender",
    region: "UK tables that offer surrender",
    blurb: "UK standard, plus surrender (no hole card, so a dealer blackjack still takes the whole bet)",
    rules: { ...UK, surrender: true },
    main: true,
  },
  {
    id: "uk-h17",
    name: "UK hits soft 17",
    region: "Some UK tables",
    blurb: "UK standard, but the dealer hits soft 17",
    rules: { ...UK, h17: true },
  },
  {
    id: "uk-911",
    name: "UK 9 to 11 doubles",
    region: "Some UK tables",
    blurb: "UK standard, but double on hard 9, 10 and 11 only",
    rules: { ...UK, doubleOn: "9-11" },
  },
  {
    id: "vegas-s17",
    name: "Vegas S17",
    region: "Higher-limit Las Vegas shoe games",
    blurb: "6 decks, dealer peeks and stands on soft 17, surrender, resplit aces",
    rules: { ...VEGAS, resplitAces: true },
    main: true,
  },
  {
    id: "vegas-h17",
    name: "Vegas H17",
    region: "Most Las Vegas shoe games",
    blurb: "6 decks, dealer peeks and hits soft 17, surrender",
    rules: { ...VEGAS, h17: true },
    main: true,
  },
  {
    id: "atlantic-city",
    name: "Atlantic City",
    region: "Atlantic City",
    blurb: "8 decks, dealer peeks and stands on soft 17, surrender",
    rules: { ...VEGAS, decks: 8 },
  },
  {
    id: "six-five",
    name: "6:5 blackjack",
    region: "Low-limit tables",
    blurb: "Vegas H17 without surrender, and blackjack pays only 6:5",
    rules: { ...VEGAS, h17: true, surrender: false, bjPays: "6:5" },
  },
  {
    id: "best",
    name: "Lowest edge",
    region: "Every player-friendly option here at once",
    blurb: "1 deck, peek, stands on soft 17, surrender, resplit, hit and double aces",
    rules: { ...VEGAS, decks: 1, resplitAces: true, hitSplitAces: true },
  },
  {
    id: "worst",
    name: "Highest edge",
    region: "Every house-friendly option here at once",
    blurb: "8 decks, hits soft 17, no hole card, double 10–11 only, no DAS, split once, 6:5",
    rules: { ...UK, decks: 8, h17: true, das: false, doubleOn: "10-11", bjPays: "6:5", splitHands: 2, resplitAces: false, hitSplitAces: false },
  },
];

const fits = (p: RulePreset, s: Settings) =>
  (Object.keys(p.rules) as (keyof RuleFields)[]).filter((k) => k !== "penetration").every((k) => p.rules[k] === s[k]);

/** The chosen preset if the rules still match it, otherwise the first preset that matches. */
export function matchPreset(s: Settings): RulePreset | undefined {
  const chosen = PRESETS.find((p) => p.id === s.presetId);
  if (chosen && fits(chosen, s)) return chosen;
  return PRESETS.find((p) => fits(p, s));
}

/**
 * Approximate house edge (%) for perfect basic strategy, built from published rule effects
 * against a 6-deck, S17, DAS, peek, 3:2 game with resplits to 4 (0.42%). Deck counts and hitting
 * split aces are calibrated to the trainer's own play (multi-deck charts, simulated), so this is
 * the edge you face here rather than with deck-specific strategy. Good to about ±0.1%.
 */
export function houseEdge(r: Omit<RuleFields, "penetration">): number {
  let e = 0.42;
  e += ({ 1: -0.36, 2: -0.15, 4: -0.04, 6: 0, 8: 0.02 } as Record<number, number>)[r.decks] ?? 0;
  if (r.h17) e += 0.22;
  if (!r.das) e += 0.14;
  // With no hole card a dealer blackjack still takes a surrendered bet, so it saves far less (simulated).
  if (r.surrender) e -= r.enhc ? 0.03 : r.h17 ? 0.09 : 0.08;
  if (r.enhc && !r.obo) e += 0.11;
  if (r.doubleOn === "9-11") e += 0.09;
  if (r.doubleOn === "10-11") e += 0.18;
  // Resplitting beyond four hands is too rare to change it.
  if (r.splitHands <= 2) e += 0.05;
  else if (r.splitHands === 3) e += 0.01;
  if (r.resplitAces && r.splitHands > 2) e -= 0.08;
  if (r.hitSplitAces) e -= 0.08;
  if (r.bjPays === "6:5") e += 1.39;
  return e;
}

export const fmtEdge = (e: number) => (e < 0 ? `−${Math.abs(e).toFixed(2)}% (player ahead)` : `${e.toFixed(2)}%`);

/** Short labels describing the table rules, shown as tags. */
export function ruleTags(s: Omit<RuleFields, "penetration">): string[] {
  const t = [`${s.decks} deck${s.decks > 1 ? "s" : ""}`, s.h17 ? "H17" : "S17", s.das ? "DAS" : "No DAS", s.surrender ? "Surrender" : "No surrender"];
  if (s.enhc) t.push(s.obo ? "No hole card, original bets only" : "No hole card");
  if (s.bjPays === "6:5") t.push("Blackjack 6:5");
  if (s.splitHands >= ANY_SPLITS) t.push("Resplit any number");
  else if (s.splitHands > 2) t.push(`Resplit to ${s.splitHands}`);
  if (s.resplitAces && s.splitHands > 2) t.push("Resplit aces");
  if (s.hitSplitAces) t.push(s.das ? "Hit and double split aces" : "Hit split aces");
  if (s.doubleOn !== "any") t.push(`Double ${s.doubleOn.replace("-", " to ")}`);
  return t;
}

// ---------------------------------------------------------------------------
// Betting strategies: a ramp (units at TC ≤1, 2, 3, 4, 5, 6+) plus optional wonging.

type BetFields = Pick<Settings, "ramp" | "wongOut" | "wongOutBelow">;

export interface BetPreset {
  id: string;
  name: string;
  blurb: string;
  bet: BetFields;
}

export const BET_PRESETS: BetPreset[] = [
  { id: "flat", name: "Flat", blurb: "One unit every hand, whatever the count", bet: { ramp: [1, 1, 1, 1, 1, 1], wongOut: false, wongOutBelow: -1 } },
  { id: "cautious", name: "Cautious 1–4", blurb: "A gentle ramp with low variance", bet: { ramp: [1, 2, 2, 3, 4, 4], wongOut: false, wongOutBelow: -1 } },
  { id: "standard", name: "Standard 1–8", blurb: "A typical shoe-game spread", bet: { ramp: [1, 2, 4, 6, 8, 8], wongOut: false, wongOutBelow: -1 } },
  { id: "aggressive", name: "Aggressive 1–12", blurb: "Bets up hard at high counts", bet: { ramp: [1, 2, 4, 6, 8, 12], wongOut: false, wongOutBelow: -1 } },
  { id: "wong", name: "Wong in and out", blurb: "Sit out below TC 0, then 1–12", bet: { ramp: [1, 2, 4, 6, 8, 12], wongOut: true, wongOutBelow: 0 } },
];

const betFits = (p: BetPreset, s: Settings) =>
  p.bet.wongOut === s.wongOut && (!s.wongOut || p.bet.wongOutBelow === s.wongOutBelow) && p.bet.ramp.every((u, i) => u === s.ramp[i]);

/** The chosen betting preset if the settings still match it, otherwise the first that matches. */
export function matchBetPreset(s: Settings): BetPreset | undefined {
  const chosen = BET_PRESETS.find((p) => p.id === s.betPreset);
  if (chosen && betFits(chosen, s)) return chosen;
  return BET_PRESETS.find((p) => betFits(p, s));
}

/** Chip denominations in dollars for a unit size: standard casino values that are whole units. */
export function chipValues(unit: number): number[] {
  const casino = [1, 5, 25, 100, 500, 1000, 5000].filter((d) => d >= unit && d % unit === 0).slice(0, 4);
  return casino.length >= 2 ? casino : [unit, unit * 5, unit * 25, unit * 100];
}

const KEY = "bjt.settings.v1";
const HISTORY_KEY = "bjt.history.v1";

export function loadSettings(): Settings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const s = JSON.parse(raw);
    // Older versions: a "drills" list, then an "exercises" list, both mixed into one session.
    if (s.drills && !s.exercises) {
      const d = s.drills;
      if (d.hard || d.soft || d.pairs) s.hands = { hard: !!d.hard, soft: !!d.soft, pairs: !!d.pairs };
      s.exercises = { play: true, deviations: !!d.deviations, bet: !!d.bet };
    }
    if (s.exercises && !s.train) {
      const e = s.exercises;
      s.train = { strategy: !!e.play, deviations: !!e.deviations, count: !!s.countDuringPlay, bet: !!e.bet };
      if (!Object.values(s.train).some(Boolean)) s.train.strategy = true;
    }
    // Play money moved from $25 to $5 units.
    if (!s.v || s.v < 2) {
      if (s.unit === 25) s.unit = 5;
      s.v = 2;
    }
    // ...and the bankroll choices scaled down with it (same number of units).
    if (s.v < 3) {
      const scaled: Record<number, number> = { 500: 100, 1000: 200, 2500: 500, 5000: 1000 };
      if (s.unit === 5 && scaled[s.bankroll]) s.bankroll = scaled[s.bankroll];
      s.v = 3;
    }
    // Other players' cards are off unless turned back on in Settings.
    if (s.v < 4) {
      s.otherCards = 0;
      s.v = 4;
    }
    // UK tables let you resplit, aces included, and play split aces. Anyone still on a UK preset's old split rules moves with it.
    if (s.v < 7) {
      if (UK_PRESETS.includes(s.presetId) && s.splitHands === 2 && !s.resplitAces) Object.assign(s, { splitHands: ANY_SPLITS, resplitAces: true, hitSplitAces: true });
      s.v = 7;
    }
    // Cards size themselves to the window now, so there's no card size to pick.
    delete s.cardSize;
    s.v = DEFAULT_SETTINGS.v;
    // Flashcards, deviations and bet spread drills were folded into training.
    if (!EXERCISES.some((e) => e.id === s.exercise)) s.exercise = DEFAULT_SETTINGS.exercise;
    delete s.betShowRc;
    delete s.tcSpread;
    delete s.drills;
    delete s.exercises;
    delete s.countDuringPlay;
    return {
      ...DEFAULT_SETTINGS,
      ...s,
      // Drills used to take their shoe from the house rules.
      drillDecks: s.drillDecks ?? s.decks ?? DEFAULT_SETTINGS.drillDecks,
      train: { ...DEFAULT_SETTINGS.train, ...s.train },
      hands: { ...DEFAULT_SETTINGS.hands, ...s.hands },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

/** Quick add's hand sizes, with either end set to `n`. The other end moves along if it has to. */
export const withFewest = (s: Settings, n: number): Settings => ({ ...s, addFewest: n, addCards: Math.max(n, s.addCards) });
export const withMost = (s: Settings, n: number): Settings => ({ ...s, addCards: n, addFewest: Math.min(n, s.addFewest) });

export function saveSettings(s: Settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {}
}

export interface SessionRecord {
  date: number;
  score: number;
  correct: number;
  total: number;
  durationMs: number;
  /** labels of what was practised */
  drills: string[];
  mode?: ScoreMode;
  /** bankroll mode: net result in dollars */
  net?: number;
  /** correct / total per category */
  byCat?: Record<string, { c: number; t: number }>;
  mistakes?: MistakeRecord[];
  /** total EV given up, in betting units */
  evLost?: number;
  /** play/insurance decisions made (for EV-lost rates) */
  decisions?: number;
  avgMs?: number;
  unit?: number;
}

export function loadHistory(): SessionRecord[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
  } catch {
    return [];
  }
}

export function saveHistory(h: SessionRecord[]) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(h.slice(0, 300)));
  } catch {}
}

export function clearHistory() {
  try {
    localStorage.removeItem(HISTORY_KEY);
  } catch {}
}

/** What can be heard, once muting is taken into account. */
export const heard = (s: Settings) => ({ sound: s.sound && !s.muted, music: s.music && !s.muted });

/** Switch one kind of sound. Doing it while muted unmutes that one alone. */
export const switchSound = (s: Settings, kind: "sound" | "music", on: boolean): Settings => ({ ...s, ...heard(s), muted: false, [kind]: on });

/** Mute everything, or bring back what was on before. */
export function toggleMute(s: Settings): Settings {
  const { sound, music } = heard(s);
  if (sound || music) return { ...s, muted: true };
  // With both switched off there's nothing to bring back, so turn both on.
  return { ...s, muted: false, ...(s.sound || s.music ? {} : { sound: true, music: true }) };
}
