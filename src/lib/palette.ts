import type React from "react";

export type PlayColors = "classic" | "gold" | "vegas" | "pink";

type PlaySheet = { H: string; S: string; D: string; Ds?: string; P: string; R: string };

/**
 * Colours for each play, after well-known printed strategy charts. `text` is for letters that aren't plain ink, and
 * `ring` marks a deviation where the usual purple wouldn't show up.
 */
export const PLAY_COLORS: Record<PlayColors, { label: string; sheet: PlaySheet; text?: Partial<PlaySheet>; ring?: string }> = {
  classic: {
    label: "Classic",
    sheet: { H: "var(--color-cut-green)", S: "var(--color-cut-red)", D: "var(--color-cut-yellow)", P: "var(--color-cut-blue)", R: "var(--color-cut-orange)" },
  },
  // Its chart has doubles, splits and surrenders all in one green; here they share a chart, so each gets its own shade.
  gold: {
    label: "Gold & green",
    sheet: { H: "#fdfcf8", S: "#efc518", D: "#18b474", P: "#3fb9b2", R: "#0d6f48" },
    text: { R: "#ffffff" },
  },
  vegas: {
    label: "Vegas",
    sheet: { H: "#ccffcc", S: "#ffcccc", D: "#2fea2f", Ds: "#a3a36c", P: "#2ff2f2", R: "#ffff33" },
  },
  pink: {
    label: "Pink & blue",
    sheet: { H: "#e7e7e7", S: "#f953ea", D: "#fff18d", P: "#a9cbff", R: "#0a2fcb" },
    text: { H: "#0a2fcb", S: "#ffffff", D: "#0a2fcb", P: "#0a2fcb", R: "#ffffff" },
    ring: "#00913f",
  },
};

/** Sets the colours used by everything in PLAY_COLOR and actionSheet. */
export function playVars(c: PlayColors) {
  const { sheet, text, ring } = PLAY_COLORS[c];
  const vars: Record<string, string> = { "--play-ring": ring ?? "#c026d3" };
  for (const a of ["H", "S", "D", "P", "R"] as const) {
    vars[`--play-${a}`] = sheet[a];
    vars[`--play-${a}-text`] = text?.[a] ?? "var(--color-ink)";
  }
  vars["--play-Ds"] = sheet.Ds ?? sheet.D;
  return vars as React.CSSProperties;
}

const SURRENDER = "bg-(--play-R) text-(--play-R-text)";
export const PLAY_COLOR: Record<string, string> = {
  H: "bg-(--play-H) text-(--play-H-text)",
  S: "bg-(--play-S) text-(--play-S-text)",
  D: "bg-(--play-D) text-(--play-D-text)",
  Ds: "bg-(--play-Ds) text-(--play-D-text)",
  P: "bg-(--play-P) text-(--play-P-text)",
  R: SURRENDER,
  Rs: SURRENDER,
  Rp: SURRENDER,
};

/** The sheet each play button is cut from, matching the chart. */
export const actionSheet = (a: string) => ({ sheet: `var(--play-${a})`, ink: `var(--play-${a}-text)` });

/** Green for gains, red for losses, stronger as the value grows. */
export function evBackground(ev: number) {
  const a = Math.min(0.9, Math.abs(ev) * 0.9 + 0.15);
  return { background: ev >= 0 ? `rgba(94,170,86,${a})` : `rgba(224,98,88,${a})` };
}

export type Felt = "green" | "blue" | "red" | "purple" | "charcoal";
export type CardBack = "red" | "blue" | "green" | "black";
export type BackPattern = "stripes" | "diamonds" | "plain";
export type CardFace = "classic" | "large" | "minimal" | "jumbo" | "block" | "muted" | "tile";

/** Table paper: the raised edge sheets, the table itself, and the shade inside anything cut out of it. */
export const FELTS: Record<Felt, { label: string; stops: [string, string, string] }> = {
  green: { label: "Green", stops: ["#7fb57a", "#5c9659", "#3f7443"] },
  blue: { label: "Blue", stops: ["#9aabd8", "#7486b8", "#4d5d91"] },
  red: { label: "Red", stops: ["#d98d8a", "#bb6467", "#8b4248"] },
  purple: { label: "Purple", stops: ["#b09bc2", "#8b709e", "#624d75"] },
  charcoal: { label: "Charcoal", stops: ["#6d6a66", "#4d4b48", "#33312f"] },
};

/** [strip, sheet behind it] */
export const CARD_BACKS: Record<CardBack, { label: string; colors: [string, string] }> = {
  red: { label: "Red", colors: ["#a8383a", "#d0605c"] },
  blue: { label: "Blue", colors: ["#3f5b98", "#6f8cc9"] },
  green: { label: "Green", colors: ["#3b6b40", "#68a064"] },
  black: { label: "Black", colors: ["#2f2d2b", "#5a5753"] },
};

export function feltVars(f: Felt) {
  const [a, b, c] = FELTS[f].stops;
  return { "--felt-1": a, "--felt-2": b, "--felt-3": c } as React.CSSProperties;
}
