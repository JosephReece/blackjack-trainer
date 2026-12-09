"use client";

import { useState } from "react";
import { CARD_BACKS, FELTS, BackPattern, CardBack, CardFace, Felt, feltVars } from "@/lib/palette";
import { CardLookContext, PlayingCard } from "./PlayingCard";
import { sfx } from "@/lib/sound";
import { SYSTEMS, SystemId, ROUNDING_LABEL, Rounding } from "@/lib/counting";
import { BET_PRESETS, DEFAULT_SETTINGS, EXERCISES, HAND_TYPES, Settings, TRAIN_ASPECTS, fmtEdge, houseEdge, matchBetPreset } from "@/lib/settings";
import { Chip, Row, Section, Segmented, Stepper, Toggle } from "./controls";

const TC_LABELS = ["≤1", "2", "3", "4", "5", "6+"];

const UI_SCALES = [0.6, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 1, 1.05, 1.1, 1.15, 1.2, 1.25, 1.3, 1.4, 1.5, 1.6, 1.75, 2];

export function SettingsPanel({
  settings: s,
  onChange,
  onClose,
  onResetSession,
  onClearHistory,
  inSession,
  uiScale,
  onUiScale,
}: {
  settings: Settings;
  /** the scale showing now, which may still be waiting to be confirmed */
  uiScale: number;
  onUiScale: (v: number) => void;
  onChange: (s: Settings) => void;
  onClose: () => void;
  onResetSession: () => void;
  onClearHistory: () => void;
  inSession: boolean;
}) {
  const [clearArmed, setClearArmed] = useState(false);
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => onChange({ ...s, [k]: v });
  const balanced = SYSTEMS[s.system].balanced;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" onMouseDown={onClose}>
      <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" />
      <aside
        className="relative safe-area flex h-full w-full max-w-md flex-col border-l border-white/10 bg-zinc-950 text-white shadow-2xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between border-b border-white/10 px-4 py-4 sm:px-6">
          <h2 className="text-sm font-medium">Settings</h2>
          <button onClick={onClose} className="rounded-md px-2 py-1 text-sm text-white/50 hover:bg-white/10 hover:text-white">
            Done <span className="ml-1 text-white/30">Esc</span>
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
          <Section title="Session type">
            <Row label="Type">
              <Segmented
                value={s.sessionType}
                onChange={(v) => set("sessionType", v)}
                options={[
                  { value: "training", label: "Training" },
                  { value: "exercise", label: "Drills" },
                ]}
              />
            </Row>
            {s.sessionType === "training" ? (
              <div className="flex flex-wrap gap-2">
                {TRAIN_ASPECTS.map((d) => (
                  <Chip key={d.id} active={s.train[d.id]} onClick={() => set("train", { ...s.train, [d.id]: !s.train[d.id] })}>
                    {d.label}
                  </Chip>
                ))}
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {EXERCISES.map((d) => (
                  <Chip key={d.id} active={s.exercise === d.id} onClick={() => set("exercise", d.id)}>
                    {d.label}
                  </Chip>
                ))}
              </div>
            )}
          </Section>

          <Section title="Training table" note="Training deals every card from one shoe, so the count is real.">
            <Row
              label="Dealing"
              hint={s.scoreMode === "bankroll" ? "Bankroll sessions are always dealt naturally" : "Natural deals every round off the top"}
            >
              <div className={s.scoreMode === "bankroll" ? "pointer-events-none opacity-40" : ""}>
                <Segmented
                  value={s.scoreMode === "bankroll" ? "natural" : s.dealing}
                  onChange={(v) => set("dealing", v)}
                  options={[
                    { value: "targeted", label: "Targeted" },
                    { value: "natural", label: "Natural" },
                  ]}
                />
              </div>
            </Row>
            <Row label="Other players' cards" hint="Extra cards per hand to count">
              <Stepper value={s.otherCards} min={0} max={10} onChange={(v) => set("otherCards", v)} />
            </Row>
            <Row label="Count check every" hint="When count tracking is on">
              <Stepper value={s.countCheckEvery} min={0} max={30} onChange={(v) => set("countCheckEvery", v)} format={(v) => (v === 0 ? "Off" : `${v} hands`)} />
            </Row>
          </Section>

          <Section title="Hands" note="Which hands are dealt for strategy and deviation practice.">
            <div className="flex flex-wrap gap-2">
              {HAND_TYPES.map((d) => (
                <Chip key={d.id} active={s.hands[d.id]} onClick={() => set("hands", { ...s.hands, [d.id]: !s.hands[d.id] })}>
                  {d.label}
                </Chip>
              ))}
            </div>
            <Row label="Skip trivial hands" hint="No hard 5–7, hard 18+, soft 20, 10-10">
              <Toggle value={s.skipTrivial} onChange={(v) => set("skipTrivial", v)} />
            </Row>
            <Row label="Close calls" hint="Accept a play that gives up at most this much EV">
              <Segmented
                value={s.leewayU}
                onChange={(v) => set("leewayU", v)}
                options={[
                  { value: 0, label: "Off" },
                  { value: 0.005, label: "0.005u" },
                  { value: 0.01, label: "0.01u" },
                  { value: 0.02, label: "0.02u" },
                  { value: 0.05, label: "0.05u" },
                ]}
              />
            </Row>
            <Row label="Include 3-card hands" hint="Can't double, split or surrender">
              <Toggle value={s.multiCard} onChange={(v) => set("multiCard", v)} />
            </Row>
          </Section>

          <Section title="Table rules" note={`House edge with perfect basic strategy ≈ ${fmtEdge(houseEdge(s))}`}>
            <Row label="Decks">
              <Segmented value={s.decks} onChange={(v) => set("decks", v)} options={[1, 2, 4, 6, 8].map((n) => ({ value: n, label: String(n) }))} />
            </Row>
            <Row label="Dealer soft 17">
              <Segmented
                value={s.h17 ? "h" : "s"}
                onChange={(v) => set("h17", v === "h")}
                options={[
                  { value: "s", label: "Stands" },
                  { value: "h", label: "Hits" },
                ]}
              />
            </Row>
            <Row label="Double after split">
              <Toggle value={s.das} onChange={(v) => set("das", v)} />
            </Row>
            <Row label="Late surrender">
              <Toggle value={s.surrender} onChange={(v) => set("surrender", v)} />
            </Row>
            <Row label="Blackjack pays">
              <Segmented
                value={s.bjPays}
                onChange={(v) => set("bjPays", v)}
                options={[
                  { value: "3:2", label: "3:2" },
                  { value: "6:5", label: "6:5" },
                ]}
              />
            </Row>
            <Row
              label="Hole card"
              hint={!s.enhc ? "Checks for blackjack first" : s.obo ? "Blackjack takes original bet" : "Blackjack takes every bet"}
            >
              <Segmented
                value={!s.enhc ? "peek" : s.obo ? "obo" : "all"}
                onChange={(v) => onChange({ ...s, enhc: v !== "peek", obo: v === "obo" })}
                options={[
                  { value: "peek", label: "Peek", title: "The dealer checks for blackjack before you act" },
                  { value: "all", label: "No peek", title: "No hole card: a dealer blackjack takes doubles and splits too" },
                  { value: "obo", label: "No peek, OBO", title: "No hole card, but a dealer blackjack takes only the original bet" },
                ]}
              />
            </Row>
            <Row label="Double on">
              <Segmented
                value={s.doubleOn}
                onChange={(v) => set("doubleOn", v)}
                options={[
                  { value: "any", label: "Any two" },
                  { value: "9-11", label: "9–11" },
                  { value: "10-11", label: "10–11" },
                ]}
              />
            </Row>
            <Row label="Split up to">
              <Segmented
                value={s.splitHands}
                onChange={(v) => set("splitHands", v)}
                options={[2, 3, 4].map((n) => ({ value: n, label: `${n} hands` }))}
              />
            </Row>
            <Row label="Resplit aces" hint={s.splitHands > 2 ? undefined : "Needs more than 2 hands"}>
              <Toggle value={s.resplitAces} onChange={(v) => set("resplitAces", v)} disabled={s.splitHands <= 2} />
            </Row>
            <Row label="Hit split aces" hint="Otherwise one card each">
              <Toggle value={s.hitSplitAces} onChange={(v) => set("hitSplitAces", v)} />
            </Row>
            <Row label="Penetration">
              <Stepper value={s.penetration} min={0.5} max={0.9} step={0.05} onChange={(v) => set("penetration", v)} format={(v) => `${Math.round(v * 100)}%`} />
            </Row>
          </Section>

          <Section
            title="Deviations"
            note="Index plays are worked out from expected value for your table rules: wherever the count makes a different play the best one. Pick a true count on the Charts page to see them."
          >
            <Row label="Insurance">
              <Toggle value={s.insurance} onChange={(v) => set("insurance", v)} />
            </Row>
            <Row label="Index range" hint="Only practise these indices">
              <div className="flex items-center gap-2">
                <Stepper value={s.devMin} min={-5} max={Math.min(0, s.devMax)} onChange={(v) => set("devMin", v)} format={(v) => (v > 0 ? `+${v}` : String(v))} />
                <span className="text-xs text-white/35">to</span>
                <Stepper value={s.devMax} min={Math.max(0, s.devMin)} max={8} onChange={(v) => set("devMax", v)} format={(v) => (v > 0 ? `+${v}` : String(v))} />
              </div>
            </Row>
            <Row label="True count range" hint="± around each index">
              <Stepper value={s.tcSpread} min={1} max={6} onChange={(v) => set("tcSpread", v)} format={(v) => `±${v}`} />
            </Row>
          </Section>

          <Section title="Counting">
            <Row label="System">
              <select
                value={s.system}
                onChange={(e) => set("system", e.target.value as SystemId)}
                className="rounded-lg border border-white/10 bg-zinc-900 px-2 py-1 text-xs text-white"
              >
                {(Object.keys(SYSTEMS) as SystemId[]).map((k) => (
                  <option key={k} value={k}>
                    {SYSTEMS[k].name}
                    {SYSTEMS[k].balanced ? "" : " (unbalanced)"}
                  </option>
                ))}
              </select>
            </Row>
            <Row label="True count rounding">
              <Segmented
                value={s.rounding}
                onChange={(v) => set("rounding", v as Rounding)}
                options={(Object.keys(ROUNDING_LABEL) as Rounding[]).map((k) => ({ value: k, label: ROUNDING_LABEL[k] }))}
              />
            </Row>
            <Row label="Deck estimation">
              <Segmented
                value={s.deckStep}
                onChange={(v) => set("deckStep", v)}
                options={[
                  { value: 1, label: "Full" },
                  { value: 0.5, label: "Half" },
                  { value: 0.25, label: "Quarter" },
                ]}
              />
            </Row>
            <Row label="Cards per card flash">
              <Stepper value={s.flashCards} min={3} max={52} onChange={(v) => set("flashCards", v)} />
            </Row>
            <Row label="Flash speed" hint="Per card group">
              <Stepper value={s.flashSpeed} min={150} max={2500} step={50} onChange={(v) => set("flashSpeed", v)} format={(v) => `${(v / 1000).toFixed(2)}s`} />
            </Row>
            <Row label="Cards at once">
              <Segmented value={s.flashGroup} onChange={(v) => set("flashGroup", v)} options={[1, 2, 3, 4].map((n) => ({ value: n, label: String(n) }))} />
            </Row>
            <Row label="Continuous shoe" hint="Card flash count carries over between rounds">
              <Toggle value={s.countContinuous} onChange={(v) => set("countContinuous", v)} />
            </Row>
            <Row label="Ask true count after count" hint={balanced ? undefined : "Balanced systems only"}>
              <Toggle value={s.askTcAfterCount} onChange={(v) => set("askTcAfterCount", v)} disabled={!balanced} />
            </Row>
          </Section>

          <Section title="Bet spread" note={`Spread 1–${Math.max(...s.ramp)}, max bet $${Math.max(...s.ramp) * s.unit}`}>
            <div>
              <div className="mb-2 text-sm text-white/85">Strategy</div>
              <div className="flex flex-wrap gap-2">
                {BET_PRESETS.map((p) => (
                  <Chip key={p.id} active={matchBetPreset(s)?.id === p.id} onClick={() => onChange({ ...s, ...p.bet, betPreset: p.id })}>
                    {p.name}
                  </Chip>
                ))}
                {!matchBetPreset(s) && (
                  <Chip active onClick={() => undefined}>
                    Custom
                  </Chip>
                )}
              </div>
              <p className="mt-2 text-xs text-white/35">Pick a starting point, then fine-tune the ramp below. Any change makes it Custom.</p>
            </div>
            <Row label="Unit size">
              <Stepper value={s.unit} min={5} max={500} step={5} onChange={(v) => set("unit", v)} format={(v) => `$${v}`} />
            </Row>
            <div className="grid grid-cols-6 gap-1.5">
              {s.ramp.map((u, i) => (
                <label key={i} className="flex flex-col items-center gap-1 rounded-lg bg-white/5 py-2">
                  <span className="text-[0.625rem] text-white/40">TC {TC_LABELS[i]}</span>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={u}
                    onChange={(e) => {
                      const r = [...s.ramp];
                      r[i] = Math.max(1, Math.min(100, Number(e.target.value) || 1));
                      set("ramp", r);
                    }}
                    className="w-full bg-transparent text-center text-sm tabular-nums outline-none"
                  />
                </label>
              ))}
            </div>
            <Row label="Wong out" hint="Sit out when the count turns against you">
              <Toggle value={s.wongOut} onChange={(v) => set("wongOut", v)} />
            </Row>
            <Row label="Keep enough to double" hint="Bankroll mode: the right bet leaves at least as much behind">
              <Toggle value={s.keepDoubleReserve} onChange={(v) => set("keepDoubleReserve", v)} />
            </Row>
            <Row
              label="Wong-out threshold"
              hint={
                s.wongOut
                  ? `Sit out at TC ${s.wongOutBelow - 1 > 0 ? "+" : ""}${s.wongOutBelow - 1} or lower, play again at ${s.wongOutBelow > 0 ? "+" : ""}${s.wongOutBelow}`
                  : "Turn on Wong out to use it"
              }
            >
              <div className={s.wongOut ? "" : "pointer-events-none opacity-30"}>
                <Stepper value={s.wongOutBelow} min={-5} max={5} onChange={(v) => set("wongOutBelow", v)} format={(v) => `TC < ${v > 0 ? "+" : ""}${v}`} />
              </div>
            </Row>
          </Section>

          <Section
            title="Scoring"
            note={
              s.scoreMode === "points"
                ? "Points reward speed and streaks and are tracked over time."
                : "Hands are dealt out with your choices; bet-spread answers set the wager and count mistakes cost one unit. The session ends if you go broke."
            }
          >
            <Row label="Mode">
              <Segmented
                value={s.scoreMode}
                onChange={(v) => onChange({ ...s, scoreMode: v, dealing: v === "points" ? "targeted" : "natural" })}
                options={[
                  { value: "points", label: "Points" },
                  { value: "bankroll", label: "Bankroll" },
                ]}
              />
            </Row>
            {s.scoreMode === "bankroll" && (
              <Row label="Starting bankroll" hint={`Unit size $${s.unit} (set in Bet spread)`}>
                <Stepper value={s.bankroll} min={50} max={50000} step={50} onChange={(v) => set("bankroll", v)} format={(v) => `$${v.toLocaleString()}`} />
              </Row>
            )}
          </Section>

          <Section title="Timer">
            <Row label="Session">
              <Segmented
                value={s.sessionMode}
                onChange={(v) => set("sessionMode", v)}
                options={[
                  { value: "endless", label: "Endless" },
                  { value: "timed", label: "Timed" },
                  { value: "questions", label: "Count" },
                ]}
              />
            </Row>
            {s.sessionMode === "timed" && (
              <Row label="Length">
                <Stepper value={s.sessionMinutes} min={1} max={60} onChange={(v) => set("sessionMinutes", v)} format={(v) => `${v} min`} />
              </Row>
            )}
            {s.sessionMode === "questions" && (
              <Row label="Questions">
                <Stepper value={s.sessionQuestions} min={5} max={500} step={5} onChange={(v) => set("sessionQuestions", v)} />
              </Row>
            )}
            <Row label="Time per decision" hint="Running out counts as wrong">
              <Stepper value={s.decisionLimit} min={0} max={30} step={0.5} onChange={(v) => set("decisionLimit", v)} format={(v) => (v === 0 ? "Off" : `${v}s`)} />
            </Row>
            <Row label="Extra time to bet" hint="Added to the per-decision limit when placing chips">
              <Stepper value={s.betLeeway} min={0} max={15} onChange={(v) => set("betLeeway", v)} format={(v) => (v === 0 ? "None" : `+${v}s`)} />
            </Row>
            <Row label="Show clock">
              <Toggle value={s.showClock} onChange={(v) => set("showClock", v)} />
            </Row>
          </Section>

          <Section title="Feedback & display">
            <Row label="UI scale" hint="Text, buttons and cards">
              <select
                aria-label="UI scale"
                value={uiScale}
                onChange={(e) => onUiScale(Number(e.target.value))}
                className="rounded-lg border border-white/10 bg-zinc-900 px-2 py-1 text-xs text-white"
              >
                {UI_SCALES.map((n) => (
                  <option key={n} value={n}>
                    {Math.round(n * 100)}%
                  </option>
                ))}
              </select>
            </Row>
            <Row label="Auto-advance delay">
              <Stepper value={s.autoAdvanceMs} min={0} max={3000} step={100} onChange={(v) => set("autoAdvanceMs", v)} format={(v) => `${(v / 1000).toFixed(1)}s`} />
            </Row>
            <Row label="Stop on mistakes" hint="Wait for Space before next">
              <Toggle value={s.pauseOnMistake} onChange={(v) => set("pauseOnMistake", v)} />
            </Row>
            <Row label="Show explanations">
              <Toggle value={s.showExplanations} onChange={(v) => set("showExplanations", v)} />
            </Row>
            <Row label="Keyboard hints">
              <Toggle value={s.keyHints} onChange={(v) => set("keyHints", v)} />
            </Row>
            <Row label="Hide score until hover">
              <Toggle value={s.zenHud} onChange={(v) => set("zenHud", v)} />
            </Row>
          </Section>

          <Section title="Reset">
            <div className="flex flex-wrap gap-2">
              {inSession && (
                <button onClick={onResetSession} className="rounded-lg bg-white/10 px-3 py-1.5 text-xs hover:bg-white/15">
                  Restart session
                </button>
              )}
              <button onClick={() => onChange({ ...DEFAULT_SETTINGS })} className="rounded-lg bg-white/10 px-3 py-1.5 text-xs hover:bg-white/15">
                Restore default settings
              </button>
              <button
                onClick={() => {
                  if (clearArmed) {
                    onClearHistory();
                    setClearArmed(false);
                  } else setClearArmed(true);
                }}
                onMouseLeave={() => setClearArmed(false)}
                className="rounded-lg bg-red-500/15 px-3 py-1.5 text-xs text-red-300 hover:bg-red-500/25"
              >
                {clearArmed ? "Click again to delete all sessions" : "Clear all history"}
              </button>
            </div>
          </Section>

          <Section title="Sound & animation" note="Press M during a session to mute or unmute.">
            <Row label="Sound effects">
              <Toggle value={s.sound} onChange={(v) => set("sound", v)} />
            </Row>
            <Row label="Volume">
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={s.volume}
                  disabled={!s.sound}
                  onChange={(e) => set("volume", Number(e.target.value))}
                  onPointerUp={() => sfx.play("card")}
                  className="w-28 accent-emerald-400 disabled:opacity-30"
                  aria-label="Volume"
                />
                <span className="w-8 text-right text-xs tabular-nums text-white/60">{s.volume}</span>
              </div>
            </Row>
            <Row label="Card animations">
              <Segmented
                value={s.animations}
                onChange={(v) => set("animations", v)}
                options={[
                  { value: "off", label: "Off" },
                  { value: "fast", label: "Fast" },
                  { value: "normal", label: "Normal" },
                ]}
              />
            </Row>
          </Section>

          <Section title="Table & cards">
            <div className="flex items-center justify-center gap-1.5 rounded-xl bg-felt sm:gap-3 py-5 shadow-inner" style={feltVars(s.felt)}>
              <PlayingCard size="sm" />
              <PlayingCard size="sm" card={{ rank: "A", suit: "s" }} />
              <PlayingCard size="sm" card={{ rank: "K", suit: "h" }} />
              <PlayingCard size="sm" card={{ rank: "7", suit: "d" }} />
              <PlayingCard size="sm" card={{ rank: "T", suit: "c" }} />
            </div>
            <Row label="Table felt">
              <Swatches
                value={s.felt}
                onChange={(v) => set("felt", v)}
                options={(Object.keys(FELTS) as Felt[]).map((k) => ({ value: k, label: FELTS[k].label, color: FELTS[k].stops[1] }))}
              />
            </Row>
            <Row label="Card back">
              <Swatches
                value={s.cardBack}
                onChange={(v) => set("cardBack", v)}
                options={(Object.keys(CARD_BACKS) as CardBack[]).map((k) => ({ value: k, label: CARD_BACKS[k].label, color: CARD_BACKS[k].colors[1] }))}
              />
            </Row>
            <Row label="Back pattern">
              <Segmented
                value={s.backPattern}
                onChange={(v) => set("backPattern", v as BackPattern)}
                options={[
                  { value: "stripes", label: "Stripes" },
                  { value: "diamonds", label: "Diamonds" },
                  { value: "plain", label: "Plain" },
                ]}
              />
            </Row>
            <div>
              <div className="mb-2 text-sm text-white/85">Card faces</div>
              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    ["classic", "Classic"],
                    ["large", "Large"],
                    ["minimal", "Minimal"],
                    ["jumbo", "Jumbo"],
                    ["block", "Colour block"],
                    ["muted", "Muted"],
                    ["tile", "Tile"],
                  ] as [CardFace, string][]
                ).map(([v, name]) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => set("cardFace", v)}
                    className={`flex flex-col items-center gap-1.5 rounded-lg border px-1 pb-1.5 pt-2 text-[0.6875rem] transition-colors ${
                      s.cardFace === v ? "border-white bg-white/15 text-white" : "border-white/10 text-white/55 hover:border-white/30 hover:text-white"
                    }`}
                  >
                    <CardLookContext.Provider value={{ fourColor: s.fourColor, back: s.cardBack, pattern: s.backPattern, face: v }}>
                      <PlayingCard size="sm" card={{ rank: "K", suit: "h" }} />
                    </CardLookContext.Provider>
                    {name}
                  </button>
                ))}
              </div>
            </div>
            <Row label="Four-colour deck" hint="Blue diamonds, green clubs">
              <Toggle value={s.fourColor} onChange={(v) => set("fourColor", v)} />
            </Row>
          </Section>
        </div>
      </aside>
    </div>
  );
}

function Swatches<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string; color: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex gap-1.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          title={o.label}
          aria-label={o.label}
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={`h-6 w-6 rounded-full border-2 transition-transform hover:scale-110 ${
            o.value === value ? "border-white ring-2 ring-white/30" : "border-white/20"
          }`}
          style={{ background: o.color }}
        />
      ))}
    </div>
  );
}
