/**
 * Paper, made in code: no image files to ship.
 *
 * The grain is modelled on CC0 scans of construction paper (opengameart.org/content/construction-paper-backgrounds).
 * Measured from the scans: brightness varies by about 3% (standard deviation), detail is gone within ~4px,
 * and what reads as "noise" is really thousands of short curved fibres lying mostly along the sheet, plus the
 * odd long pale one. So that's what gets drawn, as see-through strokes that work over any colour.
 *
 * Edges are polygons with a little wobble: long facets for scissors, many small bites for a tear.
 */

/** Small seeded random generator, so every sheet looks the same on every visit. */
export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TILE = 320;

interface Grain {
  fibres: number;
  alpha: number;
  /** long stray fibres and flecks */
  strays: number;
  flecks: number;
}

function grainTile(seed: number, { fibres, alpha, strays, flecks }: Grain) {
  const rnd = seeded(seed);
  const scale = 2;
  const c = document.createElement("canvas");
  c.width = c.height = TILE * scale;
  const g = c.getContext("2d");
  if (!g) return c;
  g.scale(scale, scale);
  g.lineCap = "round";
  const fibre = (len: number, width: number, style: string, spread: number) => {
    const x = rnd() * TILE;
    const y = rnd() * TILE;
    // Papermaking lays fibres roughly along the sheet.
    const angle = (rnd() + rnd() + rnd() - 1.5) * spread;
    const bend = (rnd() - 0.5) * len * 0.7;
    const dx = Math.cos(angle) * len;
    const dy = Math.sin(angle) * len;
    g.strokeStyle = style;
    g.lineWidth = width;
    // Redrawn past each edge it crosses, so the tile repeats without a seam.
    for (const ox of x + len > TILE ? [0, -TILE] : x - len < 0 ? [0, TILE] : [0]) {
      for (const oy of y + len > TILE ? [0, -TILE] : y - len < 0 ? [0, TILE] : [0]) {
        g.beginPath();
        g.moveTo(x + ox, y + oy);
        g.quadraticCurveTo(x + ox + dx / 2 - Math.sin(angle) * bend, y + oy + dy / 2 + Math.cos(angle) * bend, x + ox + dx, y + oy + dy);
        g.stroke();
      }
    }
  };
  for (let i = 0; i < fibres; i++) {
    const a = alpha * (0.4 + rnd());
    fibre(1.2 + rnd() ** 2 * 6, 0.45 + rnd() * 0.45, i % 2 ? `rgba(255,255,255,${a})` : `rgba(30,20,8,${a * 0.85})`, 1.7);
  }
  for (let i = 0; i < strays; i++) fibre(5 + rnd() * 6, 0.55, `rgba(255,246,210,${0.14 + rnd() * 0.16})`, 3);
  for (let i = 0; i < flecks; i++) {
    g.fillStyle = `rgba(60,38,16,${0.15 + rnd() * 0.3})`;
    g.beginPath();
    g.ellipse(rnd() * TILE, rnd() * TILE, 0.4 + rnd() * 1.1, 0.3 + rnd() * 0.5, rnd() * 3, 0, 7);
    g.fill();
  }
  return c;
}

interface Crumple {
  /** pixels along each side */
  size: number;
  strength: number;
  /** how far creases stray from straight */
  wander: number;
  /** sizes of facet: how many there are, how far they tip and how sharp their creases are */
  layers: [count: number, tip: number, crease: number][];
}

/**
 * Paper that's been screwed up and flattened out again. It's a patchwork of flat facets, each tipped its own way
 * and so catching the light differently, with a worn crease where two meet. A few sizes of facet are laid over each
 * other, and distances wrap round the edges so the tile repeats.
 */
