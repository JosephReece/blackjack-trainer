"use client";

import { ReactNode, RefObject, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Answer, Category, DuelQ, DuelSpot, Engine, InsuranceQ, NumberQ, Outcome, PlayQ, PlaySteps, Question, checkAnswer, decksLeftLabel, fmtDecks, fmtEv, fmtSigned } from "@/lib/engine";
import { SoundName, sfx } from "@/lib/sound";
import { SYSTEMS } from "@/lib/counting";
import type { SystemId } from "@/lib/counting";
import {
  BET_PRESETS,
  CATEGORY_LABEL,
  EXERCISES,
  HAND_TYPES,
  TRAIN_ASPECTS,
  PRESETS,
  SessionRecord,
  Settings,
  chipValues,
  matchBetPreset,
  fmtEdge,
  houseEdge,
  matchPreset,
  ruleTags,
  clearHistory,
  loadHistory,
  loadSettings,
  saveHistory,
  saveSettings,
  DEFAULT_SETTINGS,
} from "@/lib/settings";
import { ACTION_LABEL, Action } from "@/lib/strategy";
import { Card, handTotal } from "@/lib/cards";
import {
  BarChart3,
  Check,
  ChevronDown,
  CornerDownLeft,
  Flag,
  Pause,
  Play,
  RotateCcw,
  Settings as SettingsIcon,
  TableProperties,
  Timer,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { ACTION_ACCENT, feltVars } from "@/lib/palette";
import { MistakeRecord, assessMistake, fmtUnits } from "@/lib/review";
import { StatsView } from "./StatsView";
import { ChartsPanel } from "./ChartsPanel";
import { CardLookContext, PlayingCard } from "./PlayingCard";
import { BetView, ChipStack, chipsFor } from "./Chips";
import { SettingsPanel } from "./SettingsPanel";
import { ScaleConfirm } from "./ScaleConfirm";
import { Chip, Segmented } from "./controls";

type Status = "home" | "running" | "paused" | "done" | "stats";
type Phase = "flash" | "answer" | "feedback";

interface Stats {
  score: number;
  /** bankroll mode: dollars */
  bank: number;
  /** bankroll mode: current wager in units */
  units: number;
  correct: number;
  total: number;
  streak: number;
  bestStreak: number;
  byCat: Partial<Record<Category, { c: number; t: number }>>;
  mistakes: MistakeRecord[];
  times: number[];
  /** EV given up on wrong decisions, in units */
  evLost: number;
  /** play / insurance decisions */
  decisions: number;
}

const emptyStats = (bank = 0): Stats => ({ score: 0, bank, units: 1, correct: 0, total: 0, streak: 0, bestStreak: 0, byCat: {}, mistakes: [], times: [], evLost: 0, decisions: 0 });

const CAT_LABEL = CATEGORY_LABEL as Record<Category, string>;

const dollars = (n: number) => {
  const a = Math.round(Math.abs(n) * 100) / 100;
  return `$${a.toLocaleString(undefined, { minimumFractionDigits: Number.isInteger(a) ? 0 : 2, maximumFractionDigits: 2 })}`;
};
const fmtMoney = (n: number, signed = false) => {
  const v = dollars(n);
  if (!signed) return n < 0 ? `−${v}` : v;
  return n > 0 ? `+${v}` : n < 0 ? `−${v}` : "$0";
};

/** Gap between cards being dealt, and how long each card takes to land. */
const STAGGER = { off: 0, fast: 90, normal: 170 } as const;
const DEAL_MS = { off: 0, fast: 180, normal: 320 } as const;

const ACTION_KEYS: Record<Action, string> = { H: "H", S: "S", D: "D", P: "P", R: "R" };

const fmtTime = (ms: number) => {
  const t = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
};

function handValueLabel(cards: Card[]) {
  const { total, soft } = handTotal(cards);
  if (total > 21) return `Bust (${total})`;
  return soft && total < 21 ? `soft ${total}` : String(total);
}

function answerLabel(q: Question, a: Answer | null): string {
  if (a === null) return "No answer";
  if (q.kind === "play") return ACTION_LABEL[a as Action];
  if (q.kind === "insurance") return a ? "Insure" : "No insurance";
  if (q.kind === "bet") return a === 0 ? "Sit out" : `${a} units`;
  if (q.kind === "duel") return a === 0 ? "Left spot" : "Right spot";
  if (q.tray) return `${fmtDecks(a as number)} decks`;
  const [x, y] = Array.isArray(a) ? a : [a as number];
  return y === undefined ? fmtSigned(x) : `${fmtSigned(x)} / TC ${fmtSigned(y)}`;
}

function correctLabel(q: Question): string {
  if (q.kind === "play") return ACTION_LABEL[q.answer];
  if (q.kind === "insurance") return q.answer ? "Insure" : "No insurance";
  if (q.kind === "bet") return q.answer === 0 ? "Sit out" : `${q.answer} units`;
  if (q.kind === "duel") return q.answer === 0 ? "Left spot" : "Right spot";
  if (q.tray) return `${fmtDecks(q.answer)} decks`;
  return q.second ? `${fmtSigned(q.answer)} / TC ${fmtSigned(q.second.answer)}` : fmtSigned(q.answer);
}

export default function Trainer() {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);
  const [history, setHistory] = useState<SessionRecord[]>([]);
  const [showSettings, setShowSettings] = useState(false);
  // A UI scale being tried out. It isn't saved until it's confirmed.
  const [trialScale, setTrialScale] = useState<number | null>(null);
  const [showCharts, setShowCharts] = useState(false);
  const [showBetPicker, setShowBetPicker] = useState(false);

  const [status, setStatus] = useState<Status>("home");
  const [phase, setPhase] = useState<Phase>("answer");
  const [q, setQ] = useState<Question | null>(null);
  // Discard tray for the current round (kept through later decisions in the same hand).
  const [discards, setDiscards] = useState<Question["discards"] | null>(null);
  const [stats, setStats] = useState<Stats>(emptyStats);
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    given: string;
    timeout: boolean;
    points: number;
    money?: number;
    outcome?: Outcome;
    /** a dealt-out round with no decision (count-only training) */
    watch?: boolean;
    /** accepted as a close call rather than the best play */
    close?: string;
  } | null>(
    null,
  );
  const [flashIdx, setFlashIdx] = useState(0);
  const [inputs, setInputs] = useState<[string, string]>(["", ""]);
  /** chips (in dollars) placed on the betting circle for the current bet */
  const [placed, setPlaced] = useState<number[]>([]);
  const [elapsed, setElapsed] = useState(0);
  const [decisionLeft, setDecisionLeft] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statsInitial, setStatsInitial] = useState<number | undefined>(undefined);
  const [lastSession, setLastSession] = useState<number | undefined>(undefined);

  const engine = useRef<Engine | null>(null);
  const sessionStart = useRef(0);
  const qStart = useRef(0);
  const pausedAt = useRef(0);
  const endAt = useRef(0);
  const advanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const input1 = useRef<HTMLInputElement>(null);
  const input2 = useRef<HTMLInputElement>(null);
  const nextQuestionRef = useRef<() => void>(() => {});
  const watchRef = useRef<(q: Question) => void>(() => {});
  // Playing a hand through: the hand in progress and its next decision.
  const stepsRef = useRef<PlaySteps | null>(null);
  const pendingRef = useRef<PlayQ | null>(null);
  const statsRef = useRef(stats);
  const tickRef = useRef<() => void>(() => {});

  // ---- persistence ----
  // Loaded after mount so the static export hydrates cleanly.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSettings(loadSettings());
    setHistory(loadHistory());
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (loaded) saveSettings(settings);
    engine.current?.update(settings);
    sfx.configure(settings.sound, settings.volume);
  }, [settings, loaded]);

  const s = settings;
  const bankroll = s.scoreMode === "bankroll";
  const practised = useMemo(() => {
    const hands = HAND_TYPES.filter((h) => s.hands[h.id]).map((h) => h.label);
    if (s.sessionType === "training") {
      const aspects = TRAIN_ASPECTS.filter((a) => s.train[a.id]);
      const usesHands = aspects.some((a) => a.usesHands);
      return ["Training", ...aspects.map((a) => a.label), ...(usesHands ? hands : [])];
    }
    const ex = EXERCISES.find((e) => e.id === s.exercise)!;
    return [ex.label];
  }, [s.sessionType, s.train, s.exercise, s.hands]);
  const startProblem = useMemo(() => new Engine(s).startProblem(), [s]);
  const canStart = startProblem === null;

  // ---- clock ----
  useEffect(() => {
    if (status !== "running") return;
    const id = setInterval(() => tickRef.current(), 100);
    return () => clearInterval(id);
  }, [status]);

  const clearAdvance = () => {
    if (advanceTimer.current) clearTimeout(advanceTimer.current);
    advanceTimer.current = null;
  };

  const sessionLimitMs = s.sessionMode === "timed" ? s.sessionMinutes * 60_000 : 0;
  // Placing chips takes longer than a play decision, so bets get extra time.
  const limitMs = (s.decisionLimit + (q?.kind === "bet" ? s.betLeeway : 0)) * 1000;

  const finish = useCallback(() => {
    clearAdvance();
    const st = statsRef.current;
    const end = performance.now();
    endAt.current = status === "paused" ? pausedAt.current : end;
    setElapsed(endAt.current - sessionStart.current);
    setStatus("done");
    setLastSession(undefined);
    if (st.total > 0) {
      const date = Date.now();
      setLastSession(date);
      const rec: SessionRecord = {
        date,
        score: st.score,
        correct: st.correct,
        total: st.total,
        durationMs: endAt.current - sessionStart.current,
        drills: practised,
        mode: settings.scoreMode,
        net: settings.scoreMode === "bankroll" ? st.bank - settings.bankroll : undefined,
        byCat: st.byCat,
        mistakes: st.mistakes,
        evLost: st.evLost,
        decisions: st.decisions,
        avgMs: st.times.length ? st.times.reduce((x, y) => x + y, 0) / st.times.length : undefined,
        unit: settings.unit,
      };
      setHistory((h) => {
        const next = [rec, ...h];
        saveHistory(next);
        return next;
      });
    }
  }, [practised, settings.scoreMode, settings.bankroll, settings.unit, status]);

  const nextQuestion = useCallback(() => {
    clearAdvance();
    const e = engine.current!;
    try {
      // The engine sizes the correct play/bet from what the player can actually afford.
      e.bank = statsRef.current.bank;
      e.wager = statsRef.current.units;
      const nq = e.next();
      if (nq.shuffled) sfx.play("shuffle");
      setQ(nq);
      setDiscards(nq.discards ?? null);
      setFeedback(null);
      setInputs(["", ""]);
      setPlaced([]);
      if (nq.kind === "play" && nq.watch) {
        watchRef.current(nq);
      } else if (nq.kind === "number" && nq.flash.length) {
        setFlashIdx(0);
        setPhase("flash");
      } else {
        setPhase("answer");
        qStart.current = performance.now();
      }
    } catch (err) {
      setError(String((err as Error).message));
      setStatus("home");
    }
  }, []);

  const start = useCallback(
    (override?: Settings) => {
      const cfg = override ?? settings;
      if (!canStart) {
        setError(startProblem);
        return;
      }
      setError(null);
      engine.current = new Engine(cfg);
      stepsRef.current = null;
      pendingRef.current = null;
      setStats(emptyStats(cfg.bankroll));
    const t = performance.now();
    sessionStart.current = t;
    setElapsed(0);
    setDecisionLeft(null);
      setStatus("running");
      nextQuestion();
    },
    [canStart, startProblem, settings, nextQuestion],
  );

  /** Sessions with betting ask for a betting strategy first. */
  const betsInSession = s.sessionType === "training" && s.train.bet;
  const requestStart = useCallback(() => {
    if (!canStart) {
      setError(startProblem);
      return;
    }
    if (betsInSession) setShowBetPicker(true);
    else start();
  }, [canStart, startProblem, betsInSession, start]);

  const pause = useCallback(() => {
    if (status !== "running") return;
    clearAdvance();
    pausedAt.current = performance.now();
    setStatus("paused");
  }, [status]);

  const resume = useCallback(() => {
    if (status !== "paused") return;
    const d = performance.now() - pausedAt.current;
    sessionStart.current += d;
    qStart.current += d;
    setStatus("running");
    if (phase === "feedback") nextQuestionRef.current();
  }, [status, phase]);

  const advance = useCallback(() => {
    // Mid-hand: the next decision in the same hand comes before anything else.
    const pending = pendingRef.current;
    if (pending) {
      pendingRef.current = null;
      clearAdvance();
      setQ(pending);
      setFeedback(null);
      setPhase("answer");
      qStart.current = performance.now();
      return;
    }
    const st = statsRef.current;
    if ((s.sessionMode === "questions" && st.total >= s.sessionQuestions) || (bankroll && st.bank < s.unit)) finish();
    else nextQuestion();
  }, [s.sessionMode, s.sessionQuestions, s.unit, bankroll, finish, nextQuestion]);

  useEffect(() => {
    nextQuestionRef.current = advance;
    statsRef.current = stats;
    // Count-only training: deal the round out with correct play, then move on.
    watchRef.current = (wq) => {
      if (wq.kind !== "play") return;
      const prev = statsRef.current;
      const sitting = s.sessionType === "training" && s.train.bet && prev.units === 0;
      const outcome = engine.current!.playOut(wq, wq.answer, sitting ? 0 : Math.max(1, prev.units));
      const money = bankroll && !sitting ? outcome.net * s.unit : undefined;
      if (money) {
        const next = { ...prev, bank: prev.bank + money };
        statsRef.current = next;
        setStats(next);
      }
      setFeedback({ ok: true, given: "", timeout: false, points: 0, money, outcome, watch: true });
      setPhase("feedback");
      advanceTimer.current = setTimeout(advance, Math.max(1500, s.autoAdvanceMs * 2));
    };
  });

  const submit = useCallback(
    (a: Answer | null) => {
      if (!q || phase !== "answer" || status !== "running") return;
      const rt = performance.now() - qStart.current;
      const ok = a !== null && checkAnswer(q, a);
      const prev = statsRef.current;
      const bonus = Math.round(50 * Math.min(1, Math.max(0, 1 - (rt - 800) / 4200)));
      const points = ok ? Math.round((100 + bonus) * (1 + Math.min(prev.streak, 10) * 0.1)) : 0;
      const cat = prev.byCat[q.category] ?? { c: 0, t: 0 };
      const streak = ok ? prev.streak + 1 : 0;

      // Training (and bankroll) hands are played out so you see the result and the cards count.
      // Bankroll mode also settles them for money; bet answers set the next wager.
      let money: number | undefined;
      let outcome: Outcome | undefined;
      let units = prev.units;
      if (q.kind === "bet" && a !== null) units = a as number;
      if (q.kind === "bet" && a === null && bankroll) units = Math.min(units, Math.floor(prev.bank / s.unit));
      if (q.kind === "bet") engine.current!.sittingOut = units === 0;
      if ((q.kind === "play" || q.kind === "insurance") && (bankroll || s.sessionType === "training")) {
        const sitting = s.sessionType === "training" && s.train.bet && prev.units === 0;
        const stake = sitting ? 0 : Math.max(1, prev.units);
        if (s.playThrough) {
          // One decision at a time: later decisions in the hand come back as questions.
          const later = q.kind === "play" && q.step && stepsRef.current;
          const g = later ? stepsRef.current! : engine.current!.playSteps(q, a as Action | boolean | null, stake);
          const r = later ? g.next((a as Action | null) ?? q.answer) : g.next(undefined as never);
          if (r.done) {
            outcome = r.value;
            stepsRef.current = null;
          } else {
            stepsRef.current = g;
            pendingRef.current = r.value;
          }
        } else {
          outcome = engine.current!.playOut(q, a as Action | boolean | null, stake);
        }
        if (bankroll && outcome) money = sitting ? 0 : outcome.net * s.unit;
      } else if (bankroll) {
        money = (q.kind === "number" || q.kind === "duel") && !ok ? -s.unit : 0;
      }

      const mistake = ok ? undefined : assessMistake(q, a, answerLabel(q, a), correctLabel(q), rt, s);
      // A close call is marked right but still gives up a little EV, which counts towards EV lost.
      const near = ok && q.kind === "play" && a !== q.answer ? q.close?.find((c) => c.a === a) : undefined;

      const next: Stats = {
        score: prev.score + points,
        bank: prev.bank + (money ?? 0),
        units,
        correct: prev.correct + (ok ? 1 : 0),
        total: prev.total + 1,
        streak,
        bestStreak: Math.max(prev.bestStreak, streak),
        byCat: { ...prev.byCat, [q.category]: { c: cat.c + (ok ? 1 : 0), t: cat.t + 1 } },
        mistakes: ok ? prev.mistakes : [...prev.mistakes, mistake!],
        times: [...prev.times, rt],
        evLost: prev.evLost + (mistake?.evLoss ?? 0) + (near?.gap ?? 0),
        decisions: prev.decisions + (q.kind === "play" || q.kind === "insurance" ? 1 : 0),
      };
      statsRef.current = next;
      setStats(next);
      const close = near && q.kind === "play" ? `Close call: ${ACTION_LABEL[q.answer]} is best by ${near.gap.toFixed(3)}u` : undefined;
      setFeedback({ ok, given: answerLabel(q, a), timeout: a === null, points, money, outcome, close });
      if (q.kind === "bet" && a !== null && a !== 0) sfx.play("chips");
      sfx.play(ok ? "correct" : "wrong", q.kind === "bet" ? 120 : 0);
      setPhase("feedback");

      // Minigames reveal something worth a look (EVs, deck lines), so give it a moment.
      const reveals = q.kind === "duel" || (q.kind === "number" && !!q.tray);
      const base = outcome ? Math.max(1600, s.autoAdvanceMs) : reveals ? Math.max(1400, s.autoAdvanceMs) : s.autoAdvanceMs;
      const delay = ok ? base : s.pauseOnMistake ? -1 : Math.max(1500, base);
      if (delay >= 0) advanceTimer.current = setTimeout(advance, delay);
    },
    [q, phase, status, s, bankroll, advance],
  );

  // ---- betting with chips ----
  const placedUnits = placed.reduce((a, b) => a + b, 0) / s.unit;
  const betActions = {
    add: (v: number) => {
      if (phase !== "answer" || q?.kind !== "bet") return;
      sfx.play("chip");
      setPlaced((p) => [...p, v]);
    },
    undo: () => setPlaced((p) => p.slice(0, -1)),
    clear: () => setPlaced([]),
    rebet: () => {
      if (stats.units > 0) {
        sfx.play("chips");
        setPlaced(chipsFor(stats.units, s.unit));
      }
    },
    sitOut: () => s.wongOut && submit(0),
    deal: () => {
      if (placedUnits > 0 && !(bankroll && placedUnits * s.unit > stats.bank)) submit(placedUnits);
    },
  };
  const betRef = useRef(betActions);
  useEffect(() => {
    betRef.current = betActions;
  });

  // ---- flash sequence for count drills ----
  useEffect(() => {
    if (status !== "running" || phase !== "flash" || !q || q.kind !== "number") return;
    const id = setTimeout(() => {
      if (flashIdx + s.flashGroup >= q.flash.length) {
        setPhase("answer");
        qStart.current = performance.now();
      } else setFlashIdx(flashIdx + s.flashGroup);
    }, s.flashSpeed);
    return () => clearTimeout(id);
  }, [status, phase, flashIdx, q, s.flashGroup, s.flashSpeed]);

  // ---- decision limit & session limit ----
  useEffect(() => {
    tickRef.current = () => {
      const t = performance.now();
      const el = t - sessionStart.current;
      setElapsed(el);
      if (sessionLimitMs && el >= sessionLimitMs) {
        finish();
        return;
      }
      if (s.decisionLimit > 0 && phase === "answer") {
        const left = limitMs - (t - qStart.current);
        setDecisionLeft(left);
        if (left <= 0) submit(null);
      } else setDecisionLeft(null);
    };
  });

  // focus numeric input
  useEffect(() => {
    if (phase === "answer" && q?.kind === "number") input1.current?.focus();
  }, [phase, q]);

  const submitNumbers = () => {
    if (!q || q.kind !== "number") return;
    const x = parseFloat(inputs[0]);
    if (Number.isNaN(x)) return input1.current?.focus();
    if (q.second) {
      const y = parseFloat(inputs[1]);
      if (Number.isNaN(y)) return input2.current?.focus();
      submit([x, y]);
    } else submit(x);
  };

  const resetSession = () => {
    clearAdvance();
    setShowSettings(false);
    start();
  };

  // ---- keyboard ----
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement;
      const typing = target.tagName === "INPUT" || target.tagName === "SELECT";
      if (showBetPicker) return;
      if (e.key === "Escape" && status === "stats" && !showSettings && !showCharts) {
        setStatus("home");
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        if (showSettings || showCharts) {
          setShowSettings(false);
          setShowCharts(false);
          resume();
        }
        else if (status === "running") pause();
        else if (status === "paused") resume();
        return;
      }
      if (showSettings || showBetPicker) return;
      if (!typing && (e.key === "m" || e.key === "M")) {
        e.preventDefault();
        setSettings((x) => ({ ...x, sound: !x.sound }));
        return;
      }
      if (target.tagName !== "SELECT" && (e.key === "c" || e.key === "C")) {
        e.preventDefault();
        if (showCharts) {
          setShowCharts(false);
          resume();
        } else {
          pause();
          setShowCharts(true);
        }
        return;
      }
      if (showCharts) return;
      if (status === "home" || status === "done") {
        if (e.key === "Enter" && !typing) {
          if (status === "home") requestStart();
          else start();
        }
        return;
      }
      if (status === "paused") {
        if (e.key === " " || e.key === "Enter") {
          e.preventDefault();
          resume();
        }
        return;
      }
      if (!q) return;
      if (phase === "feedback") {
        if (e.key === " " || e.key === "Enter") {
          e.preventDefault();
          advance();
        }
        return;
      }
      if (phase !== "answer" || typing) return;
      const k = e.key.toUpperCase();
      if (q.kind === "play") {
        const a = (Object.keys(ACTION_KEYS) as Action[]).find((x) => ACTION_KEYS[x] === k);
        if (a && q.allowed.includes(a)) submit(a);
      } else if (q.kind === "insurance") {
        if (k === "Y" || k === "I") submit(true);
        if (k === "N") submit(false);
      } else if (q.kind === "duel") {
        if (e.key === "1" || e.key === "ArrowLeft") submit(0);
        if (e.key === "2" || e.key === "ArrowRight") submit(1);
      } else if (q.kind === "bet") {
        const b = betRef.current;
        const n = Number(e.key);
        const values = chipValues(s.unit);
        if (n >= 1 && n <= values.length) b.add(values[n - 1]);
        else if (e.key === "0") b.sitOut();
        else if (e.key === "Backspace") b.undo();
        else if (k === "X") b.clear();
        else if (k === "R") b.rebet();
        else if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          b.deal();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [status, phase, q, showSettings, showCharts, showBetPicker, pause, resume, start, requestStart, advance, submit, s.unit]);

  // Everything is sized in rem, so the root font size scales the whole interface (see globals.css).
  useEffect(() => {
    document.documentElement.style.setProperty("--ui-scale", String(trialScale ?? s.uiScale));
  }, [s.uiScale, trialScale]);

  const best = useMemo(() => history.reduce((m, h) => (h.mode === "bankroll" ? m : Math.max(m, h.score)), 0), [history]);
  const accuracy = stats.total ? Math.round((stats.correct / stats.total) * 100) : 0;

  const look = { fourColor: s.fourColor, back: s.cardBack, pattern: s.backPattern, face: s.cardFace };

  if (!loaded) return <main className="min-h-dvh bg-felt" />;

  return (
    <CardLookContext.Provider value={look}>
    <main
      // Home and a session fill the window exactly; every other screen can scroll.
      className={`safe-area relative flex flex-col bg-felt text-white ${status === "home" || status === "running" || status === "paused" ? "h-dvh overflow-hidden" : "min-h-dvh"}`}
      data-motion={s.animations === "off" ? "off" : "on"}
      style={{ ...feltVars(s.felt), "--deal-ms": `${DEAL_MS[s.animations]}ms` } as React.CSSProperties}
    >
      {status === "home" && (
        <Home
          s={s}
          setSettings={setSettings}
          canStart={canStart}
          problem={startProblem}
          onStart={requestStart}
          onSettings={() => setShowSettings(true)}
          onCharts={() => setShowCharts(true)}
          onStats={() => {
            setStatsInitial(undefined);
            setStatus("stats");
          }}
          history={history}
          best={best}
          error={error}
        />
      )}

      {(status === "running" || status === "paused") && q && (
        <>
          <Hud
            s={s}
            stats={stats}
            accuracy={accuracy}
            elapsed={elapsed}
            sessionLimitMs={sessionLimitMs}
            paused={status === "paused"}
            onPause={() => (status === "paused" ? resume() : pause())}
            onReset={resetSession}
            onEnd={finish}
            onSettings={() => {
              pause();
              setShowSettings(true);
            }}
            onCharts={() => {
              pause();
              setShowCharts(true);
            }}
            onToggleSound={() => setSettings({ ...s, sound: !s.sound })}
          />
          {decisionLeft !== null && phase === "answer" && (
            <div className="absolute left-0 top-0 h-0.5 bg-emerald-300/70 transition-[width] duration-100 ease-linear" style={{ width: `${Math.max(0, (decisionLeft / limitMs) * 100)}%` }} />
          )}

          <div className="stage relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-4">
          {discards && status !== "paused" && (
            // Like the tray at the dealer's right: judge decks left from it for the true count.
            <div className="pointer-events-none absolute left-8 top-1/2 hidden -translate-y-1/2 roomy:block" title="Discard tray">
              <DiscardTray tray={discards} decks={s.decks} reveal={false} height="min(22.5rem, 100cqh - 6rem)" />
            </div>
          )}
          <div className="flex min-h-[100cqh] flex-col items-center justify-center gap-3 py-2 short:grid short:grid-cols-[minmax(0,1fr)_14rem] short:justify-items-center short:gap-x-4">
            {status === "paused" ? (
              <button onClick={resume} className="text-center">
                <div className="text-2xl font-light text-white/80">Paused</div>
                <div className="mt-2 text-sm text-white/40 pointer-coarse:hidden">Space to resume</div>
                <div className="mt-2 hidden text-sm text-white/40 pointer-coarse:block">Tap to resume</div>
              </button>
            ) : (
              <QuestionView
                key={q.id}
                q={q}
                s={s}
                stagger={STAGGER[s.animations]}
                phase={phase}
                flashIdx={flashIdx}
                inputs={inputs}
                setInputs={setInputs}
                input1={input1}
                input2={input2}
                onAnswer={submit}
                onSubmitNumbers={submitNumbers}
                tray={discards ? <FlatTray tray={discards} decks={s.decks} /> : null}
                outcome={phase === "feedback" ? feedback?.outcome : undefined}
                bet={{
                  placed,
                  lastUnits: stats.units,
                  bank: bankroll ? stats.bank : undefined,
                  ...betActions,
                }}
                wagerUnits={s.sessionType === "training" && s.train.bet ? stats.units : undefined}
              />
            )}

            <div className="min-h-16 max-w-xl text-center">
              {feedback && status === "running" && feedback.watch && bankroll && feedback.money !== undefined && (
                <div className={`text-sm font-medium tabular-nums ${feedback.money > 0 ? "text-emerald-300" : feedback.money < 0 ? "text-rose-300" : "text-white/50"}`}>
                  {fmtMoney(feedback.money, true)}
                </div>
              )}
              {feedback && status === "running" && !feedback.watch && (
                <div className="animate-in">
                  <div
                    className={`flex items-center justify-center gap-1.5 text-sm font-medium ${feedback.ok ? "text-emerald-300" : "text-rose-300"}`}
                  >
                    {feedback.ok ? <Check size="1rem" strokeWidth={3} /> : feedback.timeout ? <Timer size="1rem" /> : <X size="1rem" strokeWidth={3} />}
                    {feedback.ok ? (bankroll ? "" : `+${feedback.points}`) : feedback.timeout ? `Time's up, ${correctLabel(q)}` : correctLabel(q)}
                    {bankroll && feedback.money !== undefined && (feedback.money !== 0 || feedback.outcome) && (
                      <span className={`ml-3 tabular-nums ${feedback.money > 0 ? "text-emerald-300" : feedback.money < 0 ? "text-rose-300" : "text-white/50"}`}>
                        {fmtMoney(feedback.money, true)}
                      </span>
                    )}
                    {bankroll && q.kind === "bet" && feedback.given !== "No answer" && (
                      <span className="ml-3 text-white/50">Wager {fmtMoney(stats.units * s.unit)}</span>
                    )}
                  </div>
                  {feedback.close && <div className="mt-1 text-xs text-amber-200/80">{feedback.close}</div>}
                  {s.showExplanations && (!feedback.ok || s.autoAdvanceMs >= 800) && <div className="mt-1 text-xs text-white/50">{q.explain}</div>}
                  {!feedback.ok && s.pauseOnMistake && (
                    <button onClick={advance} className="mt-2 text-xs text-white/40 hover:text-white/80 pointer-coarse:rounded-lg pointer-coarse:bg-white/10 pointer-coarse:px-6 pointer-coarse:py-2.5 pointer-coarse:text-white/80">
                      Next <kbd className="ml-1 pointer-coarse:hidden rounded bg-white/10 px-1">Space</kbd>
                    </button>
                  )}
                </div>
              )}
              {q.notice && phase !== "feedback" && <div className="text-xs uppercase tracking-widest text-amber-300/80">{q.notice}</div>}
            </div>
          </div>
          </div>
        </>
      )}

      {status === "stats" && (
        <StatsView
          history={history}
          initial={statsInitial}
          onBack={() => setStatus("home")}
          onDelete={(date) => {
            const next = history.filter((h) => h.date !== date);
            saveHistory(next);
            setHistory(next);
          }}
        />
      )}

      {status === "done" && (
        <Summary
          onReview={
            lastSession !== undefined
              ? () => {
                  setStatsInitial(lastSession);
                  setStatus("stats");
                }
              : undefined
          }
          s={s}
          stats={stats}
          accuracy={accuracy}
          durationMs={elapsed}
          best={best}
          onAgain={start}
          onHome={() => setStatus("home")}
        />
      )}

      {showBetPicker && (
        <BetStrategyPicker
          s={s}
          onCancel={() => setShowBetPicker(false)}
          onSettings={() => {
            setShowBetPicker(false);
            setShowSettings(true);
          }}
          onStart={(next) => {
            setShowBetPicker(false);
            setSettings(next);
            start(next);
          }}
        />
      )}

      {showCharts && (
        <ChartsPanel
          s={s}
          q={status === "running" || status === "paused" ? q : null}
          onChange={setSettings}
          onClose={() => {
            setShowCharts(false);
            resume();
          }}
        />
      )}

      {showSettings && (
        <SettingsPanel
          settings={s}
          uiScale={trialScale ?? s.uiScale}
          onUiScale={(v) => setTrialScale(v === s.uiScale ? null : v)}
          onChange={setSettings}
          onClose={() => {
            setShowSettings(false);
            resume();
          }}
          onResetSession={resetSession}
          onClearHistory={() => {
            clearHistory();
            setHistory([]);
          }}
          inSession={status === "running" || status === "paused"}
        />
      )}

      {trialScale !== null && (
        <ScaleConfirm
          scale={trialScale}
          previous={s.uiScale}
          onKeep={() => {
            setSettings({ ...s, uiScale: trialScale });
            setTrialScale(null);
          }}
          onRevert={() => setTrialScale(null)}
        />
      )}
    </main>
    </CardLookContext.Provider>
  );
}

