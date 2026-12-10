import gsap from "gsap";
import { Physics2DPlugin } from "gsap/Physics2DPlugin";
import { sfx } from "./sound";

/**
 * Every animation in the app, in GSAP. Paper has rules: it's stiff, so it pivots on an edge or a fold rather
 * than stretching; it's light, so it flutters and settles instead of bouncing; and the higher it's lifted the
 * softer and further away its shadow falls (--lift, read by .paper and the cards).
 */
gsap.registerPlugin(Physics2DPlugin);
// After a slow frame, carry on from where things were instead of skipping to where they'd be.
gsap.ticker.lagSmoothing(120, 40);
// Keep a moved piece on its own layer. By default it's flattened again after each move, and big sheets are slow to redraw.
gsap.config({ force3D: true, nullTargetWarn: false });

type Level = "off" | "fast" | "normal";
let level: Level = "normal";

export function setMotion(v: Level) {
  level = v;
}

const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Duration multiplier, or 0 when nothing should move. */
export const pace = () => (level === "off" || reduced() ? 0 : level === "fast" ? 0.55 : 1);

const all = (root: ParentNode, sel: string) => [...root.querySelectorAll<HTMLElement>(sel)];

/** Anything that hides the screen must finish on time, even if the browser is barely drawing frames. */
const finishWithin = (t: gsap.core.Animation, ms: number) => void setTimeout(() => t.parent && t.progress() < 1 && t.progress(1), ms);

interface Spot {
  key: string;
  id?: string;
  x: number;
  y: number;
  width: number;
  opacity: number;
}
const findSpots = () =>
  all(document, "[data-spot]").map((el) => {
    const r = el.getBoundingClientRect();
    return { el, key: el.dataset.spot!, id: el.dataset.id, x: r.left + r.width / 2, y: r.top + r.height / 2, width: el.offsetWidth, opacity: Number(getComputedStyle(el).opacity) };
  });

let spots: Spot[] = [];
/** Note where everything on the table is, just before it changes. */
export function noteSpots() {
  spots = pace() ? findSpots().map(({ key, id, x, y, width, opacity }) => ({ key, id, x, y, width, opacity })) : [];
}

/**
 * Slide whatever was already on the table from where it was to its new place, to make room for the cards arriving.
 * Uses the browser's own animations on `translate` and `scale`, which leaves `transform` free for cards being turned over.
 */
function makeRoom(k: number) {
  all(document, "[data-spot]").forEach((el) => el.getAnimations().forEach((a) => a.id === "room" && a.cancel()));
  const before = [...spots];
  const take = (test: (b: Spot) => boolean) => {
    const i = before.findIndex(test);
    return i < 0 ? undefined : before.splice(i, 1)[0];
  };
  const now = findSpots().filter((n) => n.el.dataset.anim !== "deal");
  const same = new Map(now.map((n) => [n, take((b) => b.key === n.key && (b.id === n.id || n.el.dataset.anim === "flip"))]));
  for (const n of now) {
    // A split card has moved to another hand.
    const b = same.get(n) ?? (n.id ? take((x) => x.id === n.id) : undefined);
    const timing = { id: "room", duration: 380 * k, easing: "cubic-bezier(0.25, 0.75, 0.25, 1)" };
    if (n.key.startsWith("fade")) {
      const from = b?.opacity ?? 1;
      if (from !== n.opacity) n.el.animate({ opacity: [from, n.opacity] }, timing);
      continue;
    }
    if (!b?.width || !n.width) continue;
    const [dx, dy, size] = [b.x - n.x, b.y - n.y, n.id === undefined ? 1 : b.width / n.width];
    if (Math.abs(dx) + Math.abs(dy) < 1 && Math.abs(size - 1) < 0.01) continue;
    // GSAP folds `translate` into its own transform the first time it meets an element, so let it do that now.
    gsap.getProperty(n.el, "x");
    n.el.animate({ translate: [`${dx}px ${dy}px`, "0px 0px"], scale: [size, 1] }, timing);
  }
}

/** Deal the cards marked data-anim, each at its own data-delay. `going`: the hand was already on the table. */
export function dealCards(root: HTMLElement, holdMs = 0, going = false) {
  const k = pace();
  if (!k) return;
  if (going) makeRoom(k);
  const ctx = gsap.context(() => {
    for (const el of all(root, "[data-anim]")) {
      const delay = (Number(el.dataset.delay ?? 0) + holdMs) / 1000;
      if (el.dataset.anim === "flip") flipCard(el, delay, k);
      else {
        // Pitched flat across the table from the shoe at the top right: it spins, but never bends or stretches.
        const r = el.getBoundingClientRect();
        gsap
          .timeline({ delay })
          .from(el, { x: innerWidth - r.left + r.width, y: -r.top * 0.55, duration: 0.46 * k, ease: "power3.out" }, 0)
          .from(el, { rotation: gsap.utils.random(150, 210), duration: 0.5 * k, ease: "power3.out" }, 0)
          .fromTo(el, { "--lift": 0.7 }, { "--lift": 0, duration: 0.5 * k, ease: "power2.in" }, 0);
      }
    }
  }, root);
  return () => ctx.revert();
}

/** Turn the hole card over. Seen from well above, so the card keeps its height all the way round. */
function flipCard(el: HTMLElement, delay: number, k: number) {
  const back = el.querySelector("[data-cover]");
  gsap.set(back, { display: "block" });
  gsap
    .timeline({ delay })
    .set(el, { transformPerspective: 6000 })
    .to(el, { rotationY: 90, y: "-0.5rem", "--lift": 0.6, duration: 0.14 * k, ease: "sine.in" })
    .set(back, { display: "none" })
    .set(el, { rotationY: -90 })
    .to(el, { rotationY: 0, duration: 0.16 * k, ease: "sine.out" })
    .to(el, { y: 0, "--lift": 0, duration: 0.14 * k, ease: "power2.in" }, "-=0.04");
}

/** Cards flashed up for counting: slapped down quickly, one after another. */
export function flashCards(root: HTMLElement) {
  const k = pace();
  if (!k) return;
  const ctx = gsap.context(() => {
    gsap.from(all(root, "[data-card]"), { y: "-1.75rem", rotation: () => gsap.utils.random(-9, 9), "--lift": 1, duration: 0.14, ease: "power3.in", stagger: 0.04 });
  }, root);
  return () => ctx.revert();
}

/** The round is over: gather its cards and slide the packet off to the discards. */
export function sweepCards(root: HTMLElement) {
  const k = pace();
  const layer = document.getElementById("sweep-layer");
  if (!k || !layer) return;
  const cards = all(root, "[data-card]");
  const boxes = cards.map((c) => c.getBoundingClientRect());
  if (!cards.length || !boxes[0].width) return;
  const tray = all(document, "[data-tray-target]")
    .map((t) => t.getBoundingClientRect())
    .find((r) => r.width > 0);
  const to = tray ? { x: tray.left + tray.width / 2, y: tray.bottom - 24 } : { x: -160, y: innerHeight * 0.4 };
  const mid = { x: innerWidth / 2, y: boxes.reduce((v, b) => v + b.top + b.height / 2, 0) / boxes.length };
  const copies = cards.map((c, i) => {
    const copy = c.cloneNode(true) as HTMLElement;
    copy.removeAttribute("data-card");
    gsap.set(copy, { clearProps: "transform" });
    Object.assign(copy.style, { position: "absolute", left: `${boxes[i].left}px`, top: `${boxes[i].top}px`, width: `${boxes[i].width}px`, margin: "0" });
    layer.append(copy);
    return copy;
  });
  const centre = (i: number, p: { x: number; y: number }) => ({ x: p.x - boxes[i].left - boxes[i].width / 2, y: p.y - boxes[i].top - boxes[i].height / 2 });
  sfx.play("sweep");
  gsap
    .timeline({ onComplete: () => copies.forEach((c) => c.remove()) })
    .to(copies, { x: (i) => centre(i, mid).x, y: (i) => centre(i, mid).y, rotation: () => gsap.utils.random(-10, 10), duration: 0.2 * k, ease: "power2.in", stagger: 0.012 })
    .to(copies, { x: (i) => centre(i, to).x, y: (i) => centre(i, to).y, scale: tray ? 0.55 : 1, rotation: -90, duration: 0.3 * k, ease: "power2.inOut" })
    .to(copies, { autoAlpha: 0, duration: 0.08 }, "-=0.08");
}

