/**
 * Background music: one track for the menus and one for a session, fading from one to the other.
 * The songs are Kevin MacLeod's, under CC BY 4.0, so they have to stay credited (see CreditsView).
 */

const SONGS = {
  menu: new URL("../music/lobby-time.mp3", import.meta.url).href,
  game: new URL("../music/cool-vibes.mp3", import.meta.url).href,
};
export type Song = keyof typeof SONGS;

const FADE = 1.6; // seconds

class Music {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private decks: Partial<Record<Song, { el: HTMLAudioElement; gain: GainNode; stop?: ReturnType<typeof setTimeout> }>> = {};
  private song: Song = "menu";
  private on = false;
  private volume = 0;

  /** Configure from settings. Volume is 0–100. */
  configure(on: boolean, volume: number) {
    this.on = on && volume > 0;
    this.volume = Math.max(0, Math.min(1, volume / 100));
    if (this.master) this.master.gain.value = this.volume;
    this.update();
  }

  play(song: Song) {
    this.song = song;
    this.update();
  }

  /** Carry on from a press or a return to the window. Browsers hold sound back until the page has been used. */
  wake = () => {
    if (this.on && (this.ctx?.state !== "running" || this.decks[this.song]?.el.paused !== false)) this.update();
  };

  update = () => {
    const now = this.on && !document.hidden ? this.song : null;
    for (const song of Object.keys(this.decks) as Song[]) if (song !== now) this.fadeOut(song);
    if (!now) return;
    const deck = this.deck(now);
    if (!deck) return;
    clearTimeout(deck.stop);
    deck.stop = undefined;
    if (this.ctx!.state !== "running") void this.ctx!.resume();
    // Refused until the page has been used, or while the song is still loading; either way it's tried again.
    if (deck.el.src) deck.el.play().catch(() => {});
    this.fade(deck.gain, 1);
  };

  private fadeOut(song: Song) {
    const deck = this.decks[song]!;
    if (deck.stop || deck.el.paused) return;
    this.fade(deck.gain, 0);
    deck.stop = setTimeout(() => {
      deck.stop = undefined;
      deck.el.pause();
    }, FADE * 1000);
  }

  private fade({ gain }: GainNode, to: number) {
    const t = this.ctx!.currentTime;
    const from = gain.value;
    gain.cancelScheduledValues(t);
    gain.setValueAtTime(from, t);
    gain.linearRampToValueAtTime(to, t + FADE * Math.abs(to - from));
  }

  private deck(song: Song) {
    const ready = this.decks[song];
    if (ready) return ready;
    if (!this.ctx) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.ctx.destination);
    }
    const el = new Audio();
    el.loop = true;
    // Through the mixer rather than the element's own volume, which iPhones ignore.
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    this.ctx.createMediaElementSource(el).connect(gain).connect(this.master!);
    // Loaded whole: the desktop app's own file server can't always stream sound to the page.
    fetch(SONGS[song])
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
      .then((b) => {
        el.src = URL.createObjectURL(new Blob([b], { type: "audio/mpeg" }));
        this.update();
      })
      .catch(() => {
        // No music is no reason to stop the game. Try again the next time it's wanted.
        delete this.decks[song];
      });
    return (this.decks[song] = { el, gain });
  }
}

export const music = new Music();