// ---------------------------------------------------------------------------

/** Short names so every counting system fits on one segmented control. */
const SYSTEM_SHORT: Partial<Record<SystemId, string>> = { hiopt1: "HO I", hiopt2: "HO II", omega2: "Omega", halves: "Halves" };

/** House edge on a small scale: green where the player is ahead, amber to red as it grows. */
function EdgeMeter({ edge }: { edge: number }) {
  const [lo, hi] = [-0.5, 2.5];
  const pos = Math.min(1, Math.max(0, (edge - lo) / (hi - lo)));
  const ahead = edge < 0;
  return (
    <div
      className="flex items-center gap-2"
      title={`Estimated house edge with perfect basic strategy${ahead ? " (negative: the player has the edge)" : ""}. Scale ${lo}% to ${hi}%.`}
    >
      <span className="text-[0.625rem] uppercase tracking-[0.14em] text-white/35">Edge</span>
      <div className="relative h-1 w-14 rounded-full bg-gradient-to-r from-emerald-400/45 via-amber-300/45 to-rose-400/45">
        <div className="absolute top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/80" style={{ left: `${pos * 100}%` }} />
      </div>
      <span className="text-[0.6875rem] tabular-nums text-white/55">
        {ahead ? "−" : ""}
        {Math.abs(edge).toFixed(2)}%
      </span>
    </div>
  );
}