function* crumpleTile(seed: number, { size: n, strength, wander: stray, layers }: Crumple): Generator<void, HTMLCanvasElement> {
  const rnd = seeded(seed);
  const c = document.createElement("canvas");
  c.width = c.height = n;
  const g = c.getContext("2d");
  if (!g) return c;
  const light = new Float32Array(n * n);
  // Creases wander rather than running dead straight. Whole numbers of waves, so it still repeats.
  const waves = Array.from({ length: 10 }, (_, i) => {
    const f = 1 + Math.floor(i / 2) * 2;
    return { fx: Math.round((rnd() - 0.5) * 2 * f) || 1, fy: Math.round((rnd() - 0.5) * 2 * f) || 1, at: rnd() * 7, by: (stray * n) / 256 / f };
  });
  const turn = (Math.PI * 2) / n;
  const wander = (x: number, y: number, odd: number) => waves.reduce((v, w, i) => (i % 2 === odd ? v + Math.sin((x * w.fx + y * w.fy) * turn + w.at) * w.by : v), 0);
  const warpX = new Float32Array(n * n);
  const warpY = new Float32Array(n * n);
  for (let y = 0; y < n; y++) {
    if (y % 32 === 31) yield;
    for (let x = 0; x < n; x++) {
      // Wrapped into the tile, so the nearest copy of a facet is never more than one tile away.
      warpX[y * n + x] = (x + wander(x, y, 0) + n) % n;
      warpY[y * n + x] = (y + wander(x, y, 1) + n) % n;
    }
  }
  for (const [count, tip, crease] of layers) {
    const facets = Array.from({ length: count }, () => {
      const a = rnd() * Math.PI * 2;
      return { x: rnd() * n, y: rnd() * n, dx: Math.cos(a), dy: Math.sin(a), level: rnd() - 0.5 };
    });
    const fx = Float32Array.from(facets, (f) => f.x);
    const fy = Float32Array.from(facets, (f) => f.y);
    const size = n / Math.sqrt(count);
    for (let p = 0; p < n * n; p++) {
      if (p % (n * 16) === 0) yield;
      // The two nearest facets. This runs millions of times, hence the plain loop.
      let d1 = 1e9;
      let d2 = 1e9;
      let best = 0;
      let bx = 0;
      let by = 0;
      for (let i = 0; i < count; i++) {
        let ox = warpX[p] - fx[i];
        let oy = warpY[p] - fy[i];
        if (ox > n / 2) ox -= n;
        else if (ox < -n / 2) ox += n;
        if (oy > n / 2) oy -= n;
        else if (oy < -n / 2) oy += n;
        const d = ox * ox + oy * oy;
        if (d < d1) {
          d2 = d1;
          d1 = d;
          best = i;
          bx = ox;
          by = oy;
        } else if (d < d2) d2 = d;
      }
      const f = facets[best];
      const edge = Math.sqrt(d2) - Math.sqrt(d1);
      // Lit on the side facing the lamp (top left), in shade on the other.
      const fold = edge < 3 ? (1 - edge / 3) * (bx + by < 0 ? crease : -crease) : 0;
      light[p] += tip * (f.level + ((bx * f.dx + by * f.dy) / size) * 0.9) + fold;
    }
  }
  const img = g.createImageData(n, n);
  const px = img.data;
  for (let p = 0, o = 0; p < light.length; p++, o += 4) {
    const bright = light[p] > 0;
    px[o] = bright ? 255 : 43;
    px[o + 1] = bright ? 255 : 30;
    px[o + 2] = bright ? 255 : 10;
    px[o + 3] = Math.min(1, Math.abs(light[p])) * strength * (bright ? 1.5 : 1) * 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

/** A rubber stamp never inks evenly: a mask that's mostly solid with dry patches. */
function inkTile(seed: number) {
  const rnd = seeded(seed);
  const c = document.createElement("canvas");
  c.width = c.height = 200;
  const g = c.getContext("2d");
  if (!g) return c;
  g.fillRect(0, 0, 200, 200);
  g.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 1100; i++) {
    g.fillStyle = `rgba(0,0,0,${0.2 + rnd() * 0.6})`;
    g.beginPath();
    g.arc(rnd() * 200, rnd() * 200, rnd() ** 3 * 1.8 + 0.3, 0, 7);
    g.fill();
  }
  return c;
}

/** How far in from the edge, in rem so it follows the interface scale. */
const px = (n: number) => `${(n / 16).toFixed(3)}rem`;

/** A four-sided sheet whose edges wander by up to `amp` px. `steps` facets per side (across, down). */
function edgePolygon(seed: number, amp: number, across: number, down: number) {
  const rnd = seeded(seed);
  const off = () => px(rnd() * amp);
  const pts: string[] = [];
  const jitter = (i: number, n: number) => (i === 0 ? 0 : ((i + (rnd() - 0.5) * 0.6) / n) * 100);
  for (let i = 0; i < across; i++) pts.push(`${jitter(i, across).toFixed(2)}% ${off()}`);
  for (let i = 0; i < down; i++) pts.push(`calc(100% - ${off()}) ${jitter(i, down).toFixed(2)}%`);
  for (let i = 0; i < across; i++) pts.push(`${(100 - jitter(i, across)).toFixed(2)}% calc(100% - ${off()})`);
  for (let i = 0; i < down; i++) pts.push(`${off()} ${(100 - jitter(i, down)).toFixed(2)}%`);
  return `polygon(${pts.join(",")})`;
}

/** Only the top and bottom are torn, for strips and full-width sheets. */
function tornStrip(seed: number, amp: number, steps: number) {
  const rnd = seeded(seed);
  let drift = amp / 2;
  const next = () => {
    drift = Math.min(amp, Math.max(0, drift + (rnd() - 0.5) * amp * 0.9));
    return px(drift);
  };
  const pts: string[] = [];
  for (let i = 0; i <= steps; i++) pts.push(`${((i / steps) * 100).toFixed(2)}% ${next()}`);
  for (let i = steps; i >= 0; i--) pts.push(`${((i / steps) * 100).toFixed(2)}% calc(100% - ${next()})`);
  return `polygon(${pts.join(",")})`;
}

/** The long torn edges. Only a few things use them, so they're set on those rather than shared with every element. */
export const TORN_EDGE = edgePolygon(103, 4.5, 34, 16);
export const STRIPS = [211, 223, 241].map((seed) => tornStrip(seed, 16, 90));

let installed = false;

/**
 * Make the paper and hand it to CSS as custom properties (see "Paper" in globals.css).
 *
 * The textures are passed as short blob links, never as data URLs: custom properties are inherited, so browsers
 * copy and compare them whenever an element's style changes. Megabytes of image text there brought animations
 * down to 5 frames a second in Safari's engine.
 */
export function installPaper() {
  if (installed || typeof document === "undefined") return;
  installed = true;
  const set = (k: string, v: string) => document.documentElement.style.setProperty(k, v);
  [31, 47, 59, 83].forEach((seed, i) => set(`--cut-${i + 1}`, edgePolygon(seed, 2.6, 3, 2)));
  const show = (name: string, c: HTMLCanvasElement) => c.toBlob((blob) => blob && set(name, `url(${URL.createObjectURL(blob)})`));
  // Construction paper, smoother printing stock and the dry patches of a stamp.
  show("--grain", grainTile(7, { fibres: 26000, alpha: 0.1, strays: 14, flecks: 10 }));
  show("--grain-fine", grainTile(11, { fibres: 20000, alpha: 0.04, strays: 0, flecks: 0 }));
  show("--ink-mask", inkTile(5));
  // Creases are slow to work out and only the receipt uses them, so they're done a few rows at a time.
  const creases = crumpleTile(37, { size: 256, strength: 0.26, wander: 9, layers: [[9, 0.42, 0.7], [30, 0.3, 0.5], [90, 0.14, 0.2]] });
  const next = () => {
    const step = creases.next();
    if (step.done) show("--creases", step.value);
    else setTimeout(next, 15);
  };
  next();
}

/** A hand-drawn ring round a w×h box: squarer than an ellipse so it clears the words, and it overshoots where it meets. */
export function pencilRing(seed: number, w: number, h: number) {
  const rnd = seeded(seed * 7919 + 13);
  const pts: [number, number][] = [];
  const start = -2.5 + rnd() * 0.7;
  const n = 16;
  const round = (v: number) => Math.sign(v) * Math.abs(v) ** 0.78;
  for (let i = 0; i <= n + 1; i++) {
    const a = start + (i / n) * Math.PI * 2;
    const r = 0.97 + (rnd() - 0.5) * 0.07 + (i / n) * 0.06;
    pts.push([w / 2 + round(Math.cos(a)) * (w / 2) * r, h / 2 + round(Math.sin(a)) * (h / 2) * r]);
  }
  return smooth(pts);
}

/** A smooth line through points (Catmull-Rom as Béziers). */
export function smooth(p: [number, number][], closed = false) {
  const n = p.length;
  const at = (i: number) => (closed ? p[(i + n) % n] : p[Math.min(n - 1, Math.max(0, i))]);
  let d = `M${p[0].map((v) => v.toFixed(1)).join(" ")}`;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    d += `C${(b[0] + (c[0] - a[0]) / 6).toFixed(1)} ${(b[1] + (c[1] - a[1]) / 6).toFixed(1)} ${(c[0] - (e[0] - b[0]) / 6).toFixed(1)} ${(c[1] - (e[1] - b[1]) / 6).toFixed(1)} ${c[0].toFixed(1)} ${c[1].toFixed(1)}`;
  }
  return closed ? `${d}Z` : d;
}

/** A w×h sheet with a wavy hole cut out of it, `inset` px in from the sides. */
export function windowPath(w: number, h: number, inset: number, seed: number) {
  const rnd = seeded(seed);
  const waves = [2, 3, 5, 7].map((k) => ({ k, a: ((rnd() * 0.6 + 0.4) * inset) / (k + 1), p: rnd() * 6.28 }));
  const pts: [number, number][] = [];
  const n = 48;
  const e = 2 / 7; // squarer than an ellipse, so the hole follows the window
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    const [c, s] = [Math.cos(t), Math.sin(t)];
    const wob = waves.reduce((v, x) => v + Math.sin(t * x.k + x.p) * x.a, 0);
    pts.push([
      w / 2 + Math.sign(c) * Math.abs(c) ** e * (w / 2 - inset + wob),
      h / 2 + Math.sign(s) * Math.abs(s) ** e * (h / 2 - inset + wob),
    ]);
  }
  return `M-40 -40H${w + 40}V${h + 40}H-40Z${smooth(pts, true)}`;
}
