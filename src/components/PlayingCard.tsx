"use client";

import { CSSProperties, ReactNode, createContext, useContext, useId } from "react";
import type { Card } from "@/lib/cards";
import { CARD_BACKS, CardBack, CardFace, BackPattern } from "@/lib/palette";

/**
 * Playing cards. Every measurement inside a card is in `cqw` (percent of the card's width),
 * so a card looks identical at every size: only the outer width changes.
 * Cards are 5:7, so the full height is 140cqw.
 */
const WIDTH = {
  /** as big as the space around the cards allows (see "Table layout" in globals.css) */
  table: "w-(--card-w)",
  /** other players' cards: half the size of yours */
  small: "w-(--card-small)",
  /** fixed, for previews in Settings */
  sm: "w-14",
  /** fills its box: the deck being shuffled */
  deck: "w-full",
};

export type CardSize = keyof typeof WIDTH;

/** How cards look; provided once at the top of the app from the settings. */
export interface CardLook {
  fourColor: boolean;
  back: CardBack;
  pattern: BackPattern;
  face: CardFace;
}

export const CardLookContext = createContext<CardLook>({ fourColor: false, back: "red", pattern: "stripes", face: "classic" });

// ---------------------------------------------------------------------------
// Suit artwork (SVG so every size and style renders crisply and identically)

const SUIT_PATH: Record<Card["suit"], ReactNode> = {
  s: (
    <path d="M50 3C61 20 94 36 94 59C94 73 84 82 71 82C63 82 57 78 54 72C55 84 60 92 68 97H32C40 92 45 84 46 72C43 78 37 82 29 82C16 82 6 73 6 59C6 36 39 20 50 3Z" />
  ),
  h: <path d="M50 94C24 72 4 55 4 31C4 15 16 4 30 4C40 4 47 10 50 19C53 10 60 4 70 4C84 4 96 15 96 31C96 55 76 72 50 94Z" />,
  d: <path d="M50 2L87 50L50 98L13 50Z" />,
  c: (
    <>
      <circle cx="50" cy="27" r="21" />
      <circle cx="27" cy="58" r="21" />
      <circle cx="73" cy="58" r="21" />
      <path d="M38 44H62V66H38Z" />
      <path d="M46 60C46 78 40 90 29 97H71C60 90 54 78 54 60Z" />
    </>
  ),
};

/** A plain suit filling its box, in the current colour. */
export const SuitShape = ({ suit }: { suit: Card["suit"] }) => (
  <svg viewBox="0 0 100 100" className="block w-full" fill="currentColor" aria-hidden>
    {SUIT_PATH[suit]}
  </svg>
);