/** Rubber stamp: down hard, a tiny rebound, and the slip jumps under it. */
export function stampDown(slip: HTMLElement, ok: boolean) {
  const k = pace();
  if (!k) return;
  const ctx = gsap.context(() => {
    const tl = gsap.timeline();
    tl.from(slip, { y: "1.25rem", rotation: ok ? 5 : -5, autoAlpha: 0, duration: 0.16 * k, ease: "power2.out" });
    tl.from("[data-stamp]", { scale: 2.1, autoAlpha: 0, rotation: "+=14", duration: 0.13 * k, ease: "power4.in" }, "<0.05");
    tl.fromTo(slip, { scale: 0.965 }, { scale: 1, duration: 0.3 * k, ease: "elastic.out(1, 0.5)" });
    if (!ok) tl.fromTo(slip, { x: "-0.375rem" }, { x: 0, duration: 0.4 * k, ease: "elastic.out(1.4, 0.25)" }, "<");
  }, slip);
  return () => ctx.revert();
}

/** Call `step` on every frame, with the milliseconds since the last, until the returned function is called. */
export function everyFrame(step: (dt: number) => void) {
  const tick = (_: number, dt: number) => step(dt);
  gsap.ticker.add(tick);
  return () => gsap.ticker.remove(tick);
}

/** The alarm clock: a nudge with each tick, a hop when time is short, and the hammer going between the bells when it's up. */
export function rattle(clock: HTMLElement, how: "tick" | "late" | "ring") {
  const k = pace();
  if (!k) return;
  const ctx = gsap.context(() => {
    if (how !== "ring") {
      const far = how === "late" ? 7 : 1.6;
      gsap.fromTo(clock, { rotation: gsap.utils.random([-far, far]), y: how === "late" ? -5 : 0 }, { rotation: 0, y: 0, duration: 0.45, ease: "elastic.out(1.2, 0.3)", overwrite: true });
      return;
    }
    gsap
      .timeline()
      .set(clock, { y: 0 })
      .fromTo(clock, { rotation: -7, x: -3 }, { rotation: 7, x: 3, duration: 0.045, repeat: 15, yoyo: true, ease: "none" })
      .to(clock, { rotation: 0, x: 0, duration: 0.4, ease: "elastic.out(1, 0.3)" });
    gsap.fromTo("[data-hammer]", { rotation: -24, svgOrigin: "60 32" }, { rotation: 24, duration: 0.045, repeat: 16, yoyo: true, ease: "none", clearProps: "transform" });
  }, clock);
  return () => ctx.revert();
}

const CONFETTI = ["#f2d35d", "#e0736a", "#7fa3d6", "#6fb26a", "#eda05c", "#f6f4ee"];

/** The contents of a hole punch, thrown from a point. */
export function confetti(from: HTMLElement | null, amount = 34) {
  const layer = document.getElementById("sweep-layer");
  if (!pace() || !layer) return;
  const box = from?.getBoundingClientRect();
  const [x, y] = box ? [box.left + box.width / 2, box.top + box.height / 2] : [innerWidth / 2, innerHeight / 2];
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
  sfx.play("punch");
  for (let i = 0; i < amount; i++) {
    const dot = document.createElement("i");
    const size = gsap.utils.random(0.35, 0.65) * rem;
    const strip = i % 5 === 0;
    Object.assign(dot.style, {
      position: "absolute",
      left: `${x}px`,
      top: `${y}px`,
      width: `${strip ? size * 2.2 : size}px`,
      height: `${strip ? size * 0.5 : size}px`,
      borderRadius: strip ? "1px" : "50%",
      background: `var(--grain), ${CONFETTI[i % CONFETTI.length]}`,
      boxShadow: "1px 2px 2px rgb(30 20 5 / 0.3)",
    });
    layer.append(dot);
    const life = gsap.utils.random(0.9, 1.7);
    gsap.to(dot, { physics2D: { velocity: gsap.utils.random(14, 34) * rem, angle: gsap.utils.random(-155, -25), gravity: 52 * rem, friction: 0.035 }, duration: life, ease: "none", onComplete: () => dot.remove() });
    // Discs tumble edge over edge, so they wink as they fall.
    gsap.to(dot, { rotationX: gsap.utils.random(360, 1400), rotationY: gsap.utils.random(-700, 700), rotation: gsap.utils.random(-360, 360), duration: life, ease: "none" });
    gsap.to(dot, { opacity: 0, duration: 0.2, delay: life - 0.2 });
  }
}

/** A chip tossed onto the stack: lands on its rim, then claps flat. */
export function dropChip(el: HTMLElement) {
  const k = pace();
  if (!k) return;
  const ctx = gsap.context(() => {
    gsap
      .timeline()
      .from(el, { y: "-4rem", x: () => `${gsap.utils.random(-1.5, 1.5)}rem`, rotation: () => gsap.utils.random(-70, 70), "--lift": 1, duration: 0.2 * k, ease: "power2.in" })
      .fromTo(el, { rotationX: 38, transformPerspective: 400 }, { rotationX: 0, duration: 0.32 * k, ease: "elastic.out(1, 0.45)" });
  });
  return () => ctx.revert();
}

let busy = false;
/** Is the page being turned right now? */
export const turning = () => busy;

/**
 * Change screens: torn sheets are pulled up over the old one, then off the new one.
 * On the way out of Home the stub is ripped off the Start ticket first.
 */
export function turnPage(swap: () => void) {
  if (busy) return;
  const k = pace();
  const sheets = all(document, "[data-turn]");
  if (!k || !sheets.length) return swap();
  busy = true;
  const tl = gsap.timeline({
    onComplete: () => {
      busy = false;
      gsap.set(sheets, { autoAlpha: 0 });
    },
  });
  const stub = all(document, "[data-stub]").find((e) => e.offsetWidth > 0);
  if (stub) {
    sfx.play("tear");
    tl.to(stub, { rotation: 7, x: "0.375rem", transformOrigin: "0% 0%", duration: 0.13 * k, ease: "power1.in" })
      .to(stub, { x: "4.5rem", y: "9rem", rotation: 64, rotationX: 50, "--lift": 1, duration: 0.34 * k, ease: "power2.in" })
      .to(stub, { autoAlpha: 0, duration: 0.08 }, "-=0.08");
  }
  const at = stub ? 0.2 * k : 0;
  tl.call(() => sfx.play("page"), [], at)
    .set(sheets, { autoAlpha: 1, yPercent: 112, rotation: 0 }, at)
    .to(sheets, { yPercent: 0, duration: 0.36 * k, ease: "power3.out", stagger: 0.07 * k }, at)
    .fromTo(sheets, { rotation: (i) => [-3, 2.5, -2][i % 3] }, { rotation: 0, duration: 0.42 * k, ease: "power2.out", stagger: 0.07 * k }, at)
    // If the new screen can't be shown, the sheets must still come off.
    .call(() => {
      try {
        swap();
      } catch (e) {
        console.error(e);
      }
    })
    .to({}, { duration: 0.07 })
    .to([...sheets].reverse(), { yPercent: -112, rotation: (i) => [2, -2.5, 2][i % 3], duration: 0.42 * k, ease: "power3.in", stagger: 0.06 * k });
  finishWithin(tl, 2600);
}

const rand = gsap.utils.random;

/**
 * Home is a pop-up book: the letters and cards stand up along their bottom edge as the page opens. After that
 * it's never quite still. Every few seconds a draught crosses the table or a letter hops,
 * and anything that moves by itself makes the noise it would make.
 */