function IconButton({ onClick, title, children }: { onClick: () => void; title: string; children: ReactNode }) {
  return (
    <button onClick={onClick} title={title} className="flex h-8 w-8 items-center justify-center rounded-md pointer-coarse:h-10 pointer-coarse:w-10 text-white/40 hover:bg-white/10 hover:text-white">
      {children}
    </button>
  );
}

function Hud({
  s,
  stats,
  accuracy,
  elapsed,
  sessionLimitMs,
  paused,
  onPause,
  onReset,
  onEnd,
  onSettings,
  onCharts,
  onToggleSound,
}: {
  s: Settings;
  stats: Stats;
  accuracy: number;
  elapsed: number;
  sessionLimitMs: number;
  paused: boolean;
  onPause: () => void;
  onReset: () => void;
  onEnd: () => void;
  onSettings: () => void;
  onCharts: () => void;
  onToggleSound: () => void;
}) {
  const clock = sessionLimitMs ? fmtTime(sessionLimitMs - elapsed) : fmtTime(elapsed);
  return (
    <header className="@container shrink-0 text-sm">
      {/* One line when there's room; otherwise the score drops below the buttons. */}
      <div className="flex flex-wrap items-center justify-between gap-y-1 px-4 py-2 @3xl:px-5 @3xl:py-3">
      <div className={`order-2 flex w-full items-baseline justify-between gap-3 whitespace-nowrap tabular-nums @md:justify-start @md:gap-5 @3xl:order-none @3xl:w-auto transition-opacity ${s.zenHud ? "opacity-0 hover:opacity-100" : "opacity-70"}`}>
        {s.scoreMode === "bankroll" ? (
          <>
            <span className={`font-medium ${stats.bank < s.bankroll ? "text-rose-200" : "text-white"}`}>{fmtMoney(stats.bank)}</span>
            <span className="text-white/50">{stats.units === 0 ? "sitting out" : `bet ${fmtMoney(stats.units * s.unit)}`}</span>
          </>
        ) : (
          <>
            <span className="font-medium text-white">{stats.score.toLocaleString()}</span>
            {/* EV lost only means something when you're deciding how to play hands. */}
            {(s.sessionType === "training" && (s.train.strategy || s.train.deviations)) && (
              <>
                <span className="text-white/50" title="Expected value given up by your plays, in betting units">
                  <span className="hidden @md:inline">EV lost</span><span className="@md:hidden">−</span> {fmtUnits(stats.evLost)}
                </span>
                <span className="text-white/50" title="EV given up per hand decided">
                  {fmtUnits(stats.decisions ? stats.evLost / stats.decisions : 0)}/hand
                </span>
              </>
            )}
          </>
        )}
        <span className="text-white/50">
          {stats.correct}/{stats.total}
        </span>
        <span className="text-white/50">{accuracy}%</span>
        {stats.streak > 1 && <span className="text-emerald-300/80">{stats.streak} streak</span>}
      </div>
      <div className="flex w-full items-center justify-between gap-3 @3xl:w-auto">
        {s.showClock && <span className="tabular-nums text-white/50">{clock}</span>}
        {s.sessionMode === "questions" && (
          <span className="tabular-nums text-white/40">
            {stats.total}/{s.sessionQuestions}
          </span>
        )}
        <div className="ml-auto flex items-center">
          <IconButton onClick={onPause} title={paused ? "Resume (Esc)" : "Pause (Esc)"}>
            {paused ? <Play size="1rem" /> : <Pause size="1rem" />}
          </IconButton>
          <IconButton onClick={onCharts} title="Charts (C)">
            <TableProperties size="1rem" />
          </IconButton>
          <IconButton onClick={onToggleSound} title={s.sound ? "Mute (M)" : "Unmute (M)"}>
            {s.sound ? <Volume2 size="1rem" /> : <VolumeX size="1rem" />}
          </IconButton>
          <IconButton onClick={onReset} title="Reset session">
            <RotateCcw size="1rem" />
          </IconButton>
          <IconButton onClick={onEnd} title="Finish session">
            <Flag size="1rem" />
          </IconButton>
          <IconButton onClick={onSettings} title="Settings">
            <SettingsIcon size="1rem" />
          </IconButton>
        </div>
      </div>
      </div>
    </header>
  );
}

