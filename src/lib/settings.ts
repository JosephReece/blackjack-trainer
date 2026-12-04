import type { Rounding, SystemId } from "./counting";
import type { MistakeRecord } from "./review";
import type { DoubleOn, Rules } from "./strategy";
import type { BackPattern, CardBack, CardFace, Felt } from "./palette";

export type HandType = "hard" | "soft" | "pairs";

/** A session is either table training (play real hands) or a single focused exercise. */
export type SessionType = "training" | "exercise";
export type TrainAspect = "strategy" | "deviations" | "count" | "bet";
export type ExerciseId = "flash" | "truecount" | "deviations" | "bet" | "strategy";

export const TRAIN_ASPECTS: { id: TrainAspect; label: string; usesHands: boolean }[] = [
  { id: "strategy", label: "Basic strategy", usesHands: true },
  { id: "deviations", label: "Deviations", usesHands: true },
  { id: "count", label: "Count tracking", usesHands: false },
  { id: "bet", label: "Bet spread", usesHands: false },
];

export const EXERCISES: { id: ExerciseId; label: string; blurb: string; usesHands: boolean }[] = [
  { id: "flash", label: "Card flash", blurb: "Cards flash past at speed, then enter the running count.", usesHands: false },
  { id: "truecount", label: "True count", blurb: "Convert a running count and decks left into a true count.", usesHands: false },
  { id: "deviations", label: "Deviations", blurb: "Index plays at a given true count.", usesHands: true },
  { id: "bet", label: "Bet spread", blurb: "Pick the bet for a true count from your ramp.", usesHands: false },
  { id: "strategy", label: "Flashcards", blurb: "Rapid-fire basic strategy spots with no hand played out.", usesHands: true },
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
};

export type ScoreMode = "points" | "bankroll";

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
  doubleOn: DoubleOn;
  penetration: number;
  /** last house-rules preset picked (several casinos share the same rules) */
  presetId?: string;

  // Basic strategy
  skipTrivial: boolean;
  multiCard: boolean;

  // Deviations
  i18: boolean;
  fab4: boolean;
  insurance: boolean;
  tcSpread: number;

  // Counting
  system: SystemId;
  rounding: Rounding;
  deckStep: number;
  flashCards: number;
  flashSpeed: number;
  flashGroup: number;
  countContinuous: boolean;
  askTcAfterCount: boolean;
  otherCards: number;
  countCheckEvery: number;

  // Bet spread
  unit: number;
  ramp: number[]; // units for TC ≤1, 2, 3, 4, 5, ≥6
  wongOut: boolean;
  wongOutBelow: number;
  betShowRc: boolean;

  // Scoring
  scoreMode: ScoreMode;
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
  cardSize: "sm" | "md" | "lg";
  fourColor: boolean;

  // Sound & animation
  sound: boolean;
  volume: number; // 0–100
  animations: "off" | "fast" | "normal";

  // Table & cards
  felt: Felt;
  cardBack: CardBack;
  backPattern: BackPattern;
  cardFace: CardFace;
  zenHud: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  v: 4,
  sessionType: "training",
  train: { strategy: true, deviations: false, count: false, bet: false },
  exercise: "flash",
  hands: { hard: true, soft: true, pairs: true },

  decks: 6,
  h17: false,
  das: true,
  surrender: false,
  enhc: true,
  doubleOn: "any",
  penetration: 0.75,
  presetId: "grosvenor",

  skipTrivial: true,
  multiCard: false,

  i18: true,
  fab4: true,
  insurance: true,
  tcSpread: 3,

  system: "hilo",
  rounding: "floor",
  deckStep: 0.5,
  flashCards: 12,
  flashSpeed: 700,
  flashGroup: 1,
  countContinuous: true,
  askTcAfterCount: false,
  otherCards: 0,
  countCheckEvery: 5,

  unit: 5,
  ramp: [1, 2, 4, 6, 8, 12],
  wongOut: false,
  wongOutBelow: -1,
  betShowRc: false,

  scoreMode: "points",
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
  cardSize: "md",
  fourColor: false,

  sound: true,
  volume: 60,
  animations: "normal",

  felt: "green",
  cardBack: "red",
  backPattern: "stripes",
  cardFace: "classic",
  zenHud: false,
};

