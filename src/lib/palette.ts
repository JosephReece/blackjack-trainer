import type React from "react";

/**
 * Colours for each play, following the classic printed strategy card:
 * hit green, stand red, double yellow, split blue, surrender orange.
 */
export const PLAY_COLOR: Record<string, string> = {
  H: "bg-cut-green text-ink",
  S: "bg-cut-red text-ink",
  D: "bg-cut-yellow text-ink",
  Ds: "bg-cut-yellow text-ink",
  P: "bg-cut-blue text-ink",
  R: "bg-cut-orange text-ink",
  Rs: "bg-cut-orange text-ink",
  Rp: "bg-cut-orange text-ink",
};

/** The sheet each play button is cut from, matching the chart. */
export const ACTION_SHEET: Record<string, string> = {
  H: "var(--color-cut-green)",
  S: "var(--color-cut-red)",
  D: "var(--color-cut-yellow)",
  P: "var(--color-cut-blue)",
  R: "var(--color-cut-orange)",
};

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