function TcBadge({ tc, rc, decks }: { tc?: number; rc?: number; decks?: number }) {
  return (
    <div className="rounded-full border border-white/15 bg-black/20 px-4 py-1 text-sm tabular-nums text-white/80">
      {rc !== undefined && decks !== undefined ? (
        <>
          RC {fmtSigned(rc)} <span className="ml-3 text-white/55">{decksLeftLabel(decks)}</span>
        </>
      ) : (
        <>TC {fmtSigned(tc ?? 0)}</>
      )}
    </div>
  );
}

function ActionButton({
  label,
  sub,
  k,
  hint,
  onClick,
  accent,
}: {
  label: string;
  sub?: string;
  k?: string;
  hint: boolean;
  onClick: () => void;
  /** colour class for the small marker above the label */
  accent?: string;
}) {
  return (
    <button
      onClick={onClick}
      className="group flex min-w-fit max-w-32 flex-1 flex-col items-center justify-center rounded-xl border border-white/15 bg-black/20 px-1 py-2.5 text-xs @md/stage:min-w-24 roomy:min-w-20 @md/stage:text-sm pointer-coarse:min-h-14 font-medium text-white/90 transition-colors hover:border-white/30 hover:bg-black/30 hover:text-white"
    >
      {accent && <span className={`mb-1.5 h-1 w-5 rounded-full opacity-80 group-hover:opacity-100 ${accent}`} />}
      <span>{label}</span>
      {sub && <span className="text-[0.6875rem] font-normal opacity-70">{sub}</span>}
      {hint && k && (
        <kbd className="mt-1 pointer-coarse:hidden rounded bg-black/25 px-1.5 font-sans text-[0.625rem] font-normal opacity-70 group-hover:opacity-100">{k}</kbd>
      )}
    </button>
  );
}

type Tray = NonNullable<NumberQ["tray"]>;

/** One card's entrance: an animation class and when it starts. */
type Anim = { cls: string; delay: number } | null;

interface Timeline {
  dealer: Anim[];
  hands: Anim[][];
  others: Anim[];
  sounds: { name: SoundName; delay: number }[];
}

/**
 * Deal order for a hand, shared by the animations and the sounds.
 * Before the decision: player, dealer up, player, hole card. After it (the outcome):
 * flip the hole card, then the player's draws, then the dealer's draws.
 * `full` deals the whole round from scratch (rounds you only watch).
 */