export function popUpHome(root: HTMLElement) {
  const k = pace();
  if (!k) return;
  // Both layouts are in the page; animating the hidden one would bake in the wrong positions.
  const seen = (sel: string) => all(root, sel).filter((el) => el.offsetWidth > 0);
  // The notebook keeps its other section in place, unseen.
  const shown = (el: Element) => !el.closest("[inert]");
  const ctx = gsap.context(() => {
    const tl = gsap.timeline({ delay: 0.12 });
    finishWithin(tl, 1200 + 2400 * k);
    const [packet, fan] = [seen("[data-packet]"), seen("[data-fan-card]")];
    tl.from(seen("[data-letter]"), { rotationX: -100, y: "0.5rem", transformPerspective: 600, transformOrigin: "50% 100%", "--lift": 1, duration: 0.7 * k, ease: "back.out(1.9)", stagger: 0.045 * k }, 0)
      .from(seen("[data-strip]"), { scaleX: 0, transformOrigin: "0% 50%", duration: 0.35 * k, ease: "power3.out", stagger: 0.25 * k }, 0.1)
      // The pad lands, its loose pages settle, then the choices are stuck on and circled one by one.
      .from(seen("[data-sheet]"), { x: "5rem", y: "2rem", rotation: 5, autoAlpha: 0, duration: 0.55 * k, ease: "power3.out" }, 0.05)
      .from(seen("[data-under]"), { rotation: (i) => [7, -5][i % 2], x: "1.5rem", duration: 0.8 * k, ease: "back.out(1.4)" }, 0.2)
      .from(seen("[data-piece]").filter(shown), { scale: 1.5, y: "-1.5rem", rotation: () => rand(-24, 24), autoAlpha: 0, "--lift": 1, duration: 0.24 * k, ease: "power2.in", stagger: 0.06 * k, clearProps: "transform,--lift" }, 0.5 * k)
      // The cards stay flat and stiff: a squared-up packet slides in, sweeps open from one end, and two more are dealt on top.
      .from(packet, { x: (_, el) => -el.getBoundingClientRect().right - 80, rotation: -70, duration: 0.55 * k, ease: "power3.out" }, 0.1)
      .from(fan, { rotation: -38, x: () => Number(gsap.getProperty(fan[0], "x")), duration: 0.5 * k, ease: "power2.inOut" }, 0.5 * k)
      .from(seen("[data-dealt]"), { y: (_, el) => innerHeight - el.getBoundingClientRect().top + 60, x: "-=90", rotation: "-=200", duration: 0.5 * k, ease: "power3.out", stagger: 0.16 * k }, 0.95 * k);
    all(root, "[data-sheet] .pencil").filter((s) => s.parentElement!.getAttribute("aria-pressed") === "true" && shown(s)).forEach((s, i) => drawPencil(s as unknown as SVGSVGElement, (0.6 + i * 0.06) * k));
    // Doodles come last, each wiped in from the left.
    tl.fromTo(seen("[data-sketch]").filter(shown), { clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)", duration: 0.45 * k, ease: "power1.inOut", stagger: 0.25 * k, clearProps: "clipPath" }, 0.9 * k);
    [1000, 1160].forEach((ms) => sfx.ambient("card", 0.45, ms * k));
    sfx.ambient("page", 0.5, 120);

    // Stop-motion: everything upright is re-placed by hand a few times a second.
    gsap.to(seen("[data-boil]"), { rotation: (i) => (i % 2 ? 1.5 : -1.5), y: (i) => `${i % 3 ? -0.09 : 0.07}rem`, duration: 1.5, ease: "steps(5)", stagger: { each: 0.23, repeat: -1, yoyo: true }, delay: 1.6 });
    gsap.to(seen("[data-sway]"), { rotation: "+=1.8", duration: 2, ease: "steps(7)", stagger: { each: 0.5, repeat: -1, yoyo: true }, delay: 1.6 });
  }, root);

  /** A draught, left to right: whatever is loose lifts as it passes. */
  const draught = () => {
    sfx.ambient("breeze", 0.55);
    const settle = "elastic.out(1, 0.35)";
    const puff = (els: HTMLElement[], at: number, origin: string, lifted: gsap.TweenVars, each = 0.05, down = settle) =>
      els.forEach((el, i) => gsap.timeline({ delay: at + i * each }).set(el, { transformPerspective: 500, transformOrigin: origin }).to(el, { ...lifted, duration: 0.3, ease: "power2.out" }).to(el, { rotationX: 0, rotationY: 0, rotationZ: 0, x: 0, y: 0, "--lift": 0, duration: down === settle ? 1.3 : 0.7, ease: down }));
    for (const el of all(document, "[data-blow]")) {
      const at = el.getBoundingClientRect().left / innerWidth;
      gsap.timeline({ delay: at * 0.7 }).to(el, { x: `${rand(5, 10)}rem`, y: `${rand(-5, -2)}rem`, rotation: rand(80, 200), duration: 1.1, ease: "power2.out" }).to(el, { x: 0, y: 0, rotation: 0, duration: 7, ease: "sine.inOut" });
    }
    puff(seen("[data-gust]"), 0.15, "50% 100%", { rotationX: 34, rotationZ: 3, y: "-0.3rem", "--lift": 0.5 });
    puff(seen("[data-fan-blow]"), 0.35, "50% 120%", { rotationZ: 2.5 }, 0.07, "sine.inOut");
    puff(seen("[data-under-blow]"), 0.65, "0% 0%", { rotationZ: -2.2, x: "0.5rem", y: "0.35rem" }, 0.1);
    puff(seen("[data-pad]"), 0.7, "50% 0%", { rotationZ: -0.45, y: "-0.2rem" });
  };
  const hop = (letter?: HTMLElement) => {
    const el = letter ?? gsap.utils.random(seen("[data-gust]"));
    if (!el || gsap.isTweening(el)) return;
    sfx.ambient("touch", 0.5);
    gsap.timeline().to(el, { y: "-0.7rem", rotationZ: rand(-11, 11), "--lift": 0.7, duration: 0.13, ease: "power2.out" }).to(el, { y: 0, rotationZ: 0, "--lift": 0, duration: 0.5, ease: "bounce.out" });
  };
  let next: gsap.core.Tween;
  const later = (first?: boolean) => {
    next = gsap.delayedCall(first ? 2.6 : rand(4, 7.5), () => {
      // Nothing stirs under an open dialog, or while a page is being turned.
      if (!endFlip && !document.querySelector("[data-dialog]")) [draught, draught, hop][first ? 0 : Math.floor(Math.random() * 3)]();
      later();
    });
  };
  later(true);

  // Things answer when you brush past them.
  const brush = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    const letter = (e.target as Element).closest<HTMLElement>("[data-gust]");
    if (letter) hop(letter);
  };
  root.addEventListener("pointerover", brush);

  // Point at a card and it slides out of the fan, staying there until you move off it. Listening on its fixed holder keeps it from flickering.
  const cards = all(root, "[data-fan-card],[data-dealt]").map((holder) => {
    const card = holder.querySelector("[data-fan-blow]");
    const slide = (y: string, lift: number) => gsap.to(card, { y, rotationZ: 0, "--lift": lift, duration: 0.22, ease: "power2.out", overwrite: true });
    const out = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      sfx.ambient("card", 0.45);
      slide("-1.1rem", 0.35);
    };
    const back = () => slide("0rem", 0);
    holder.addEventListener("pointerenter", out);
    holder.addEventListener("pointerleave", back);
    return () => {
      holder.removeEventListener("pointerenter", out);
      holder.removeEventListener("pointerleave", back);
    };
  });

  // Start lies still until you reach for it.
  const tickets = all(root, "[data-ticket]").map((t) => rippling(t as HTMLButtonElement));

  const stopLean = leanWith(all(root, "[data-depth]"));
  return () => {
    [...tickets, ...cards].forEach((stop) => stop());
    next.kill();
    root.removeEventListener("pointerover", brush);
    stopLean();
    gsap.killTweensOf(all(root, "[data-gust],[data-fan-blow],[data-under-blow],[data-pad]"));
    ctx.revert();
  };
}

