/**
 * Sound effects synthesised with the Web Audio API: no audio files to ship.
 * Every sound is a few milliseconds of shaped noise or tone.
 */

export type SoundName = "card" | "flip" | "chip" | "chips" | "correct" | "wrong" | "win" | "shuffle" | "click";

class SoundFx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  enabled = true;
  volume = 0.6;

  private audio() {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      // One second of white noise, reused for every "papery" sound.
      const len = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
    this.master!.gain.value = this.volume;
    return this.ctx;
  }

  /** Configure from settings. Volume is 0–100. */
  configure(enabled: boolean, volume: number) {
    this.enabled = enabled;
    this.volume = Math.max(0, Math.min(1, volume / 100));
    if (this.master) this.master.gain.value = this.volume;
  }

  /** Play a sound, optionally after a delay in milliseconds. */
  play(name: SoundName, delayMs = 0) {
    if (!this.enabled || this.volume <= 0) return;
    const ctx = this.audio();
    if (!ctx) return;
    const t = ctx.currentTime + delayMs / 1000;
    switch (name) {
      case "card":
        this.flick(t, 2600 + Math.random() * 900, 0.055, 0.55);
        break;
      case "flip":
        this.flick(t, 2000, 0.04, 0.4);
        this.flick(t + 0.05, 3200, 0.05, 0.5);
        break;
      case "shuffle":
        for (let i = 0; i < 14; i++) this.flick(t + i * 0.035 + Math.random() * 0.01, 2200 + Math.random() * 1600, 0.04, 0.35);
        break;
      case "chip":
        // One chip set down on the felt.
        this.ping(t, 2900 + Math.random() * 500, 0.06, 0.2);
        this.flick(t, 5000, 0.02, 0.22);
        break;
      case "chips":
        // Clay chips: a few bright, short knocks.
        [0, 0.045, 0.08].forEach((d, i) => {
          this.ping(t + d, 3100 + i * 380 + Math.random() * 200, 0.07, 0.22);
          this.flick(t + d, 5200, 0.025, 0.25);
        });
        break;
      case "correct":
        this.tone(t, 880, 0.16, 0.18, "sine");
        this.tone(t + 0.09, 1318.5, 0.22, 0.16, "sine");
        break;
      case "wrong":
        this.tone(t, 196, 0.22, 0.22, "triangle", 130);
        break;
      case "win":
        [523.25, 659.25, 783.99].forEach((f, i) => this.tone(t + i * 0.08, f, 0.22, 0.14, "sine"));
        break;
      case "click":
        this.flick(t, 4000, 0.015, 0.25);
        break;
    }
  }

  /** Filtered noise burst: card slides, flips and chip clacks. */
  private flick(t: number, freq: number, dur: number, gain: number) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const band = ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = freq;
    band.Q.value = 0.9;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(band).connect(g).connect(this.master!);
    src.start(t, Math.random() * 0.5, dur + 0.02);
  }

  /** Short pitched knock. */
  private ping(t: number, freq: number, dur: number, gain: number) {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.master!);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  /** Soft musical tone, optionally gliding to another pitch. */
  private tone(t: number, freq: number, dur: number, gain: number, type: OscillatorType, glideTo?: number) {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.master!);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }
}

export const sfx = new SoundFx();