function dealTimeline(q: PlayQ | InsuranceQ, outcome: Outcome | undefined, full: boolean, stagger: number): Timeline {
  let step = 0;
  const sounds: Timeline["sounds"] = [];
  const at = (name: SoundName, cls: string): Anim => {
    const delay = step++ * stagger;
    sounds.push({ name, delay });
    return { cls, delay };
  };
  const t: Timeline = { dealer: [], hands: [], others: [], sounds };
  // A later decision in the same hand: the table is already dealt, only new cards arrive.
  const later = q.kind === "play" ? q.step : undefined;
  const handCards = outcome ? outcome.hands.map((h) => h.cards.length) : later ? later.hands.map((h) => h.length) : [q.hand.length];
  t.hands = handCards.map((n) => Array<Anim>(n).fill(null));
  if (later && !outcome) {
    for (let i = later.shown; i < q.hand.length; i++) t.hands[later.active][i] = at("card", "anim-deal");
    return t;
  }

  if ((!outcome || full) && !later) {
    const first = t.hands[0];
    first[0] = at("card", "anim-deal");
    t.dealer[0] = at("card", "anim-deal");
    if (q.hand.length > 1 && (!outcome || outcome.hands.length === 1)) first[1] = at("card", "anim-deal");
    if (!outcome) t.dealer[1] = at("card", "anim-deal");
    for (let i = 2; i < q.hand.length; i++) first[i] = at("card", "anim-deal");
    t.others = q.others.map(() => at("card", "anim-deal"));
  }
  if (outcome) {
    t.dealer[1] = at("flip", "anim-flip");
    outcome.hands.forEach((h, hi) => {
      const from = later
        ? (later.hands[hi]?.length ?? 1)
        : outcome.hands.length > 1
          ? 1
          : full
            ? Math.max(2, q.hand.length)
            : q.hand.length;
      for (let i = from; i < h.cards.length; i++) t.hands[hi][i] = at("card", "anim-deal");
    });
    for (let i = 2; i < outcome.dealer.length; i++) t.dealer[i] = at("card", "anim-deal");
    if (outcome.net > 0) sounds.push({ name: "chips", delay: step * stagger + 120 });
  }
  return t;
}

const animProps = (a: Anim | undefined) => (a ? { className: a.cls, style: { animationDelay: `${a.delay}ms` } } : {});

/** Remembers which deal was last voiced, so a re-render never repeats the sounds. */
let lastDealSounds = "";