export function rulesOf(s: Settings): Rules {
  return { decks: s.decks, h17: s.h17, das: s.das, surrender: s.surrender, enhc: s.enhc, doubleOn: s.doubleOn };
}

type RuleFields = Pick<Settings, "decks" | "h17" | "das" | "surrender" | "enhc" | "doubleOn" | "penetration">;

export interface RulePreset {
  id: string;
  name: string;
  /** where the rules apply */
  region: string;
  blurb: string;
  /** where the rules come from / how sure we are */
  note: string;
  rules: RuleFields;
}

/**
 * UK casino rule sets. Published venue rules are sparse, so each preset notes where its
 * rules come from. Common UK ground: no hole card (the dealer's blackjack takes doubles
 * and splits), dealer stands on all 17s, double after split, no surrender.
 */
const UK = { h17: false, surrender: false, enhc: true, das: true, penetration: 0.75 } as const;

export const PRESETS: RulePreset[] = [
  {
    id: "grosvenor",
    name: "Grosvenor",
    region: "Regional venues, e.g. Coventry",
    blurb: "6-deck shoe, double on any two cards",
    note: "Grosvenor says the soft 17 rule can vary by table.",
    rules: { ...UK, decks: 6, doubleOn: "any" },
  },  {
    id: "uk",
    name: "UK typical",
    region: "Most UK casinos",
    blurb: "6 decks, double on any two cards",
    note: "The common UK game described by most guides.",
    rules: { ...UK, decks: 6, doubleOn: "any" },
  },
  {
    id: "hippodrome",
    name: "Hippodrome",
    region: "London, Leicester Square",
    blurb: "6 decks, double on any two cards",
    note: "Published rules: dealer stands on 17, double on any two. Deck count from a third-party guide.",
    rules: { ...UK, decks: 6, doubleOn: "any" },
  },
  {
    id: "aspers",
    name: "Aspers",
    region: "Stratford, London",
    blurb: "6 decks, double on any two cards",
    note: "From third-party guides to Aspers Stratford; not confirmed by Aspers.",
    rules: { ...UK, decks: 6, doubleOn: "any" },
  },

  {
    id: "genting",
    name: "Genting",
    region: "Regional venues, e.g. Stockport",
    blurb: "6 decks, dealer stands on soft 17",
    note: "Stockport confirms the dealer stands on soft 17. Deck count and doubling are assumed UK typical.",
    rules: { ...UK, decks: 6, doubleOn: "any" },
  },
  {
    id: "uk-911",
    name: "UK 9 to 11 tables",
    region: "Some UK tables",
    blurb: "6 decks, double on 9 to 11 only",
    note: "Some UK games restrict doubling to hard 9, 10 and 11.",
    rules: { ...UK, decks: 6, doubleOn: "9-11" },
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

/** Short labels describing the table rules, shown as tags. */
export function ruleTags(s: Pick<Settings, "decks" | "h17" | "das" | "surrender" | "enhc" | "doubleOn">): string[] {
  const t = [`${s.decks} deck${s.decks > 1 ? "s" : ""}`, s.h17 ? "H17" : "S17", s.das ? "DAS" : "No DAS", s.surrender ? "Surrender" : "No surrender"];
  if (s.enhc) t.push("No hole card");
  if (s.doubleOn !== "any") t.push(`Double ${s.doubleOn.replace("-", " to ")}`);
  return t;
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
    delete s.drills;
    delete s.exercises;
    delete s.countDuringPlay;
    return {
      ...DEFAULT_SETTINGS,
      ...s,
      train: { ...DEFAULT_SETTINGS.train, ...s.train },
      hands: { ...DEFAULT_SETTINGS.hands, ...s.hands },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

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
