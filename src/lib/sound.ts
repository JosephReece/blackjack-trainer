/**
 * Sound effects synthesised with the Web Audio API: no audio files to ship.
 *
 * It all sounds like paper. Paper noise isn't a smooth hiss: it's hundreds of tiny snaps as fibres and creases
 * let go, so the raw material is a "crackle" buffer (random impulses, each ringing for a moment) mixed with soft
 * air. Filtering, speeding up and shaping the two gives slides, flips, tears and crumples. The tunes are a
 * punched-paper music box.
 */

export type SoundName =
  | "card" | "flip" | "sweep" | "shuffle" | "page" | "tear" | "crumple" | "pencil" | "snip"
  | "stamp" | "punch" | "print" | "chip" | "chips" | "correct" | "wrong" | "win" | "click" | "breeze" | "touch" | "tick" | "alarm";

interface Rustle {
  /** seconds */
  dur: number;
  gain: number;
  /** band centre, gliding to `to` */
  freq: number;
  to?: number;
  q?: number;
  /** how long it takes to reach full volume, as a share of dur */
  attack?: number;
  /** playback speed of the crackle: higher is stiffer paper */
  rate?: number;
  /** crackle instead of air: 0 a smooth slide, 1 all creases */
  crisp?: number;
}

class SoundFx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private air: AudioBuffer | null = null;
  private crackle: AudioBuffer | null = null;
  /** where sounds go: the master, or a quieter line into it while an ambient sound is being set up */
  private bus: GainNode | null = null;
  enabled = true;
  ambience = true;
  volume = 0.6;

  private audio() {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      const rate = this.ctx.sampleRate;
      const len = rate * 2;
      this.air = this.ctx.createBuffer(1, len, rate);
      const a = this.air.getChannelData(0);
      let low = 0;
      for (let i = 0; i < len; i++) {
        // Softer than white noise: a hand moving over a sheet.
        low = low * 0.55 + (Math.random() * 2 - 1) * 0.45;
        a[i] = low * 1.4;
      }
      this.crackle = this.ctx.createBuffer(1, len, rate);
      const c = this.crackle.getChannelData(0);
      for (let n = 0; n < 2600; n++) {
        const at = Math.floor(Math.random() * (len - 400));
        const amp = Math.random() ** 3 * (Math.random() < 0.5 ? 1 : -1);
        const f = 0.25 + Math.random() * 0.9;
        const decay = 18 + Math.random() * 90;
        for (let i = 0; i < 400; i++) c[at + i] += amp * Math.exp(-i / decay) * Math.sin(i * f);
      }
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
    this.master!.gain.value = this.volume;
    return this.ctx;
  }

  /** Configure from settings. Volume is 0–100. */
  configure(enabled: boolean, volume: number, ambience: boolean) {
    this.enabled = enabled;
    this.ambience = ambience;
    this.volume = Math.max(0, Math.min(1, volume / 100));
    if (this.master) this.master.gain.value = this.volume;
  }

  /**
   * Something on the table moving by itself. Quieter, and silent until the page has been touched:
   * browsers hold audio back until then, and would play everything missed at once.
   */
  ambient(name: SoundName, level = 0.4, delayMs = 0) {
    if (!this.ambience || !this.enabled || document.hidden || navigator.userActivation?.hasBeenActive === false) return;
    const ctx = this.audio();
    if (!ctx) return;
    this.bus = ctx.createGain();
    this.bus.gain.value = level;
    this.bus.connect(this.master!);
    this.play(name, delayMs);
    this.bus = null;
  }

  /** Play a sound, optionally after a delay in milliseconds. */
  play(name: SoundName, delayMs = 0) {
    if (!this.enabled || this.volume <= 0) return;
    const ctx = this.audio();
    if (!ctx) return;
    const t = ctx.currentTime + delayMs / 1000;
    const r = (a: number, b: number) => a + Math.random() * (b - a);
    switch (name) {
      case "card":
        // Slides out of the shoe, then taps down.
        this.rustle(t, { dur: 0.13, gain: 0.5, freq: r(2300, 2900), to: 4200, attack: 0.5, crisp: 0.25 });
        this.rustle(t + 0.12, { dur: 0.05, gain: 0.6, freq: 1500, crisp: 0.6, rate: 1.4 });
        this.thud(t + 0.12, 190, 0.04, 0.16);
        break;
      case "flip":
        this.rustle(t, { dur: 0.12, gain: 0.5, freq: 1800, to: 4600, attack: 0.7, crisp: 0.5 });
        this.rustle(t + 0.2, { dur: 0.06, gain: 0.7, freq: 1700, crisp: 0.7, rate: 1.3 });
        this.thud(t + 0.2, 170, 0.05, 0.2);
        break;
      case "sweep":
        this.rustle(t, { dur: 0.42, gain: 0.4, freq: 3400, to: 1300, attack: 0.35, crisp: 0.3 });
        this.rustle(t + 0.4, { dur: 0.07, gain: 0.45, freq: 1400, crisp: 0.6 });
        break;
      case "shuffle":
        // A riffle: card edges snapping past the thumb, speeding up.
        for (let i = 0, at = 0.18; i < 26; i++, at += 0.027 - i * 0.0005) this.rustle(t + at, { dur: 0.026, gain: 0.3 + i * 0.008, freq: r(2500, 3900), crisp: 0.75, rate: 1.7 });
        this.rustle(t + 0.8, { dur: 0.22, gain: 0.45, freq: 2600, to: 1500, attack: 0.3, crisp: 0.3 });
        break;
      case "page":
        this.rustle(t, { dur: 0.4, gain: 0.5, freq: 900, to: 3600, attack: 0.55, crisp: 0.35 });
        this.rustle(t + 0.1, { dur: 0.42, gain: 0.6, freq: 2600, to: 1500, attack: 0.3, crisp: 1, rate: 0.8 });
        break;
      case "tear":
        // Fibres giving way one after another, rising as the tear runs.
        this.rustle(t, { dur: 0.3, gain: 1, freq: 1500, to: 4800, attack: 0.15, crisp: 1, rate: 2.3, q: 0.5 });
        this.rustle(t, { dur: 0.3, gain: 0.35, freq: 3000, to: 6500, attack: 0.2, crisp: 0 });
        break;
      case "crumple":
        for (let i = 0; i < 4; i++) this.rustle(t + i * 0.075 + r(0, 0.03), { dur: r(0.09, 0.17), gain: r(0.6, 1), freq: r(1100, 2500), crisp: 1, rate: r(0.7, 1.2), attack: 0.2, q: 0.5 });
        break;
      case "pencil":
        this.rustle(t, { dur: 0.13, gain: 0.22, freq: 3000, to: 4300, attack: 0.4, crisp: 0.35, q: 2 });
        this.rustle(t + 0.12, { dur: 0.15, gain: 0.26, freq: 4200, to: 2700, attack: 0.3, crisp: 0.35, q: 2 });
        break;
      case "snip":
        this.rustle(t, { dur: 0.06, gain: 0.5, freq: 2600, to: 5200, attack: 0.7, crisp: 0.6, rate: 1.5 });
        this.thud(t + 0.06, 240, 0.03, 0.12);
        break;
      case "stamp":
        this.thud(t, 120, 0.11, 0.6);
        this.thud(t, 310, 0.03, 0.2);
        this.rustle(t + 0.005, { dur: 0.07, gain: 0.5, freq: 1300, crisp: 0.6 });
        break;
      case "punch":
        this.thud(t, 210, 0.05, 0.4);
        this.rustle(t, { dur: 0.04, gain: 0.7, freq: 2400, crisp: 0.8, rate: 1.5 });
        for (let i = 0; i < 12; i++) this.rustle(t + 0.12 + i * 0.05 + r(0, 0.04), { dur: 0.02, gain: 0.1, freq: r(3500, 6500), crisp: 0.5 });
        break;
      case "print":
        for (let i = 0; i < 13; i++) {
          this.rustle(t + i * 0.095, { dur: 0.06, gain: 0.3, freq: i % 2 ? 2100 : 2500, crisp: 0.5, q: 3 });
          this.thud(t + i * 0.095, 420, 0.02, 0.08);
        }
        break;
      case "chip":
        // Thick card on card: a dull knock.
        this.thud(t + 0.1, r(330, 390), 0.045, 0.36);
        this.rustle(t + 0.1, { dur: 0.035, gain: 0.4, freq: 1900, crisp: 0.6 });
        break;
      case "chips":
        [0, 0.055, 0.1].forEach((d, i) => {
          this.thud(t + d, 330 + i * 45 + r(0, 20), 0.045, 0.34);
          this.rustle(t + d, { dur: 0.035, gain: 0.4, freq: 1900 + i * 250, crisp: 0.6 });
        });
        break;
      case "correct":
        this.play("stamp", delayMs + 130);
        this.pluck(t + 0.2, 1046.5, 0.16);
        this.pluck(t + 0.29, 1568, 0.14);
        break;
      case "wrong":
        this.play("stamp", delayMs + 130);
        this.play("crumple", delayMs + 210);
        break;
      case "win":
        [1046.5, 1318.5, 1568, 2093].forEach((f, i) => this.pluck(t + i * 0.085, f, 0.15));
        break;
      case "breeze":
        // A draught across the table: air swelling past, with loose sheets fluttering in it.
        this.rustle(t, { dur: 2.1, gain: 0.3, freq: 320, to: 760, attack: 0.45, crisp: 0, q: 0.6 });
        this.rustle(t + 0.2, { dur: 1.5, gain: 0.1, freq: 1500, to: 2600, attack: 0.5, crisp: 0.1, q: 0.6 });
        for (let i = 0, at = 0.35; i < 13; i++, at += r(0.05, 0.12)) this.rustle(t + at, { dur: r(0.03, 0.07), gain: 0.3 * Math.sin(((i + 1) / 14) * Math.PI), freq: r(1300, 2600), crisp: 0.8, rate: r(0.8, 1.2), attack: 0.3 });
        break;
      case "touch":
        this.rustle(t, { dur: 0.06, gain: 0.35, freq: r(1900, 3000), to: 3600, attack: 0.4, crisp: 0.5 });
        break;
      case "tick":
        this.thud(t, 900, 0.018, 0.16);
        this.rustle(t, { dur: 0.02, gain: 0.25, freq: 3600, crisp: 0.7, rate: 1.6 });
        break;
      case "alarm":
        // The hammer going back and forth between two little bells.
        for (let i = 0; i < 12; i++) this.pluck(t + i * 0.052, i % 2 ? 2217 : 1865, 0.07);
        break;
      case "click":
        this.rustle(t, { dur: 0.035, gain: 0.35, freq: 2900, crisp: 0.7, rate: 1.5 });
        break;
    }
  }

  /** Paper moving: air and crackle through a gliding band. */
  private rustle(t: number, { dur, gain, freq, to = freq, q = 0.8, attack = 0.08, rate = 1, crisp = 0.5 }: Rustle) {
    const ctx = this.ctx!;
    const band = ctx.createBiquadFilter();
    band.type = "bandpass";
    band.Q.value = q;
    band.frequency.setValueAtTime(freq, t);
    band.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + Math.max(0.003, dur * attack));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    band.connect(g).connect(this.bus ?? this.master!);
    for (const [buffer, level] of [[this.air, (1 - crisp) * 0.9], [this.crackle, crisp * 1.6]] as const) {
      if (level <= 0) continue;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.playbackRate.value = rate;
      const mix = ctx.createGain();
      mix.gain.value = level;
      src.connect(mix).connect(band);
      src.start(t, Math.random() * 1.2, (dur + 0.02) * rate);
    }
  }

  /** The table underneath: a short, falling knock. */
  private thud(t: number, freq: number, dur: number, gain: number) {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.55, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.bus ?? this.master!);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  /** One tooth of a music box comb: a pure note with a glassy overtone that dies first. */
  private pluck(t: number, freq: number, gain: number) {
    const ctx = this.ctx!;
    for (const [mult, level, dur] of [[1, 1, 0.7], [3.93, 0.28, 0.16]] as const) {
      const osc = ctx.createOscillator();
      osc.frequency.value = freq * mult;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(gain * level, t + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g).connect(this.bus ?? this.master!);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    }
  }
}

export const sfx = new SoundFx();
