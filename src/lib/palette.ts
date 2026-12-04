import type React from "react";

/**
 * Colours for each play, following the classic printed strategy card:
 * hit green, stand red, double yellow, split blue, surrender orange.
 */
export const PLAY_COLOR: Record<string, string> = {
  H: "bg-green-500 text-zinc-950",
  S: "bg-red-500 text-zinc-950",
  D: "bg-yellow-300 text-zinc-950",
  Ds: "bg-yellow-300 text-zinc-950",
  P: "bg-sky-400 text-zinc-950",
  R: "bg-orange-400 text-zinc-950",
  Rs: "bg-orange-400 text-zinc-950",
  Rp: "bg-orange-400 text-zinc-950",
};

/** Small colour marker on the play buttons, matching the chart colours. */
export const ACTION_ACCENT: Record<string, string> = {
  H: "bg-green-400",
  S: "bg-red-400",
  D: "bg-yellow-300",
  P: "bg-sky-400",
  R: "bg-orange-400",
};

/** Green for gains, red for losses, stronger as the value grows. */
export function evBackground(ev: number) {
  const a = Math.min(0.9, Math.abs(ev) * 0.9 + 0.15);
  return { background: ev >= 0 ? `rgba(34,197,94,${a})` : `rgba(239,68,68,${a})` };
}

export type Felt = "green" | "blue" | "red" | "purple" | "charcoal";
export type CardBack = "red" | "blue" | "green" | "black";
export type BackPattern = "stripes" | "diamonds" | "plain";
export type CardFace = "classic" | "large" | "minimal" | "jumbo" | "block" | "muted" | "tile";

/** Table felt: centre, middle and edge of the radial gradient. */
export const FELTS: Record<Felt, { label: string; stops: [string, string, string] }> = {
  green: { label: "Green", stops: ["#13875a", "#0b5c3d", "#063524"] },
  blue: { label: "Blue", stops: ["#1f6fb0", "#134a7a", "#0a2a4a"] },
  red: { label: "Red", stops: ["#a8323a", "#701f27", "#3d0f15"] },
  purple: { label: "Purple", stops: ["#6b3fa0", "#46276b", "#25143b"] },
  charcoal: { label: "Charcoal", stops: ["#4a4f57", "#2c3036", "#15171a"] },
};

export const CARD_BACKS: Record<CardBack, { label: string; colors: [string, string] }> = {
  red: { label: "Red", colors: ["#7f1d1d", "#b91c1c"] },
  blue: { label: "Blue", colors: ["#1e3a8a", "#2563eb"] },
  green: { label: "Green", colors: ["#14532d", "#15803d"] },
  black: { label: "Black", colors: ["#111827", "#374151"] },
};

export function feltVars(f: Felt) {
  const [a, b, c] = FELTS[f].stops;
  return { "--felt-1": a, "--felt-2": b, "--felt-3": c } as React.CSSProperties;
}