/** Suits are cut-outs glued to the card, so each one throws a sliver of shadow. */
function Suit({ suit, size, style }: { suit: Card["suit"]; size: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 100 100" style={{ width: size, height: size, display: "block", overflow: "visible", ...style }} fill="currentColor" aria-hidden>
      <g fill="#2b1e0a" opacity="0.28" transform="translate(3.5 5.5)">
        {SUIT_PATH[suit]}
      </g>
      {SUIT_PATH[suit]}
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Colours and type

const SERIF = "var(--font-sans)";
const ROUNDED = "var(--font-cut)";
const CONDENSED = "var(--font-cut)";

/** Ink per suit; the four-colour deck makes diamonds blue and clubs green. */
function ink(suit: Card["suit"], four: boolean) {
  if (suit === "h") return "#c63d38";
  if (suit === "d") return four ? "#35609f" : "#c63d38";
  if (suit === "c") return four ? "#37753d" : "#2b2825";
  return "#2b2825";
}

/** The sheet each coloured face is cut from. */
function fill(suit: Card["suit"], four: boolean, muted: boolean): string {
  const red = muted ? "#b9605f" : "#cf4d46";
  const black = muted ? "#57534f" : "#35322f";
  const blue = muted ? "#5f7fb0" : "#3f69ad";
  const green = muted ? "#5c8f5e" : "#3c8043";
  if (suit === "h") return red;
  if (suit === "d") return four ? blue : red;
  if (suit === "c") return four ? green : black;
  return black;
}

const label = (r: Card["rank"]) => (r === "T" ? "10" : r);

// ---------------------------------------------------------------------------
// Building blocks

/**
 * A rank in the face's font. Every rank uses the same font size and tabular (monospaced)
 * digits; "10" is narrowed horizontally to fit, so it is exactly as tall as a 7.
 */
function Rank({
  card,
  font,
  weight,
  size,
  lineHeight,
  spacing = "-0.02em",
  origin = "center",
}: {
  card: Card;
  font: string;
  weight: number;
  size: string;
  lineHeight: number;
  spacing?: string;
  origin?: "center" | "left";
}) {
  const ten = card.rank === "T";
  return (
    <span
      style={{
        display: "inline-block",
        fontFamily: font,
        fontWeight: weight,
        fontSize: size,
        lineHeight,
        fontVariantNumeric: "tabular-nums lining-nums",
        letterSpacing: ten ? "-0.04em" : spacing,
        transform: ten ? "scaleX(0.72)" : undefined,
        transformOrigin: origin === "left" ? "left center" : "center",
        whiteSpace: "nowrap",
      }}
    >
      {label(card.rank)}
    </span>
  );
}

/** Corner index: rank over a small suit. */
function Index({ card, flip, font = SERIF, weight = 700 }: { card: Card; flip?: boolean; font?: string; weight?: number }) {
  return (
    <div
      className="absolute flex flex-col items-center"
      style={{
        width: "17cqw",
        ...(flip ? { right: "4.5cqw", bottom: "4.5cqw", transform: "rotate(180deg)" } : { left: "4.5cqw", top: "4.5cqw" }),
      }}
    >
      <Rank card={card} font={font} weight={weight} size="18cqw" lineHeight={1} />
      <Suit suit={card.suit} size="11.5cqw" style={{ marginTop: "1.2cqw" }} />
    </div>
  );
}

// Pip layouts: [x, y] as fractions of width and height.
const X = [0.335, 0.5, 0.665];
const PIPS: Record<string, [number, number][]> = {
  "2": [[X[1], 0.18], [X[1], 0.82]],
  "3": [[X[1], 0.18], [X[1], 0.5], [X[1], 0.82]],
  "4": [[X[0], 0.18], [X[2], 0.18], [X[0], 0.82], [X[2], 0.82]],
  "5": [[X[0], 0.18], [X[2], 0.18], [X[1], 0.5], [X[0], 0.82], [X[2], 0.82]],
  "6": [[X[0], 0.18], [X[2], 0.18], [X[0], 0.5], [X[2], 0.5], [X[0], 0.82], [X[2], 0.82]],
  "7": [[X[0], 0.18], [X[2], 0.18], [X[1], 0.34], [X[0], 0.5], [X[2], 0.5], [X[0], 0.82], [X[2], 0.82]],
  "8": [[X[0], 0.18], [X[2], 0.18], [X[1], 0.34], [X[0], 0.5], [X[2], 0.5], [X[1], 0.66], [X[0], 0.82], [X[2], 0.82]],
  "9": [[X[0], 0.18], [X[2], 0.18], [X[0], 0.393], [X[2], 0.393], [X[1], 0.5], [X[0], 0.607], [X[2], 0.607], [X[0], 0.82], [X[2], 0.82]],
  T: [[X[0], 0.18], [X[2], 0.18], [X[1], 0.287], [X[0], 0.393], [X[2], 0.393], [X[0], 0.607], [X[2], 0.607], [X[1], 0.713], [X[0], 0.82], [X[2], 0.82]],
};

function Centre({ children, top = "50%" }: { children: ReactNode; top?: string }) {
  return (
    <div className="absolute inset-x-0 flex flex-col items-center" style={{ top, transform: "translateY(-50%)" }}>
      {children}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Faces

function Face({ card, face, four }: { card: Card; face: CardFace; four: boolean }) {
  const c = ink(card.suit, four);

  switch (face) {
    case "large":
      return (
        <div className="absolute inset-0" style={{ color: c }}>
          <Index card={card} />
          <Centre top="54%">
            <Rank card={card} font={SERIF} weight={700} size="62cqw" lineHeight={0.9} spacing="-0.02em" />
            <Suit suit={card.suit} size="30cqw" style={{ marginTop: "5cqw" }} />
          </Centre>
        </div>
      );

    case "minimal":
      return (
        <div className="absolute inset-0" style={{ color: c }}>
          <Centre>
            <Rank card={card} font={ROUNDED} weight={600} size="52cqw" lineHeight={0.9} spacing="0" />
            <span style={{ width: "28cqw", height: "2.2cqw", borderRadius: "2cqw", background: c, opacity: 0.85, margin: "10cqw 0 8cqw" }} />
            <Suit suit={card.suit} size="24cqw" />
          </Centre>
        </div>
      );

    case "jumbo":
      return (
        <div className="absolute inset-0" style={{ color: c }}>
          <div className="absolute inset-x-0 flex justify-center" style={{ top: "5%" }}>
            <Rank card={card} font={ROUNDED} weight={900} size="74cqw" lineHeight={0.85} spacing="-0.03em" />
          </div>
          <div className="absolute inset-x-0 flex justify-center" style={{ bottom: "8%" }}>
            <Suit suit={card.suit} size="48cqw" />
          </div>
        </div>
      );

    case "block": {
      const sheet = fill(card.suit, four, false);
      return (
        <div className="absolute inset-0 text-white" style={{ background: `var(--grain), ${sheet}` }}>
          <Index card={card} font={ROUNDED} weight={800} />
          <div className="absolute inset-x-0 flex justify-center" style={{ bottom: "6%" }}>
            <Rank card={card} font={ROUNDED} weight={900} size="72cqw" lineHeight={0.85} spacing="-0.03em" />
          </div>
        </div>
      );
    }

    case "muted": {
      const sheet = fill(card.suit, four, true);
      return (
        <div className="absolute inset-0 text-white" style={{ background: `var(--grain), ${sheet}` }}>
          <div className="absolute inset-x-0 flex justify-center" style={{ top: "8%" }}>
            <Suit suit={card.suit} size="22cqw" />
          </div>
          <div className="absolute inset-x-0 flex justify-center" style={{ bottom: "6%" }}>
            <Rank card={card} font={CONDENSED} weight={700} size="84cqw" lineHeight={0.8} spacing="0" />
          </div>
        </div>
      );
    }

    case "tile":
      return (
        <div className="absolute inset-0" style={{ color: c }}>
          <div className="absolute" style={{ left: "10cqw", top: "7cqw" }}>
            <Rank card={card} font={ROUNDED} weight={900} size="36cqw" lineHeight={1} spacing="-0.02em" origin="left" />
          </div>
          <div className="absolute" style={{ right: "9cqw", bottom: "13cqw" }}>
            <Suit suit={card.suit} size="52cqw" />
          </div>
        </div>
      );

    default: {
      // classic
      const court = card.rank === "J" || card.rank === "Q" || card.rank === "K";
      return (
        <div className="absolute inset-0" style={{ color: c }}>
          <Index card={card} />
          <Index card={card} flip />
          {card.rank === "A" ? (
            <Centre>
              <Suit suit={card.suit} size={card.suit === "s" ? "58cqw" : "48cqw"} />
            </Centre>
          ) : court ? (
            <div
              className="absolute flex flex-col items-center justify-center"
              style={{ left: "24%", right: "24%", top: "15%", bottom: "15%", border: `1cqw solid ${c}`, outline: `0.5cqw solid ${c}`, outlineOffset: "1.2cqw", borderRadius: "1.5cqw", background: `var(--grain), ${card.suit === "h" || card.suit === "d" ? "#f2d35d" : "#c9d3e4"}` }}
            >
              <span style={{ fontFamily: SERIF, fontWeight: 700, fontSize: "40cqw", lineHeight: 0.9 }}>{card.rank}</span>
              <Suit suit={card.suit} size="22cqw" style={{ marginTop: "4cqw" }} />
            </div>
          ) : (
            PIPS[card.rank].map(([x, y], i) => (
              <div key={i} className="absolute" style={{ left: `${x * 100}%`, top: `${y * 100}%`, transform: `translate(-50%, -50%)${y > 0.5 ? " rotate(180deg)" : ""}` }}>
                <Suit suit={card.suit} size="19cqw" />
              </div>
            ))
          )}
        </div>
      );
    }
  }
}

// ---------------------------------------------------------------------------
// Backs: strips of construction paper woven or laid side by side

function BackFace({ back, pattern }: { back: CardBack; pattern: BackPattern }) {
  const [a, b] = CARD_BACKS[back].colors;
  const style: CSSProperties =
    pattern === "stripes"
      ? { background: `repeating-linear-gradient(45deg, ${a} 0 4.5cqw, ${b} 4.5cqw 9cqw)` }
      : pattern === "diamonds"
        ? {
            background: `repeating-linear-gradient(45deg, ${b} 0 1.2cqw, transparent 1.2cqw 9cqw), repeating-linear-gradient(-45deg, ${b} 0 1.2cqw, transparent 1.2cqw 9cqw), ${a}`,
          }
        : { background: `${b}` };
  return (
    <div className="absolute overflow-hidden" style={{ inset: "6cqw", borderRadius: "2.5cqw", boxShadow: "inset 0 0 0 0.7cqw rgb(43 30 10 / 0.25)", ...style }}>
      <div className="stock-rough absolute inset-0" />
      {pattern === "plain" && <div className="absolute" style={{ inset: "4cqw", borderRadius: "2.5cqw", border: "1cqw solid rgba(255,255,255,0.35)" }} />}
    </div>
  );
}

// ---------------------------------------------------------------------------

/** Each card is cut by hand, so corners vary a little. */
const CORNERS = ["7% 9% 6% 8% / 5% 6.2% 4.6% 5.6%", "9% 6.5% 8.5% 7% / 6.4% 4.6% 6% 5%", "6.5% 8% 9% 6% / 4.6% 5.8% 6.2% 4.4%", "8% 7% 7% 9% / 5.6% 5% 4.8% 6.4%"];

/** A card's entrance: dealt from the shoe or turned over in place, after `delay` ms (see dealCards). */
export interface CardAnim {
  kind: "deal" | "flip";
  delay: number;
}

export function PlayingCard({
  card,
  size = "table",
  fourColor,
  anim,
  spot,
  seed,
}: {
  card?: Card;
  size?: CardSize;
  /** overrides the app-wide setting */
  fourColor?: boolean;
  anim?: CardAnim | null;
  /** its place on the table, so it can slide to a new one */
  spot?: string;
  /** keeps a card lying at the same angle from one decision to the next */
  seed?: string;
}) {
  const look = useContext(CardLookContext);
  const four = fourColor ?? look.fourColor;
  // Laid down by hand too: never quite straight.
  const own = useId();
  const n = [...(seed ?? own)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7) >>> 0;
  const coloured = card && (look.face === "block" || look.face === "muted");

  return (
    <div
      data-card
      data-anim={anim?.kind}
      data-delay={anim?.delay}
      data-spot={spot}
      data-id={spot && (card ? card.rank + card.suit : "")}
      className={`${WIDTH[size]} relative aspect-[5/7] shrink-0 select-none overflow-hidden`}
      style={{
        containerType: "inline-size",
        borderRadius: CORNERS[n % 4],
        rotate: `${(((n >> 3) % 100) / 50 - 1).toFixed(2)}deg`,
        background: `var(--grain-fine), ${card && look.face === "tile" ? "#ece0c8" : "#f9f7f1"}`,
        boxShadow: `${coloured ? "inset 0 0 0 0.05rem rgb(255 255 255 / 0.35)" : "inset 0.05rem 0.05rem 0 rgb(255 255 255 / 0.8)"}, 0 0.04rem 0 rgb(43 30 10 / 0.4), calc(0.1rem + var(--lift) * 0.7rem) calc(0.22rem + var(--lift) * 1.5rem) calc(0.28rem + var(--lift) * 1.2rem) rgb(43 30 10 / 0.36)`,
      }}
    >
      {card ? <Face card={card} face={look.face} four={four} /> : <BackFace back={look.back} pattern={look.pattern} />}
      {anim?.kind === "flip" && (
        // The back of the card, until it's turned over.
        <div data-cover className="absolute inset-0 hidden" style={{ background: "var(--grain-fine), #f9f7f1" }}>
          <BackFace back={look.back} pattern={look.pattern} />
        </div>
      )}
    </div>
  );
}