/**
 * While the mouse is on it, a wave runs along the ticket, printing and all. The ticket is swapped for upright
 * slices, each raised and slanted to follow the wave so their edges meet.
 */
function rippling(ticket: HTMLButtonElement) {
  const slices = 20;
  const wave = { size: 0, at: 0 };
  let parts: HTMLElement[] = [];
  let layer: HTMLElement | null = null;
  let originals: HTMLElement[] = [];
  const shadow = ticket.style.filter;
  const flat = () => {
    gsap.killTweensOf(wave);
    layer?.remove();
    layer = null;
    parts = [];
    wave.size = 0;
    originals.forEach((el) => (el.style.opacity = ""));
    ticket.style.filter = shadow;
  };
  const draw = () => {
    const [w, rem] = [ticket.offsetWidth, parseFloat(getComputedStyle(document.documentElement).fontSize)];
    const turn = (Math.PI * 2) / 0.85;
    parts.forEach((el, i) => {
      const x = (i + 0.5) / slices;
      const y = Math.sin(x * turn - wave.at) * wave.size * rem;
      const slope = (Math.cos(x * turn - wave.at) * wave.size * rem * turn) / w;
      el.style.transform = `translateY(${y.toFixed(2)}px) skewY(${((Math.atan(slope) * 180) / Math.PI).toFixed(2)}deg)`;
      // Lit from the top left: slopes facing away from it are in shade.
      el.style.setProperty("--shade", slope < 0 ? `rgb(43 30 10 / ${(-slope * 0.75).toFixed(3)})` : `rgb(255 255 255 / ${(slope * 0.7).toFixed(3)})`);
    });
  };
  const lift = () => {
    const [w, h] = [ticket.offsetWidth, ticket.offsetHeight];
    originals = [...ticket.children] as HTMLElement[];
    layer = box({ inset: "0", pointerEvents: "none" });
    layer.setAttribute("aria-hidden", "true");
    parts = Array.from({ length: slices }, (_, i) => {
      const copy = box({ left: `${(-i * w) / slices}px`, top: "0", width: `${w}px`, height: `${h}px`, display: "flex", alignItems: "stretch" }, ...originals.map((el) => el.cloneNode(true) as HTMLElement));
      copy.querySelectorAll("[data-stub]").forEach((el) => el.removeAttribute("data-stub"));
      // Inside the ticket's own shape, so the shading has its notches too.
      copy.querySelectorAll<HTMLElement>(".ticket-body,.ticket-stub").forEach((el) => {
        el.style.position = "relative";
        el.append(box({ inset: "0", background: "var(--shade)" }));
      });
      return box({ left: `${(i * w) / slices}px`, top: "0", width: `${w / slices + 0.5}px`, height: `${h}px`, overflow: "hidden" }, copy);
    });
    // A still shadow in place of the ticket's own, which would be worked out again for every frame.
    layer.append(box({ inset: "0.3rem 0.1rem -0.1rem 0.2rem", background: "rgb(43 30 10 / 0.42)", filter: "blur(0.2rem)" }), ...parts);
    ticket.style.filter = "none";
    ticket.append(layer);
    originals.forEach((el) => (el.style.opacity = "0"));
  };
  const enter = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || ticket.disabled) return;
    sfx.ambient("touch", 0.5);
    if (!layer) lift();
    gsap.killTweensOf(wave);
    gsap.to(wave, { at: "+=" + Math.PI * 2, duration: 1.5, ease: "none", repeat: -1, onUpdate: draw });
    gsap.to(wave, { size: 0.26, duration: 0.45, ease: "power2.out" });
    draw();
  };
  const leave = () => layer && gsap.to(wave, { size: 0, duration: 0.4, ease: "power2.out", overwrite: "auto", onComplete: flat });
  ticket.addEventListener("pointerenter", enter);
  ticket.addEventListener("pointerleave", leave);
  // Pressed: lie flat again, so the stub can be torn off.
  ticket.addEventListener("click", flat);
  return () => {
    flat();
    ticket.removeEventListener("pointerenter", enter);
    ticket.removeEventListener("pointerleave", leave);
    ticket.removeEventListener("click", flat);
  };
}

/** Nearer layers (data-depth) slide further as the pointer moves, as if you'd leaned over the table. */
function leanWith(els: HTMLElement[]) {
  const layers = els.map((el) => ({
    depth: Number(el.dataset.depth),
    x: gsap.quickTo(el, "x", { duration: 0.6, ease: "power3" }),
    y: gsap.quickTo(el, "y", { duration: 0.6, ease: "power3" }),
  }));
  const lean = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    for (const l of layers) {
      l.x((0.5 - e.clientX / innerWidth) * l.depth);
      l.y((0.5 - e.clientY / innerHeight) * l.depth);
    }
  };
  window.addEventListener("pointermove", lean);
  return () => {
    window.removeEventListener("pointermove", lean);
    layers.forEach((l) => (l.x.tween.kill(), l.y.tween.kill()));
  };
}

/** The table behind Home: the stacked sheets open like an iris, then shift about while cut-out suits fall past. */
export function liveTable(root: HTMLElement) {
  const k = pace();
  const h = root.offsetHeight;
  const falling = all(root, "[data-fall]");
  if (!k) {
    falling.forEach((el) => gsap.set(el, { y: Number(el.dataset.fall) * h }));
    return;
  }
  const ctx = gsap.context(() => {
    all(root, "[data-ring]").forEach((ring, i) => {
      const sheet = ring.firstElementChild!;
      gsap.fromTo(sheet, { scale: 1.7, rotation: [9, -8, 7][i % 3] }, { scale: 1.035, rotation: 0, duration: 1.1 * k, delay: 0.1 * (2 - i) * k, ease: "power3.out" });
      gsap.to(sheet, { x: [9, -8, 5][i % 3], y: [-6, 7, 5][i % 3], rotation: [0.35, -0.3, 0.2][i % 3], duration: 4.5 + i, ease: "steps(14)", repeat: -1, yoyo: true, delay: 1.3 });
    });
    for (const el of falling) {
      const secs = Number(getComputedStyle(el).getPropertyValue("--fall"));
      gsap.fromTo(el, { y: "-5rem" }, { y: h + 20, duration: secs, ease: "none", repeat: -1 }).progress(Number(el.dataset.fall));
      // A leaf's fall: it slides off to one side, stalls, and slides back.
      gsap.fromTo(el.querySelector("[data-rock]"), { x: "-1.4rem", rotation: -24 }, { x: "1.4rem", rotation: 24, duration: rand(1.7, 2.6), ease: "sine.inOut", repeat: -1, yoyo: true }).progress(Math.random());
    }
    gsap.from(falling, { autoAlpha: 0, duration: 0.8 });
  }, root);
  const rings = all(root, "[data-ring]");
  rings.forEach((r, i) => (r.dataset.depth = String([9, 6, 3][i] ?? 3)));
  const stopLean = leanWith(rings);
  return () => {
    stopLean();
    gsap.killTweensOf(all(root, "[data-blow]"));
    ctx.revert();
  };
}

const box = (css: Partial<CSSStyleDeclaration>, ...kids: HTMLElement[]) => {
  const el = document.createElement("div");
  Object.assign(el.style, { position: "absolute", ...css });
  el.append(...kids);
  return el;
};

/** Empty out everything in `copy` that falls outside the slice, keeping its size, so seven slices cost about as much as one page. */
function prune(src: Element, copy: HTMLElement, top: number, bottom: number) {
  [...src.children].forEach((child, i) => {
    const to = copy.children[i] as HTMLElement;
    const r = child.getBoundingClientRect();
    if (!to?.style || getComputedStyle(child).position === "absolute") return;
    if (r.bottom < top - 12 || r.top > bottom + 12) {
      to.replaceChildren();
      Object.assign(to.style, { width: `${(child as HTMLElement).offsetWidth}px`, height: `${(child as HTMLElement).offsetHeight}px`, padding: "0", flex: "none", visibility: "hidden" });
    } else if (!(child instanceof SVGElement) && child.tagName !== "TABLE") prune(child, to, top, bottom);
  });
}