function QuestionView({
  q,
  s,
  phase,
  flashIdx,
  inputs,
  setInputs,
  input1,
  input2,
  onAnswer,
  onSubmitNumbers,
  outcome,
  stagger,
  bet,
  wagerUnits,
  tray,
}: {
  q: Question;
  /** the discard tray laid flat, when the count is being kept */
  tray: ReactNode;
  s: Settings;
  stagger: number;
  bet: {
    placed: number[];
    lastUnits: number;
    bank?: number;
    add: (v: number) => void;
    undo: () => void;
    clear: () => void;
    rebet: () => void;
    sitOut: () => void;
    deal: () => void;
  };
  /** training with betting: the chips riding on this hand */
  wagerUnits?: number;
  phase: Phase;
  flashIdx: number;
  inputs: [string, string];
  setInputs: (v: [string, string]) => void;
  input1: RefObject<HTMLInputElement | null>;
  input2: RefObject<HTMLInputElement | null>;
  onAnswer: (a: Answer) => void;
  onSubmitNumbers: () => void;
  outcome?: Outcome;
}) {
  const fc = s.fourColor;
  const disabled = phase !== "answer";
  const tl = q.kind === "play" || q.kind === "insurance" ? dealTimeline(q, outcome, q.kind === "play" && !!q.watch, stagger) : null;

  // Voice the deal: once when the hand appears and once when it's played out.
  useEffect(() => {
    if (!tl) return;
    const key = `${q.id}:${outcome ? "out" : "deal"}`;
    if (lastDealSounds === key) return;
    lastDealSounds = key;
    // Sounds keep their rhythm even with animations off.
    const scale = stagger > 0 ? 1 : 0;
    tl.sounds.forEach((x, i) => sfx.play(x.name, scale ? x.delay : i * 60));
  });

  // Each flashed card group gets a card sound.
  useEffect(() => {
    if (q.kind === "number" && phase === "flash") sfx.play("card");
  }, [q, phase, flashIdx]);

  if (q.kind === "play" || q.kind === "insurance") {
    if (!tl) return null;
    // Every hand on the table: several after a split, with the one being decided lit.
    const hands = outcome ? outcome.hands.map((h) => h.cards) : q.kind === "play" && q.step ? q.step.hands : [q.hand];
    const active = !outcome && q.kind === "play" && q.step && hands.length > 1 ? q.step.active : null;
    const cols = Math.min(hands.length, 2);
    const vars = {
      "--hands": hands.length,
      "--cols": cols,
      "--rows": Math.ceil(hands.length / cols),
      "--extra": q.others.length ? 1 : 0,
      "--bet": wagerUnits !== undefined ? 1 : 0,
    } as React.CSSProperties;
    return (
      <>
        <div className="table-cards flex w-full flex-col items-center gap-3 short:row-span-2" data-tray={tray ? "" : undefined} style={vars}>
          <div className="flex flex-col items-center gap-1">
            <CardRow n={outcome ? outcome.dealer.length : 2}>
              {outcome ? (
                outcome.dealer.map((c, i) => <PlayingCard key={i} card={c} fourColor={fc} {...animProps(tl.dealer[i])} />)
              ) : (
                <>
                  <PlayingCard card={q.dealer} fourColor={fc} {...animProps(tl.dealer[0])} />
                  <PlayingCard {...animProps(tl.dealer[1])} />
                </>
              )}
            </CardRow>
            <div className="h-4 text-[0.6875rem] leading-4 text-white/40">{outcome && `Dealer ${handValueLabel(outcome.dealer)}`}</div>
          </div>
          <div className={`flex min-h-8 w-full items-center justify-center short:min-h-6 ${tray ? "" : "short:hidden"}`}>
            {q.showTc && q.tc !== undefined ? <TcBadge tc={q.tc} /> : tray}
          </div>
          {q.others.length > 0 && (
            <div className="card-row card-row-small opacity-80" style={{ "--n": q.others.length } as React.CSSProperties}>
              {q.others.map((c, i) => (
                <PlayingCard key={i} card={c} size="small" fourColor={fc} {...animProps(tl.others[i])} />
              ))}
            </div>
          )}
          <div className="grid grid-cols-[repeat(var(--c),auto)] justify-center gap-x-4 gap-y-2">
            {hands.map((cards, hi) => {
              const result = outcome?.hands[hi];
              return (
                <div key={hi} className={`flex flex-col items-center gap-1 transition-opacity ${active === null || hi === active ? "" : "opacity-40"}`}>
                  <CardRow n={cards.length}>
                    {cards.map((c, i) => (
                      <PlayingCard key={i} card={c} fourColor={fc} {...animProps(tl.hands[hi]?.[i])} />
                    ))}
                  </CardRow>
                  <div className="h-4 whitespace-nowrap text-[0.6875rem] leading-4 tabular-nums text-white/45">
                    {result ? result.note : active === null ? null : hi === active ? `Hand ${hi + 1} of ${hands.length}` : handValueLabel(cards)}
                    {result && s.scoreMode === "bankroll" && wagerUnits !== 0 && (
                      <span className={`ml-2 ${result.result > 0 ? "text-emerald-300" : result.result < 0 ? "text-rose-300" : "text-white/50"}`}>
                        {fmtMoney(result.result * s.unit, true)}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          {wagerUnits === undefined && outcome?.insurance !== undefined && s.scoreMode === "bankroll" && (
            <div className="text-[0.6875rem] text-white/45">
              Insurance <span className={outcome.insurance > 0 ? "text-emerald-300" : "text-rose-300"}>{fmtMoney(outcome.insurance * s.unit, true)}</span>
            </div>
          )}
          {wagerUnits !== undefined && (
            // The betting circle in front of the player, as on a real table.
            <div className="flex flex-col items-center gap-1" title="Your bet on this hand">
              <div className="low:hidden flex h-[4.75rem] w-[4.75rem] items-end justify-center rounded-full border-2 border-dashed border-white/25 bg-black/10 pb-[0.875rem]">
                {wagerUnits > 0 && <ChipStack chips={chipsFor(wagerUnits, s.unit)} unit={s.unit} size={44} />}
              </div>
              <span className="text-[0.6875rem] leading-4 tabular-nums text-white/55">
                {wagerUnits > 0 ? `$${wagerUnits * s.unit}` : "Sitting out"}
                {outcome?.insurance !== undefined && s.scoreMode === "bankroll" && wagerUnits > 0 && (
                  <>
                    {" · Insurance "}
                    <span className={outcome.insurance > 0 ? "text-emerald-300" : "text-rose-300"}>{fmtMoney(outcome.insurance * s.unit, true)}</span>
                  </>
                )}
              </span>
            </div>
          )}
        </div>
        <div
          className={`flex w-full max-w-xl roomy:max-w-md flex-wrap justify-center gap-2 transition-opacity ${disabled ? "pointer-events-none opacity-40" : ""} ${q.kind === "play" && q.watch ? "invisible" : ""}`}
        >
          {q.kind === "play" ? (
            (["H", "S", "D", "P", "R"] as Action[]).map((a) =>
              q.allowed.includes(a) ? (
                <ActionButton key={a} label={ACTION_LABEL[a]} k={ACTION_KEYS[a]} hint={s.keyHints} accent={ACTION_ACCENT[a]} onClick={() => onAnswer(a)} />
              ) : null,
            )
          ) : (
            <>
              <div className="w-full text-center text-sm text-white/60">Insurance?</div>
              <ActionButton label="Insure" k="Y" hint={s.keyHints} onClick={() => onAnswer(true)} />
              <ActionButton label="No" k="N" hint={s.keyHints} onClick={() => onAnswer(false)} />
            </>
          )}
        </div>
      </>
    );
  }

  if (q.kind === "bet") {
    return (
      <>
      <div className="flex w-full justify-center short:col-span-2 roomy:hidden">{tray}</div>
      <BetView
        q={q}
        unit={s.unit}
        placed={bet.placed}
        lastUnits={bet.lastUnits}
        bank={bet.bank}
        canSitOut={s.wongOut}
        reserve={s.keepDoubleReserve}
        disabled={disabled}
        keyHints={s.keyHints}
        onAdd={bet.add}
        onUndo={bet.undo}
        onClear={bet.clear}
        onRebet={bet.rebet}
        onSitOut={bet.sitOut}
        onDeal={bet.deal}
      />
      </>
    );
  }

  if (q.kind === "duel") return <DuelView q={q} s={s} phase={phase} onAnswer={onAnswer} />;

  // number question
  if (phase === "flash") {
    const group = q.flash.slice(flashIdx, flashIdx + s.flashGroup);
    return (
      <div className="flex flex-col items-center gap-6">
        <div key={flashIdx} className="flash-cards flex gap-2" style={{ "--n": Math.min(s.flashGroup, q.flash.length) } as React.CSSProperties}>
          {group.map((c, i) => (
            <PlayingCard key={i} card={c} fourColor={fc} className="anim-flash" style={{ animationDelay: `${i * 40}ms` }} />
          ))}
        </div>
        <div className="text-xs tabular-nums text-white/30">
          {Math.min(flashIdx + s.flashGroup, q.flash.length)}/{q.flash.length}
        </div>
      </div>
    );
  }

  const inputCls =
    "w-40 rounded-xl border border-white/15 bg-black/20 px-4 py-3 text-center text-2xl tabular-nums outline-none focus:border-emerald-400/60";

  return (
    <form
      className={`flex flex-col items-center gap-4 ${q.tray ? "short:grid short:grid-cols-[auto_auto] short:gap-x-10" : ""}`}
      onSubmit={(e) => {
        e.preventDefault();
        onSubmitNumbers();
      }}
    >
      {q.tray && (
        <div className="short:row-span-3">
          <DiscardTray tray={q.tray} decks={s.decks} reveal={phase === "feedback"} height="clamp(7rem, 100cqh - 22rem, 22rem)" />
        </div>
      )}
      <div className="text-center">
        <div className="text-xl text-white/85">{q.prompt}</div>
        {q.sub && <div className="mt-1 text-sm text-white/45">{q.sub}</div>}
      </div>
      <input
        ref={input1}
        value={inputs[0]}
        disabled={disabled}
        inputMode="decimal"
        autoComplete="off"
        onChange={(e) => setInputs([e.target.value.replace(/[^0-9.+-]/g, ""), inputs[1]])}
        onKeyDown={(e) => {
          if (e.key === "Enter" && q.second && !inputs[1]) {
            e.preventDefault();
            input2.current?.focus();
          }
        }}
        className={inputCls}
        placeholder="0"
      />
      {q.second && (
        <>
          <div className="text-center">
            <div className="text-white/80">{q.second.prompt}</div>
            {q.second.sub && <div className="text-sm text-white/45">{q.second.sub}</div>}
          </div>
          <input
            ref={input2}
            value={inputs[1]}
            disabled={disabled}
            inputMode="decimal"
            autoComplete="off"
            onChange={(e) => setInputs([inputs[0], e.target.value.replace(/[^0-9.+-]/g, "")])}
            className={inputCls}
            placeholder="0"
          />
        </>
      )}
      {!disabled && (
        <button className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-1.5 text-xs font-medium text-white hover:bg-emerald-400 pointer-coarse:px-8 pointer-coarse:py-3 pointer-coarse:text-sm">
          Submit <CornerDownLeft size="0.8125rem" />
        </button>
      )}
    </form>
  );
}

// Card edges: a thin line every few pixels, like a real stack seen from the side.
const cardEdges = (dir: "top" | "right") => `repeating-linear-gradient(to ${dir}, rgba(255,255,255,0.92) 0 2px, rgba(180,180,180,0.9) 2px 3px)`;

/** Side-on discard tray: the stack's height is all you get, plus a one-deck stack for scale. */
function DiscardTray({ tray, decks, reveal, height }: { tray: Tray; decks: number; reveal: boolean; /** any CSS length */ height: string }) {
  const played = tray.played / tray.total;
  return (
    <div className="flex items-end gap-6" style={{ "--h": height } as React.CSSProperties}>
      <div className="flex flex-col items-center gap-1.5">
        <div className="relative h-(--h) w-[calc(var(--h)/2)] rounded-b-md border-x-2 border-b-2 border-white/25 bg-black/25">
          <div className="absolute inset-x-1 bottom-0 rounded-sm" style={{ height: `${played * 100}%`, background: cardEdges("top") }} />
          {reveal &&
            Array.from({ length: decks - 1 }, (_, i) => (
              // Marked in decks left, which is what was asked.
              <div key={i} className="absolute inset-x-0 z-10 border-t-2 border-dashed border-amber-500" style={{ bottom: `${((i + 1) / decks) * 100}%` }}>
                <span className="absolute -right-5 -top-2.5 text-[0.6875rem] tabular-nums text-amber-200">{decks - i - 1}</span>
              </div>
            ))}
        </div>
        <span className="text-[0.6875rem] text-white/40">Discards</span>
      </div>
      {decks > 1 && (
        <div className="flex flex-col items-center gap-1.5 opacity-70">
          <div className="w-[calc(var(--h)/5.5)] rounded-sm" style={{ height: `calc(var(--h) / ${decks})`, background: cardEdges("top") }} />
          <span className="whitespace-nowrap text-[0.6875rem] text-white/40">1 deck</span>
        </div>
      )}
    </div>
  );
}

/** The same tray laid on its side, for windows with no room beside the cards. */
function FlatTray({ tray, decks }: { tray: Tray; decks: number }) {
  return (
    <div className="flex w-full max-w-sm items-center gap-3 roomy:hidden" title="Discard tray">
      <span className="text-[0.6875rem] text-white/40">Discards</span>
      <div className="flex-1">
        <div className="relative h-6 rounded-r-md border-y-2 border-r-2 border-white/25 bg-black/25">
          <div className="absolute inset-y-0.5 left-0 rounded-sm" style={{ width: `${(tray.played / tray.total) * 100}%`, background: cardEdges("right") }} />
        </div>
        {decks > 1 && (
          <div className="mt-1 flex items-center gap-1.5 opacity-70">
            <div className="h-1.5 rounded-sm" style={{ width: `${100 / decks}%`, background: cardEdges("right") }} />
            <span className="text-[0.625rem] leading-none text-white/50">1 deck</span>
          </div>
        )}
      </div>
    </div>
  );
}

/** A row of table cards that fans out instead of wrapping when it's short of room. */
function CardRow({ n, children }: { n: number; children: ReactNode }) {
  return (
    <div className="card-row" style={{ "--n": n } as React.CSSProperties}>
      {children}
    </div>
  );
}

/** EV duel: two spots, tap the one worth more. Feedback shows each spot's best play and EV. */
function DuelView({ q, s, phase, onAnswer }: { q: DuelQ; s: Settings; phase: Phase; onAnswer: (a: Answer) => void }) {
  const reveal = phase === "feedback";
  const spot = (x: DuelSpot, i: 0 | 1) => (
    <button
      key={i}
      disabled={phase !== "answer"}
      onClick={() => onAnswer(i)}
      className={`group flex flex-col items-center gap-3 rounded-2xl border px-3 py-4 short:py-2 @xl/stage:px-6 transition-colors ${
        reveal
          ? q.answer === i
            ? "border-emerald-400/60 bg-emerald-500/10"
            : "border-white/10 bg-black/10 opacity-70"
          : "border-white/15 bg-black/20 hover:border-white/35 hover:bg-black/30"
      }`}
    >
      <PlayingCard card={x.dealer} fourColor={s.fourColor} />
      <div className="flex gap-1.5">
        {x.hand.map((c, j) => (
          <PlayingCard key={j} card={c} fourColor={s.fourColor} />
        ))}
      </div>
      <div className="h-9 text-center text-xs tabular-nums">
        {reveal ? (
          <>
            <div className="text-white/60">{ACTION_LABEL[x.play]}</div>
            <div className={`text-sm font-medium ${x.ev >= 0 ? "text-emerald-300" : "text-rose-300"}`}>{fmtEv(x.ev)}</div>
          </>
        ) : (
          s.keyHints && <kbd className="pointer-coarse:hidden rounded bg-black/25 px-1.5 font-sans text-[0.625rem] text-white/60">{i + 1}</kbd>
        )}
      </div>
    </button>
  );
  return (
    <div className="duel-cards flex flex-col items-center gap-5 short:gap-2">
      <div className="text-center">
        <div className="text-xl text-white/85">Which spot is worth more?</div>
        <div className="mt-1 text-sm text-white/45">Both played perfectly, neutral count</div>
      </div>
      <div className="flex items-center justify-center gap-2 @xl/stage:gap-5">
        {spot(q.spots[0], 0)}
        <span className="hidden text-xs uppercase tracking-widest text-white/30 @xl/stage:block">vs</span>
        {spot(q.spots[1], 1)}
      </div>
    </div>
  );
}

function Home({
  s,
  setSettings,
  canStart,
  problem,
  onStart,
  onSettings,
  onCharts,
  onStats,
  history,
  best,
  error,
}: {
  s: Settings;
  setSettings: (s: Settings) => void;
  onStats: () => void;
  canStart: boolean;
  problem: string | null;
  onStart: () => void;
  onSettings: () => void;
  onCharts: () => void;
  history: SessionRecord[];
  best: number;
  error: string | null;
}) {
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setSettings({ ...s, [k]: v });
  const training = s.sessionType === "training";
  const handsMatter = training && (s.train.strategy || s.train.deviations);
  const bankrollMode = s.scoreMode === "bankroll";
  // Dealing style only applies to training; bankroll training is always dealt naturally.
  const dealingOpen = training && !bankrollMode;
  // The counting system only changes anything when cards are being counted.
  // Hands are only played out (so there's more to decide) in training and bankroll sessions.
  const playOpen = (training || bankrollMode) && handsMatter;
  const countingOpen = training ? s.train.count || s.train.bet || s.train.deviations : s.exercise === "flash";
  const preset = matchPreset(s);
  const [allPresets, setAllPresets] = useState(false);
  const label = "mb-2 text-[0.6875rem] uppercase tracking-[0.14em] text-white/40";

  return (
    <div className="@container flex min-h-0 flex-1 flex-col">
      <header className="flex shrink-0 justify-end gap-1 px-4 py-2 @md:px-5 @md:py-3">
        <IconButton onClick={onStats} title="Stats and session reviews">
          <BarChart3 size="1rem" />
        </IconButton>
        <IconButton onClick={onCharts} title="Charts (C)">
          <TableProperties size="1rem" />
        </IconButton>
        <IconButton onClick={onSettings} title="Settings">
          <SettingsIcon size="1rem" />
        </IconButton>
      </header>

      {/* Only the options scroll, so Start is always in view. */}
      <div className="flex min-h-0 flex-1 flex-col justify-center @md:pb-4">
        <div className="min-h-0 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-xl flex-col gap-7 px-4 pb-4 @md:gap-9 @md:px-6">
        <h1 className="text-3xl font-light tracking-tight">Joe’s Blackjack Trainer</h1>

        <div className="space-y-6">
          <div className="inline-grid grid-cols-2 gap-1 self-start rounded-lg bg-black/20 p-0.5">
            {(
              [
                ["training", "Training"],
                ["exercise", "Drills"],
              ] as const
            ).map(([id, name]) => (
              <button
                key={id}
                onClick={() => set("sessionType", id)}
                className={`rounded-md px-5 py-1.5 text-sm font-medium transition-colors ${
                  s.sessionType === id ? "bg-white text-zinc-900 shadow" : "text-white/60 hover:text-white"
                }`}
              >
                {name}
              </button>
            ))}
          </div>

          {/* Both panels share one grid cell so switching never changes the page height. */}
          <div className="grid">
            <div className={`[grid-area:1/1] ${training ? "" : "invisible"}`} aria-hidden={!training}>
              <div className={label}>Train</div>
              <div className="flex flex-wrap gap-2">
                {TRAIN_ASPECTS.map((a) => (
                  <Chip key={a.id} active={s.train[a.id]} onClick={() => set("train", { ...s.train, [a.id]: !s.train[a.id] })}>
                    {a.label}
                  </Chip>
                ))}
              </div>
            </div>
            <div className={`[grid-area:1/1] ${training ? "invisible" : ""}`} aria-hidden={training}>
              <div className={label}>Drill</div>
              <div className="flex flex-wrap gap-2">
                {EXERCISES.map((e) => (
                  <Chip key={e.id} active={s.exercise === e.id} onClick={() => set("exercise", e.id)}>
                    {e.label}
                  </Chip>
                ))}
              </div>
            </div>
          </div>

          <div className={`transition-opacity ${handsMatter ? "" : "pointer-events-none opacity-35"}`}>
            <div className={label}>
              Hands
            </div>
            <div className="flex flex-wrap gap-2">
              {HAND_TYPES.map((h) => (
                <Chip key={h.id} active={s.hands[h.id]} onClick={() => set("hands", { ...s.hands, [h.id]: !s.hands[h.id] })}>
                  {h.label}
                </Chip>
              ))}
            </div>
          </div>
          <div>
            <div className="mb-2 flex items-center justify-between gap-4">
              <div className={label.replace("mb-2 ", "")}>House rules</div>
              <EdgeMeter edge={houseEdge(s)} />
            </div>
            <div className="flex flex-wrap gap-2">
              {PRESETS.filter((p) => allPresets || p.main || p.id === preset?.id).map((p) => (
                <Chip
                  key={p.id}
                  active={preset?.id === p.id}
                  title={`${p.region}: ${p.blurb}. House edge ≈ ${fmtEdge(houseEdge(p.rules))}`}
                  onClick={() => setSettings({ ...s, ...p.rules, presetId: p.id })}
                >
                  {p.name}
                </Chip>
              ))}
              {!preset && (
                <Chip active onClick={onSettings}>
                  Custom
                </Chip>
              )}
              <button
                type="button"
                onClick={() => setAllPresets((x) => !x)}
                aria-expanded={allPresets}
                className="flex items-center gap-1 rounded-full px-2.5 py-1.5 text-sm text-white/45 hover:text-white"
              >
                {allPresets ? "Fewer" : `More (${PRESETS.filter((p) => !p.main && p.id !== preset?.id).length})`}
                <ChevronDown size="0.875rem" className={`transition-transform ${allPresets ? "rotate-180" : ""}`} />
              </button>
            </div>
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              {ruleTags(s).map((t) => (
                <span key={t} className="rounded-full bg-black/20 px-2.5 py-0.5 text-[0.6875rem] text-white/60">
                  {t}
                </span>
              ))}
              <button onClick={onSettings} className="ml-1 text-[0.6875rem] text-white/45 underline-offset-2 hover:text-white hover:underline">
                Edit rules
              </button>
            </div>
          </div>
        </div>

        {/* One label column; rows that don't apply dim rather than disappear, so nothing shifts. */}
        <div className="grid items-center justify-start justify-items-start gap-x-3 gap-y-1.5 text-sm *:even:mb-2 @md:grid-cols-[6rem_auto] @md:gap-y-3 @md:*:even:mb-0">
          <span className="text-white/45">Session</span>
          <Segmented
            value={s.sessionMode === "endless" ? "endless" : s.sessionMode === "timed" ? `t${s.sessionMinutes}` : `q${s.sessionQuestions}`}
            onChange={(v) => {
              if (v === "endless") setSettings({ ...s, sessionMode: "endless" });
              else if (v.startsWith("t")) setSettings({ ...s, sessionMode: "timed", sessionMinutes: Number(v.slice(1)) });
              else setSettings({ ...s, sessionMode: "questions", sessionQuestions: Number(v.slice(1)) });
            }}
            options={[
              { value: "endless", label: "Endless" },
              { value: "t2", label: "2m" },
              { value: "t5", label: "5m" },
              { value: "t10", label: "10m" },
              { value: "q25", label: "25" },
              { value: "q50", label: "50" },
              { value: "q100", label: "100" },
            ]}
          />

          <span className="text-white/45">Per hand</span>
          <Segmented
            value={s.decisionLimit}
            onChange={(v) => set("decisionLimit", v)}
            options={[0, 2, 3, 5, 10].map((n) => ({ value: n, label: n === 0 ? "Off" : `${n}s` }))}
          />

          <span className="text-white/45">Score</span>
          <Segmented
            value={s.scoreMode}
            // Points is about drilling the best decisions, so it starts on targeted hands;
            // bankroll is about results, so its cards are always dealt naturally.
            onChange={(v) => setSettings({ ...s, scoreMode: v, dealing: v === "points" ? "targeted" : "natural" })}
            options={[
              { value: "points", label: "Points" },
              { value: "bankroll", label: "Bankroll" },
            ]}
          />

          <span className={`text-white/45 transition-opacity ${bankrollMode ? "" : "opacity-40"}`}>Bankroll</span>
          <div className={`transition-opacity ${bankrollMode ? "" : "pointer-events-none opacity-30"}`} aria-disabled={!bankrollMode}>
            <Segmented
              value={s.bankroll}
              onChange={(v) => set("bankroll", v)}
              options={[100, 200, 500, 1000].map((n) => ({ value: n, label: fmtMoney(n) }))}
            />
          </div>

          <span className={`text-white/45 transition-opacity ${dealingOpen ? "" : "opacity-40"}`}>Dealing</span>
          <div
            className={`transition-opacity ${dealingOpen ? "" : "pointer-events-none opacity-30"}`}
            aria-disabled={!dealingOpen}
            title={bankrollMode ? "Bankroll sessions are always dealt naturally" : undefined}
          >
            <Segmented
              value={bankrollMode ? "natural" : s.dealing}
              onChange={(v) => set("dealing", v)}
              options={[
                { value: "targeted", label: "Targeted", title: "Deals the hand types you picked to practise, so every round is a decision" },
                { value: "natural", label: "Natural", title: "Deals straight from the shoe like a real table, so some rounds need no decision" },
              ]}
            />
          </div>

          <span className={`text-white/45 transition-opacity ${playOpen ? "" : "opacity-40"}`}>Decisions</span>
          <div
            className={`transition-opacity ${playOpen ? "" : "pointer-events-none opacity-30"}`}
            aria-disabled={!playOpen}
            title={playOpen ? undefined : "Hands are played out in training and bankroll sessions"}
          >
            <Segmented
              value={s.playThrough ? "all" : "first"}
              onChange={(v) => set("playThrough", v === "all")}
              options={[
                { value: "first", label: "First only", title: "Make the first decision; the rest of the hand is played for you" },
                { value: "all", label: "Whole hand", title: "Make every decision: each hit, and each hand after a split" },
              ]}
            />
          </div>

          <span className={`text-white/45 transition-opacity ${countingOpen ? "" : "opacity-40"}`}>Counting</span>
          <div
            className={`transition-opacity ${countingOpen ? "" : "pointer-events-none opacity-30"}`}
            aria-disabled={!countingOpen}
            title={countingOpen ? undefined : "Only used when cards are being counted"}
          >
            <Segmented
              value={s.system}
              onChange={(v) => set("system", v)}
              options={(Object.keys(SYSTEMS) as SystemId[]).map((id) => ({
                value: id,
                label: SYSTEM_SHORT[id] ?? SYSTEMS[id].name,
                title: `${SYSTEMS[id].name}${SYSTEMS[id].balanced ? "" : " (unbalanced)"}`,
              }))}
            />
          </div>
        </div>

        </div>
        </div>

        <div className="mx-auto flex w-full max-w-xl shrink-0 flex-wrap items-center gap-x-4 gap-y-2 px-4 py-4 @md:px-6">
          <button
            onClick={onStart}
            disabled={!canStart}
            className="flex items-center gap-2 rounded-xl bg-emerald-400 px-8 py-3 text-sm font-semibold text-emerald-950 shadow-lg shadow-emerald-500/30 hover:bg-emerald-300 disabled:opacity-30"
          >
            <Play size="0.9375rem" fill="currentColor" />
            Start
          </button>
          <button
            onClick={onStats}
            title={history.length ? `${history.length} sessions, best ${best.toLocaleString()} pts` : "No sessions yet"}
            className="flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-3 text-sm font-medium text-white/75 hover:border-white/30 hover:text-white"
          >
            <BarChart3 size="0.9375rem" />
            Stats
          </button>
          {(error || problem) && <span className="text-sm text-rose-300">{error ?? problem}</span>}
        </div>

      </div>
    </div>
  );
}

function BetStrategyPicker({
  s,
  onStart,
  onCancel,
  onSettings,
}: {
  s: Settings;
  onStart: (next: Settings) => void;
  onCancel: () => void;
  onSettings: () => void;
}) {
  const current = matchBetPreset(s);
  // Options: the presets, plus the user's own ramp when it isn't one of them.
  const options: { id: string; name: string; blurb: string; bet: Pick<Settings, "ramp" | "wongOut" | "wongOutBelow"> }[] = [
    ...BET_PRESETS,
    ...(current ? [] : [{ id: "custom", name: "Custom", blurb: "Your own ramp from Settings", bet: { ramp: s.ramp, wongOut: s.wongOut, wongOutBelow: s.wongOutBelow } }]),
  ];
  const [sel, setSel] = useState(current?.id ?? "custom");
  const choice = options.find((o) => o.id === sel) ?? options[0];
  const go = () => onStart(choice.id === "custom" ? s : { ...s, ...choice.bet, betPreset: choice.id });

  // Keys: 1–6 or arrows pick, Enter starts, Escape cancels. A ref keeps the listener current.
  const keyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    keyRef.current = (e: KeyboardEvent) => {
      const n = Number(e.key);
      if (n >= 1 && n <= options.length) setSel(options[n - 1].id);
      else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const i = options.findIndex((o) => o.id === sel);
        const next = (i + (e.key === "ArrowDown" ? 1 : -1) + options.length) % options.length;
        setSel(options[next].id);
      } else if (e.key === "Enter") go();
      else if (e.key === "Escape") onCancel();
      else return;
      e.preventDefault();
    };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keyRef.current(e);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const tc = ["≤1", "2", "3", "4", "5", "6+"];
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-[min(1.5rem,2vw)] backdrop-blur-[2px]" onMouseDown={onCancel}>
      <div
        className="@container max-h-full w-full max-w-lg overflow-y-auto rounded-2xl border border-white/10 bg-zinc-950 p-4 sm:p-6 text-white shadow-2xl"
        onMouseDown={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Choose a betting strategy"
      >
        <h2 className="text-lg font-medium">Choose your betting strategy</h2>
        <p className="mt-1 text-xs text-white/45">
          You&apos;ll place chips before each hand. One unit is ${s.unit}.
        </p>

        <div className="mt-5 space-y-2">
          {options.map((o, i) => {
            const on = o.id === sel;
            return (
              <button
                key={o.id}
                onClick={() => setSel(o.id)}
                onDoubleClick={() => onStart(o.id === "custom" ? s : { ...s, ...o.bet, betPreset: o.id })}
                className={`flex w-full flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border px-4 py-3 text-left transition-colors ${
                  on ? "border-emerald-300 bg-emerald-400/15" : "border-white/10 bg-white/[0.03] hover:border-white/25"
                }`}
              >
                {s.keyHints && <kbd className="pointer-coarse:hidden rounded bg-white/10 px-1.5 font-sans text-[0.625rem] text-white/55">{i + 1}</kbd>}
                <div className="min-w-0 flex-1 basis-40">
                  <div className={`text-sm font-medium ${on ? "text-emerald-100" : "text-white/90"}`}>{o.name}</div>
                  <div className="text-[0.6875rem] text-white/45">{o.blurb}</div>
                </div>
                <div className="flex shrink-0 gap-1">
                  {o.bet.ramp.map((u, k) => (
                    <div key={k} className="flex w-7 flex-col items-center rounded bg-black/30 py-0.5" title={`TC ${tc[k]}: ${u} unit${u === 1 ? "" : "s"}`}>
                      <span className="text-[0.5rem] text-white/35">{tc[k]}</span>
                      <span className="text-xs tabular-nums text-white/85">{u}</span>
                    </div>
                  ))}
                </div>
              </button>
            );
          })}
        </div>
        {choice.bet.wongOut && (
          <p className="mt-3 text-xs text-white/45">
            Sits out below a true count of {choice.bet.wongOutBelow > 0 ? "+" : ""}
            {choice.bet.wongOutBelow}.
          </p>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <button onClick={onSettings} className="text-xs text-white/50 underline-offset-2 hover:text-white hover:underline">
            Fine-tune in Settings
          </button>
          <div className="flex gap-2">
            <button onClick={onCancel} className="rounded-lg border border-white/15 px-4 py-2 text-sm text-white/70 hover:bg-white/10">
              Cancel
            </button>
            <button onClick={go} className="rounded-lg bg-emerald-400 px-5 py-2 text-sm font-semibold text-emerald-950 hover:bg-emerald-300">
              Start
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Summary({
  onReview,
  s,
  stats,
  accuracy,
  durationMs,
  best,
  onAgain,
  onHome,
}: {
  onReview?: () => void;
  s: Settings;
  stats: Stats;
  accuracy: number;
  durationMs: number;
  best: number;
  onAgain: () => void;
  onHome: () => void;
}) {
  const avg = stats.times.length ? stats.times.reduce((a, b) => a + b, 0) / stats.times.length : 0;
  const cats = Object.entries(stats.byCat) as [Category, { c: number; t: number }][];
  const bankroll = s.scoreMode === "bankroll";
  const net = stats.bank - s.bankroll;
  const heading = bankroll ? (stats.bank < s.unit ? "Busted" : net >= 0 ? "Walked away up" : "Walked away down") : stats.score >= best && stats.score > 0 ? "New best" : "Session complete";
  return (
    <div className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-8 px-4 py-8 sm:px-6 sm:py-12">
      <div>
        <div className="text-xs uppercase tracking-[0.2em] text-white/40">{heading}</div>
        <div className="mt-2 flex items-baseline gap-4">
          <span className="text-5xl font-light tabular-nums">{bankroll ? fmtMoney(stats.bank) : stats.score.toLocaleString()}</span>
          {bankroll && <span className={`text-lg tabular-nums ${net >= 0 ? "text-emerald-300" : "text-rose-300"}`}>{fmtMoney(net, true)}</span>}
        </div>
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(6.5rem,1fr))] gap-4 text-sm">
        {[
          ["Accuracy", `${accuracy}%`],
          ["Answered", `${stats.correct}/${stats.total}`],
          ["Best streak", String(stats.bestStreak)],
          ["Avg time", `${(avg / 1000).toFixed(1)}s`],
        ].map(([k, v]) => (
          <div key={k}>
            <div className="text-xs text-white/40">{k}</div>
            <div className="mt-1 tabular-nums">{v}</div>
          </div>
        ))}
      </div>
      {stats.decisions > 0 && (
        <div className="text-sm text-white/60">
          EV lost <span className="tabular-nums text-white">{fmtUnits(stats.evLost)}</span>
          <span className="ml-2 text-white/40">
            ({fmtMoney(stats.evLost * s.unit)} at ${s.unit}/unit over {stats.decisions} hands)
          </span>
        </div>
      )}
      {cats.length > 0 && (
        <div className="space-y-2">
          {cats.map(([k, v]) => {
            const pct = Math.round((v.c / v.t) * 100);
            return (
              <div key={k} className="flex items-center gap-3 text-xs">
                <span className="w-28 text-white/60">{CAT_LABEL[k]}</span>
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                  <div className={`h-full rounded-full ${pct >= 90 ? "bg-emerald-400" : pct >= 70 ? "bg-amber-300" : "bg-rose-400"}`} style={{ width: `${pct}%` }} />
                </div>
                <span className="w-10 text-right tabular-nums text-white/80">{pct}%</span>
                <span className="w-12 text-right tabular-nums text-white/35">
                  {v.c}/{v.t}
                </span>
              </div>
            );
          })}
        </div>
      )}
      {stats.mistakes.length > 0 && (
        <div>
          <div className="mb-2 text-[0.6875rem] uppercase tracking-[0.14em] text-white/35">Mistakes</div>
          <div className="max-h-48 space-y-1 overflow-y-auto pr-2 text-xs">
            {stats.mistakes.map((m, i) => (
              <div key={i} className="flex justify-between gap-4 border-b border-white/5 py-1.5">
                <span className="text-white/70">{m.explain}</span>
                <span className="shrink-0 text-rose-300/70">
                  you: {m.given}
                  {m.evLoss !== undefined && <span className="ml-2 text-white/40">−{fmtUnits(m.evLoss)}</span>}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="text-xs text-white/30">Session time {fmtTime(durationMs)}</div>
      <div className="flex flex-wrap gap-3">
        <button
          onClick={onAgain}
          className="flex items-center gap-2 rounded-xl bg-emerald-400 px-6 py-2.5 text-sm font-semibold text-emerald-950 shadow-lg shadow-emerald-500/30 hover:bg-emerald-300"
        >
          Again <CornerDownLeft size="0.9375rem" className="opacity-60" />
        </button>
        <button onClick={onHome} className="rounded-xl border border-white/15 px-6 py-2.5 text-sm text-white/70 hover:bg-white/10">
          Home
        </button>
        {onReview && (
          <button onClick={onReview} className="rounded-xl border border-white/15 px-6 py-2.5 text-sm text-white/70 hover:bg-white/10">
            Review session
          </button>
        )}
      </div>
    </div>
  );
}