/**
 * A slice of an element as a stiff piece of paper, with a back, that darkens as it turns from the light.
 * Slices run across the page (turning about X) unless `upright` gives the height of upright ones (turning about Y).
 */
function panel(src: HTMLElement, start: number, size: number, back: HTMLElement, upright?: number) {
  const copy = src.cloneNode(true) as HTMLElement;
  const [from, to] = [all(src, "*"), all(copy, "*")];
  // Anything that scrolls, sticks or moves gets a layer of its own, and Safari's engine then draws it out of order in
  // a 3D scene. So the copy is made plain: scrolled content is shifted into place instead.
  let scrolled = false;
  from.forEach((el, i) => {
    const c = to[i];
    if (!(el instanceof HTMLElement)) return;
    const css = getComputedStyle(el);
    if (css.position === "sticky") Object.assign(c.style, { position: "relative", top: `${el.parentElement!.scrollTop}px` });
    if (css.overflowY === "auto" || css.overflowY === "scroll" || css.overflowX === "auto") {
      c.style.overflow = "clip";
      const first = c.firstElementChild as HTMLElement | null;
      if (el.scrollTop > 0 && first) {
        first.style.marginTop = `${-el.scrollTop}px`;
        scrolled = true;
      }
    }
    if (c.style.transform.includes("3d")) c.style.transform = new DOMMatrix(css.transform).is2D ? css.transform : "none";
    c.style.willChange = "auto";
  });
  if (!scrolled && !upright) {
    const y = src.getBoundingClientRect().top + start;
    prune(src, copy, y, y + size);
  }
  copy.classList.add("in-flight");
  // Rings that have been rubbed out.
  copy.querySelectorAll<SVGElement>(".pencil").forEach((x) => x.style.opacity === "0" && x.remove());
  // Rings and doodles caught half drawn are finished off.
  copy.querySelectorAll<SVGPathElement>(".pencil path").forEach((x) => (x.style.strokeDasharray = "none"));
  copy.querySelectorAll<SVGElement>("[data-sketch]").forEach((x) => (x.style.clipPath = ""));
  Object.assign(copy.style, { position: "absolute", left: upright ? `${-start}px` : "0", top: upright ? "0" : `${-start}px`, width: `${src.offsetWidth}px`, height: `${src.offsetHeight}px`, maxWidth: "none", maxHeight: "none", margin: "0", transform: "none" });
  // Nothing to shade above an upright page but its tab.
  const shade = box({ inset: "0", top: upright ? `${(src.lastElementChild as HTMLElement).offsetTop}px` : "0" });
  const rearShade = shade.cloneNode() as HTMLElement;
  const axis = upright ? "Y" : "X";
  // Half a pixel of overlap hides the joins.
  const face = { left: "0", top: "0", width: upright ? `${size + 0.6}px` : "100%", height: upright ? "100%" : `${size + 0.6}px`, overflow: "hidden" };
  const front = box(face, copy, shade);
  // Lying face up until it's turned.
  const rear = box({ ...face, display: "none", transform: `rotate${axis}(180deg)` }, back, rearShade);
  const el = box({ left: "0", width: `${upright ? size : src.offsetWidth}px`, height: `${upright ?? size}px`, transformStyle: "preserve-3d", willChange: "transform" }, front, rear);
  const along = upright ? "90deg, " : "";
  // A page's own tab darkens along with it, and shows from behind.
  const tab = upright ? copy.querySelector<HTMLElement>("[data-tab=front]") : null;
  const tabShades = [0, 1].map(() => box({ inset: "0", clipPath: "var(--edge)" }));
  const tabs: HTMLElement[] = [];
  if (tab) {
    const [t, s] = [src.querySelector("[data-tab=front]")!.getBoundingClientRect(), src.getBoundingClientRect()];
    const reverse = tab.cloneNode(true) as HTMLElement;
    [...reverse.childNodes].forEach((n) => n.nodeType === Node.TEXT_NODE && n.remove());
    Object.assign(reverse.style, { position: "absolute", zIndex: "0", top: "0", left: `${size - (t.left - s.left - start) - t.width}px`, width: `${t.width}px`, transform: "scaleX(-1)" });
    reverse.classList.add("in-flight");
    rear.prepend(reverse);
    tab.append(tabShades[0]);
    reverse.append(tabShades[1]);
    tabs.push(tab, reverse);
    Object.assign(copy.style, { isolation: "isolate" });
    copy.classList.add("flat-paper");
  }
  return {
    el,
    tabs,
    /** Turn to `local` degrees. `from` and `to` are the angles to the light at its top and bottom edges, so a bend shades smoothly. `lift` raises its hinge. */
    turn(local: number, from: number, to = from, lift = 0) {
      el.style.transform = `translateZ(${lift.toFixed(2)}px) rotate${axis}(${local}deg)`;
      const dark = (deg: number, most: number, least = 0) => `rgb(43 30 10 / ${(least + Math.abs(Math.sin((deg * Math.PI) / 180)) * most).toFixed(3)})`;
      // Hidden by hand: Safari's engine ignores backface-visibility for anything inside that scrolls or has its own layer.
      const facing = Math.cos(((from + to) * Math.PI) / 360) >= 0;
      front.style.display = facing ? "" : "none";
      rear.style.display = facing ? "none" : "";
      shade.style.background = `linear-gradient(${along}${dark(from, 0.34)}, ${dark(to, 0.34)})`;
      rearShade.style.background = `linear-gradient(${along}${dark(to, 0.22, 0.05)}, ${dark(from, 0.22, 0.05)})`;
      if (tab) [tabShades[0].style.background, tabShades[1].style.background] = [dark((from + to) / 2, 0.34), dark((from + to) / 2, 0.22, 0.05)];
    },
  };
}
const blank = (colour: string) => box({ inset: "0", background: `var(--grain-fine), ${colour}` });

let endFlip: (() => void) | null = null;

/** The back of a notebook page: ruled too, with nothing written on it. */
const ruledBack = (colour: string) => {
  const el = blank(colour);
  el.className = "lined";
  el.style.background = `var(--texture), ${colour}`;
  return el;
};

/**
 * Turn a page of the spiral notebook: over the front, then round the wire to the back (or the other way about).
 * The page is cut into upright hinged slices so it bends. Its free edge leads as it's picked up and trails as it's
 * put down. Only the turning page's own tab travels with it, sinking and dulling on the way to the back.
 */
export function flipPage(page: HTMLElement, host: HTMLElement, over: boolean, swap: () => void) {
  endFlip?.();
  const k = pace();
  if (!k) return swap();
  const book = page.closest<HTMLElement>("[data-scroll]")!;
  // A draught that's already lifting the notebook would leave it out of line with the copy of its page.
  const loose = all(host, "[data-pad],[data-under-blow]");
  gsap.killTweensOf(loose);
  gsap.set(loose, { rotationX: 0, rotationY: 0, rotationZ: 0, x: 0, y: 0 });
  const [p, r] = [page.getBoundingClientRect(), host.getBoundingClientRect()];
  // Only as much of the page as shows: the rest is out of sight below.
  const height = Math.min(p.height, book.getBoundingClientRect().bottom - p.top);
  const [left, top] = [p.left - r.left, p.top - r.top];
  const slices = 6;
  const alone = (copy: ReturnType<typeof panel>, hide = "[data-tab=behind]") => {
    copy.el.querySelectorAll<HTMLElement>(hide).forEach((tab) => (tab.style.visibility = "hidden"));
    return copy;
  };
  const [front, behind] = ["front", "behind"].map((x) => page.querySelector<HTMLElement>(`[data-tab=${x}]`)!);
  // The tab of the page being turned, and the one that stays.
  const [own, other] = over ? [front, behind] : [behind, front];
  // How far down a tab sits at the back. The one that was clicked may be partway up, under the mouse.
  const rest = 0.375 * parseFloat(getComputedStyle(document.documentElement).fontSize);
  const now = parseFloat(getComputedStyle(behind).translate.split(" ")[1]) || 0;
  const [ownDrop, otherDrop] = over ? [rest, now] : [now, rest];
  [own, other].forEach((tab) => (tab.style.transition = "none"));
  const sink = (tab: HTMLElement, low: number, drop: number) => {
    tab.style.translate = `0 ${(low * drop).toFixed(2)}px`;
    tab.querySelector<HTMLElement>("[data-dull]")!.style.opacity = `${0.22 * low}`;
  };
  const build = () => {
    const w = p.width / slices;
    const parts = Array.from({ length: slices }, (_, i) => {
      const back = ruledBack("#e9e6dc");
      // The tabs stand above the page, so its back starts below them.
      back.style.top = `${(page.lastElementChild as HTMLElement).offsetTop}px`;
      return alone(panel(page, i * w, w, back, height));
    });
    parts.forEach((s, i) => {
      s.el.style.transformOrigin = "0 50%";
      s.el.style.left = i ? `${w}px` : "0";
      if (i) parts[i - 1].el.append(s.el);
    });
    return parts;
  };
  const sheet = (z: string) => {
    const el = box({ inset: "0", overflow: "hidden", zIndex: z, pointerEvents: "none", perspective: "2100px", perspectiveOrigin: `${left + p.width * 0.4}px ${top + height * 0.45}px` });
    el.setAttribute("aria-hidden", "true");
    el.inert = true;
    host.append(el);
    return el;
  };

  let parts = over ? build() : [];
  // Coming back, the page being covered has to stay in view until the other one lands on it.
  const under = over ? null : alone(panel(page, 0, p.width, blank("#fff"), height), "[data-tab]");
  swap();
  if (!over) parts = build();

  const still = sheet("33");
  const content = page.lastElementChild as HTMLElement;
  if (under) {
    Object.assign(under.el.style, { left: `${left}px`, top: `${top}px` });
    still.append(under.el);
    content.style.opacity = "0";
  }
  own.style.visibility = "hidden";
  const layer = sheet("34");
  layer.append(box({ left: `${left}px`, top: `${top}px`, width: `${p.width}px`, height: "0", transformStyle: "preserve-3d" }, parts[0].el));
  // The wire runs through the page, so it stays in front of it.
  const wire = host.querySelector<HTMLElement>("[data-wire]")!;
  const w = wire.getBoundingClientRect();
  const loops = wire.cloneNode() as HTMLElement;
  Object.assign(loops.style, { left: `${w.left - r.left}px`, top: `${w.top - r.top}px`, bottom: "auto", width: `${w.width}px`, height: `${Math.min(w.height, height)}px` });
  const rings = sheet("35");
  rings.append(loops);
  // Or there would be two sets of shadows until the end.
  wire.style.visibility = "hidden";
  // Behind the notebook, but still on top of everything else on the table.
  Object.assign(book.style, { position: "relative", zIndex: "32" });

  const smooth = gsap.parseEase("sine.inOut");
  const place = (t: number) => {
    const hinge = -360 * smooth(t);
    const bend = -13 * Math.sin(2 * Math.PI * t);
    parts.forEach((s, i) => s.turn(i ? bend : hinge, hinge + bend * (i - 0.5), hinge + bend * (i + 0.5)));
    // Left of the wire the page covers no part of the notebook, so that's where it can slip behind.
    layer.style.zIndex = hinge < -190 ? "31" : "34";
    const back = gsap.utils.clamp(0, 1, (-hinge - 90) / 180);
    parts.forEach((s) => s.tabs.forEach((tab) => sink(tab, back, ownDrop)));
    sink(other, 1 - gsap.utils.clamp(0, 1, -hinge / 90), otherDrop);
    other.style.zIndex = hinge < -180 ? "-5" : "-30";
    // The notebook drifts with the mouse; keep up with it.
    const at = page.getBoundingClientRect();
    for (const el of [still, layer, rings]) el.style.translate = `${at.left - p.left}px ${at.top - p.top}px`;
  };
  const at = { t: over ? 0 : 1 };
  place(at.t);
  sfx.play("page");
  sfx.play("click", (over ? 640 : 760) * k);
  const tween = gsap.to(at, { t: over ? 1 : 0, duration: 0.85 * k, ease: "power1.inOut", onUpdate: () => place(at.t), onComplete: () => endFlip?.() });
  finishWithin(tween, 1800);
  endFlip = () => {
    tween.kill();
    [still, layer, rings].forEach((el) => el.remove());
    content.style.opacity = wire.style.visibility = "";
    for (const tab of [own, other]) {
      Object.assign(tab.style, { translate: "", zIndex: "", visibility: "" });
      tab.querySelector<HTMLElement>("[data-dull]")!.style.opacity = "";
      // Settled before transitions come back, or it would ease into where it already is.
      void tab.offsetWidth;
      tab.style.transition = "";
    }
    Object.assign(book.style, { position: "", zIndex: "" });
    endFlip = null;
  };
}

/** A leaflet folded in three, printed side out: t runs from folded shut (0) to lying open (1). */
function leaflet(src: HTMLElement, cover: HTMLElement) {
  const [w, h] = [src.offsetWidth, src.offsetHeight];
  const third = h / 3;
  // Its outside is printed: the front cover, the flap tucked under it, and the back cover.
  const [front, flap, rear] = [...cover.children].map((x) => x.cloneNode(true) as HTMLElement);
  const middle = panel(src, third, third, rear);
  const bottom = panel(src, third * 2, third, flap);
  const top = panel(src, 0, third, front);
  middle.el.style.top = `${third}px`;
  Object.assign(bottom.el.style, { top: `${third * 2}px`, transformOrigin: "50% 0" });
  Object.assign(top.el.style, { top: "0", transformOrigin: "50% 100%" });
  const group = box({ width: `${w}px`, height: `${h}px`, transformStyle: "preserve-3d" }, middle.el, bottom.el, top.el);
  const ease = gsap.parseEase("power2.inOut");
  const span = (t: number, a: number, b: number) => ease(gsap.utils.clamp(0, 1, (t - a) / (b - a)));
  return {
    group,
    /** The cover lifts first, then the flap under it drops open. */
    open(t: number) {
      const a = -178 * (1 - span(t, 0, 0.62));
      const b = 179.3 * (1 - span(t, 0.36, 1));
      // The cover lies on the flap, not through it.
      top.turn(a, a, a, 7 * Math.min(1, Math.abs(a) / 90));
      bottom.turn(b, b);
    },
  };
}

/** Where the leaflet is kept: the Charts button. */
const chartsButton = () => all(document, '[title="Charts (C)"]').map((b) => b.getBoundingClientRect()).find((b) => b.width > 0);

/**
 * The charts are a printed leaflet. It's tossed over from its button folded up, and opens a panel at a time;
 * closing folds it and sends it back.
 */
export function openLeaflet(el: HTMLElement, cover: HTMLElement) {
  const k = pace();
  if (!k) return;
  const r = el.getBoundingClientRect();
  const stage = (parent: HTMLElement) => {
    const l = leaflet(el, cover);
    Object.assign(l.group.style, { left: `${r.left}px`, top: `${r.top}px` });
    const layer = box({ position: "fixed", inset: "0", zIndex: "60", pointerEvents: "none", perspective: "1700px", perspectiveOrigin: `50% ${r.top + r.height / 2}px` }, l.group);
    layer.setAttribute("aria-hidden", "true");
    layer.inert = true;
    parent.append(layer);
    return { ...l, layer };
  };
  const b = chartsButton();
  const home = b ? { x: b.left + b.width / 2 - r.left - r.width / 2, y: b.top + b.height / 2 - r.top - r.height / 2 } : { x: 0, y: innerHeight };
  const s = stage(el.parentElement!);
  const at = { t: 0 };
  let open = false;
  s.open(0);
  el.style.visibility = "hidden";
  sfx.play("card");
  const tl = gsap
    .timeline({
      onComplete: () => {
        open = true;
        el.style.visibility = "";
        s.layer.remove();
      },
    })
    .fromTo(s.group, { x: home.x, y: home.y, scale: 0.1, rotation: 26 }, { x: 0, y: 0, scale: 1, rotation: 0, duration: 0.4 * k, ease: "power3.out" })
    .call(() => (sfx.play("page"), sfx.play("flip", 330 * k)), [], 0.3 * k)
    .to(at, { t: 1, duration: 0.72 * k, ease: "none", onUpdate: () => s.open(at.t) }, 0.3 * k);
  finishWithin(tl, 2000);
  return () => {
    tl.kill();
    s.layer.remove();
    el.style.visibility = "";
    const to = document.getElementById("sweep-layer");
    if (!open || !to || !pace()) return;
    const c = stage(to);
    const back = { t: 1 };
    c.open(1);
    sfx.play("page");
    const shut = gsap
      .timeline({ onComplete: () => c.layer.remove() })
      .to(back, { t: 0, duration: 0.36 * k, ease: "none", onUpdate: () => c.open(back.t) })
      .to(c.group, { x: home.x, y: home.y, scale: 0.08, rotation: 20, duration: 0.28 * k, ease: "power2.in" }, 0.26 * k);
    finishWithin(shut, 1400);
  };
}

/** A receipt printer: the paper comes out a line at a time. */
export function printReceipt(root: HTMLElement) {
  const k = pace();
  if (!k) return;
  const lines = Math.min(16, Math.max(8, Math.round(root.offsetHeight / 44)));
  const ctx = gsap.context(() => {
    gsap
      .timeline({ delay: 0.3 * k })
      .call(() => sfx.play("print"))
      .from(root, { clipPath: "inset(0 -3rem 100% -3rem)", duration: 0.095 * lines * k, ease: `steps(${lines})`, clearProps: "clipPath" })
      .from("[data-stamp]", { scale: 2.4, autoAlpha: 0, rotation: "+=20", duration: 0.16 * k, ease: "power4.in", onComplete: () => sfx.play("stamp") }, "+=0.1");
  }, root);
  return () => ctx.revert();
}

/** A sheet tossed onto the table: it glides in flat, spinning slightly, and stops dead. */
export function tossSheet(el: HTMLElement) {
  const k = pace();
  if (!k) return;
  sfx.play("sweep");
  const ctx = gsap.context(() => {
    gsap.from(el, { y: "70vh", x: "-8rem", rotation: -13, duration: 0.5 * k, ease: "power3.out", clearProps: "transform" });
  });
  return () => ctx.revert();
}

/**
 * A long sheet slid in from the side, and slid back off again when it's closed. By then the real one is being taken
 * down, so a copy makes the trip.
 */
export function slideSheet(el: HTMLElement) {
  const k = pace();
  if (!k) return;
  sfx.play("page");
  const tl = gsap.from(el, { xPercent: 106, rotation: 3.5, transformOrigin: "100% 100%", duration: 0.42 * k, ease: "power3.out", clearProps: "transform" });
  // React mounts everything twice in development; only a sheet that has been seen slides away.
  let seen = false;
  const frame = requestAnimationFrame(() => (seen = true));
  return () => {
    cancelAnimationFrame(frame);
    const to = document.getElementById("sweep-layer");
    if (!seen || !to || !pace()) return void tl.revert();
    tl.kill();
    const dialog = el.parentElement!;
    const copy = dialog.cloneNode(true) as HTMLElement;
    copy.removeAttribute("data-dialog");
    copy.setAttribute("aria-hidden", "true");
    copy.inert = true;
    copy.style.pointerEvents = "none";
    // Copies lose what was picked in a menu and how far they were scrolled.
    const picked = [...dialog.querySelectorAll("select")].map((x) => x.value);
    copy.querySelectorAll("select").forEach((x, i) => (x.value = picked[i]));
    to.append(copy);
    const [from, into] = [all(dialog, "*"), all(copy, "*")];
    from.forEach((x, i) => x.scrollTop > 0 && (into[i].scrollTop = x.scrollTop));
    const [dim, sheet] = [...copy.children] as HTMLElement[];
    dim.style.animation = "none";
    sfx.play("page");
    const out = gsap
      .timeline({ onComplete: () => copy.remove() })
      .to(sheet, { x: el.offsetWidth * 1.08, rotation: 3.5, transformOrigin: "100% 100%", duration: 0.32 * k, ease: "power2.in" }, 0)
      .to(dim, { opacity: 0, duration: 0.3 * k, ease: "power1.in" }, 0);
    finishWithin(out, 900);
  };
}

let endReport: (() => void) | null = null;

const onScreen = (el: HTMLElement) => {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.bottom > 0 && r.top < innerHeight;
};

/** Copies of the papers showing on a report, laid exactly over them, so they can leave after the page has changed. */
function liftPapers(root: HTMLElement, layer: HTMLElement) {
  return all(root, "[data-slip],[data-loose]:not([data-title])").filter(onScreen).map((el) => {
    const r = el.getBoundingClientRect();
    const copy = el.cloneNode(true) as HTMLElement;
    Object.assign(copy.style, { width: `${r.width}px`, height: `${r.height}px`, margin: "0", transform: "none", opacity: "1", visibility: "visible" });
    // The layout inside depends on how wide the page is.
    const page = el.closest<HTMLElement>("[data-report]")!.getBoundingClientRect();
    const frame = box({ left: `${page.left}px`, top: `${r.top}px`, width: `${page.width}px` }, copy);
    frame.className = "@container";
    copy.style.marginLeft = `${r.left - page.left}px`;
    layer.append(frame);
    return { frame: frame as HTMLElement, right: r.right, small: el.dataset.loose !== undefined };
  });
}

/** A slip of paper that can turn from a line of the sessions list into the title of its page, or back again. */
function sessionSlip(line: HTMLElement, title: HTMLElement) {
  const [l, h] = [line.getBoundingClientRect(), title.getBoundingClientRect()];
  const row = line.cloneNode(true) as HTMLElement;
  Object.assign(row.style, { position: "absolute", left: "0.875rem", top: "0", width: `${l.width}px`, height: `${l.height}px`, border: "none" });
  const name = title.cloneNode(true) as HTMLElement;
  name.className = title.className.replace(/\bpaper\b|\bedge-\d\b/g, "");
  Object.assign(name.style, { position: "absolute", left: "0", top: "0", width: `${h.width}px`, whiteSpace: "nowrap" });
  const window = box({ inset: "0", overflow: "hidden" }, row, name);
  const el = box({ left: "0", top: "0", zIndex: "1" }, window);
  el.className = "paper edge-3";
  const pad = parseFloat(getComputedStyle(document.documentElement).fontSize) * 0.875;
  return {
    el,
    row,
    name,
    asLine: { x: l.left - pad, y: l.top, width: l.width + pad * 2, height: l.height },
    asTitle: { x: h.left, y: h.top, width: h.width, height: h.height },
  };
}

/**
 * Go into one session, or back to the list. Going in, its line lifts off the list and shrinks into the title of the
 * new page while the other papers are swept off to the left, and its sheets slide up from below. Going back runs the
 * same way in reverse. Nothing crosses over anything else on the way.
 * `swap` has to change the page there and then.
 */
export function pullReport(root: HTMLElement, date: number, into: boolean, swap: () => void) {
  endReport?.();
  const k = pace();
  const layer = document.getElementById("sweep-layer");
  if (!k || !layer) return swap();
  const find = () => root.querySelector<HTMLElement>(into ? `[data-session="${date}"]` : "[data-title]");
  // The line and the title are never on the page together, so the first one is measured before it goes.
  const papers = liftPapers(root, layer);
  const before = find()!;
  const stand = before.cloneNode(true) as HTMLElement;
  const was = before.getBoundingClientRect();
  Object.assign(stand.style, { position: "absolute", left: `${was.left}px`, top: `${was.top}px`, width: `${was.width}px`, height: `${was.height}px`, margin: "0" });
  layer.append(stand);
  swap();
  const after = root.querySelector<HTMLElement>(into ? "[data-title]" : `[data-session="${date}"]`);
  const slip = after && onScreen(after) ? sessionSlip(into ? stand : after, into ? after : stand) : null;
  if (slip) stand.replaceWith(slip.el);
  // Nowhere to go back to, as when a session is deleted: the title leaves with the rest.
  else papers.unshift({ frame: stand, right: was.right, small: true });

  // Measured before anything is moved. Whatever is below the window can simply be there.
  const slips = all(root, "[data-slip]").filter(onScreen);
  const loose = all(root, "[data-loose]").filter((el) => el !== after);
  const arriving = [...loose, ...slips].map((el) => ({ el, right: el.getBoundingClientRect().right }));
  const tl = gsap.timeline({ onComplete: () => endReport?.() });
  endReport = () => {
    endReport = null;
    tl.progress(1).kill();
    [...papers.map((p) => p.frame), slip?.el].forEach((el) => el?.remove());
    gsap.set([...slips, ...loose, after], { clearProps: "transform,opacity,visibility" });
  };
  // The line has been picked up, so it leaves a gap in the list it came from.
  const gap = layer.querySelector<HTMLElement>(`.\\@container [data-session="${date}"]`);
  if (gap) gap.style.visibility = "hidden";
  const tilt = (i: number) => [-1.6, 1.2, -1, 1.5][i % 4];
  // Everything moves the same distance, so the sheets keep their order and never overlap.
  const below = innerHeight * 0.9;

  if (slip) {
    const [from, to] = into ? [slip.asLine, slip.asTitle] : [slip.asTitle, slip.asLine];
    const [hide, show] = into ? [slip.row, slip.name] : [slip.name, slip.row];
    tl.set(after, { autoAlpha: 0 }, 0)
      .fromTo(slip.el, from, { ...to, duration: 0.56 * k, ease: "power3.inOut" }, 0)
      .to(slip.el, { "--lift": 0.55, duration: 0.2 * k, ease: "power2.out" }, 0)
      .to(slip.el, { "--lift": 0, duration: 0.2 * k, ease: "power2.in" }, 0.36 * k)
      .fromTo(hide, { opacity: 1 }, { opacity: 0, duration: 0.16 * k, ease: "none" }, 0.14 * k)
      .fromTo(show, { opacity: 0 }, { opacity: 1, duration: 0.18 * k, ease: "none" }, 0.28 * k)
      .set(after, { autoAlpha: 1 }, 0.58 * k)
      .set(slip.el, { autoAlpha: 0 }, 0.58 * k)
      .call(() => sfx.play("card"), [], 0.5 * k);
  }
  sfx.play("sweep");
  if (into) {
    tl.to(papers.map((p) => p.frame), { x: (i) => -papers[i].right - 40, rotation: tilt, duration: 0.36 * k, ease: "power2.in", stagger: 0.02 * k }, 0)
      .from(slips, { y: below, rotation: tilt, duration: 0.62 * k, ease: "power3.out", stagger: 0.045 * k }, 0.3 * k)
      .from(loose, { autoAlpha: 0, y: "-0.6rem", duration: 0.26 * k, ease: "power2.out", stagger: 0.04 * k }, 0.5 * k)
      .call(() => sfx.play("page"), [], 0.34 * k);
  } else {
    const leaving = (small: boolean) => papers.filter((p) => p.small === small).map((p) => p.frame).reverse();
    tl.to(leaving(true), { opacity: 0, duration: 0.14 * k, ease: "none" }, 0)
      .to(leaving(false), { y: below, rotation: tilt, duration: 0.34 * k, ease: "power2.in", stagger: 0.015 * k }, 0)
      .from(arriving.map((a) => a.el), { x: (i) => -arriving[i].right - 40, rotation: tilt, duration: 0.56 * k, ease: "power3.out", stagger: 0.025 * k }, 0.22 * k);
    if (slip) tl.fromTo(after, { backgroundColor: "rgba(242, 211, 93, 0.6)" }, { backgroundColor: "rgba(242, 211, 93, 0)", duration: 0.8 * k, ease: "power1.in", clearProps: "backgroundColor" }, 0.58 * k);
  }
  finishWithin(tl, 2600);
}

/** Strips of paper growing to length, for bars. */
export function growStrips(root: HTMLElement, moved = false) {
  const k = pace();
  if (!k) return;
  const ctx = gsap.context(() => {
    gsap.from(all(root, "[data-strip]"), { scaleX: 0, transformOrigin: "0% 50%", duration: 0.5 * k, ease: "power3.out", stagger: 0.05, delay: moved ? 0.8 * k : 0 });
    // Brought in another way: see pullReport.
    if (!moved) gsap.from(all(root, "[data-slip]"), { y: "1.5rem", rotation: (i) => (i % 2 ? 2 : -2), autoAlpha: 0, duration: 0.4 * k, ease: "power3.out", stagger: 0.06, clearProps: "transform" });
  }, root);
  return () => ctx.revert();
}

/** A pencil ring, drawn in one stroke, or put there whole with `done`. */
export function drawPencil(svg: SVGSVGElement, delay = 0, done = false) {
  const path = svg.firstElementChild as SVGPathElement;
  const k = pace();
  gsap.killTweensOf(svg);
  gsap.set(svg, { opacity: 0.88 });
  if (!k || done) return;
  const len = path.getTotalLength();
  const t = gsap.fromTo(path, { strokeDasharray: `${len} ${len}`, strokeDashoffset: len }, { strokeDashoffset: 0, duration: 0.34 * k, delay, ease: "power1.inOut", clearProps: "strokeDasharray,strokeDashoffset" });
  return () => {
    t.kill();
    gsap.set(path, { clearProps: "strokeDasharray,strokeDashoffset" });
  };
}

/** Rub a ring out again, if there was one. */
export function rubOut(svg: SVGSVGElement, drawn: boolean) {
  gsap.killTweensOf(svg);
  if (drawn && pace()) gsap.to(svg, { opacity: 0, duration: 0.16 });
  else gsap.set(svg, { opacity: 0 });
  return undefined;
}

/** A cut-out pressed onto the page. */
export function pressOn(el: HTMLElement) {
  const k = pace();
  if (!k) return;
  const t = gsap.from(el, { scale: 1.25, rotation: "+=8", "--lift": 1, duration: 0.2 * k, ease: "power3.in" });
  return () => void t.revert();
}

/** A new shoe: two half decks riffled together in the middle of the table. */
export function riffle(el: HTMLElement) {
  const k = pace();
  const [left, right] = [all(el, "[data-half=l]"), all(el, "[data-half=r]")];
  if (!k) return void gsap.set(el, { autoAlpha: 0 });
  const ctx = gsap.context(() => {
    gsap
      .timeline()
      .set(el, { autoAlpha: 1 })
      .from(left, { x: "-9rem", rotation: -16, duration: 0.2 * k, ease: "power2.out" })
      .from(right, { x: "9rem", rotation: 16, duration: 0.2 * k, ease: "power2.out" }, "<")
      .fromTo(left, { x: "-3.4rem", rotation: -9 }, { x: 0, rotation: 0, duration: 0.16 * k, ease: "power2.in", stagger: 0.05 * k })
      .fromTo(right, { x: "3.4rem", rotation: 9 }, { x: 0, rotation: 0, duration: 0.16 * k, ease: "power2.in", stagger: 0.05 * k }, "<0.025")
      .to(el, { y: "-120vh", rotation: 12, duration: 0.34 * k, ease: "back.in(1.2)" }, "+=0.08")
      .set(el, { autoAlpha: 0 });
  }, el);
  return () => ctx.revert();
}
