"use client";

import { CSSProperties, ReactNode, createContext, useContext, useId } from "react";
import type { Card } from "@/lib/cards";
import { CARD_BACKS, CardBack, CardFace, BackPattern } from "@/lib/palette";

/**
 * Playing cards. Every measurement inside a card is in `cqw` (percent of the card's width),
 * so a card looks identical at every size: only the outer width changes.
 * Cards are 5:7, so the full height is 140cqw.
 */
const WIDTH = { xs: "w-9", sm: "w-14", md: "w-20", lg: "w-28", xl: "w-36", "2xl": "w-44" };

/** Table card size for each Card size setting (S is the old large). */
export const TABLE_CARD: Record<"sm" | "md" | "lg", CardSize> = { sm: "lg", md: "xl", lg: "2xl" };
/** Other players' cards, smaller beside yours. */
export const OTHER_CARD: Record<"sm" | "md" | "lg", CardSize> = { sm: "sm", md: "md", lg: "md" };

export type CardSize = keyof typeof WIDTH;

/** How cards look; provided once at the top of the app from the settings. */
export interface CardLook {
  fourColor: boolean;
  back: CardBack;
  pattern: BackPattern;
  face: CardFace;
}

export const CardLookContext = createContext<CardLook>({ fourColor: false, back: "red", pattern: "stripes", face: "classic" });

const RADIUS = "8% / 5.7%";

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

function Suit({ suit, size, style, gradient }: { suit: Card["suit"]; size: string; style?: CSSProperties; gradient?: [string, string] }) {
  const id = useId();
  return (
    <svg viewBox="0 0 100 100" style={{ width: size, height: size, display: "block", ...style }} fill={gradient ? `url(#${id})` : "currentColor"} aria-hidden>
      {gradient && (
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0.4" y2="1">
            <stop offset="0" stopColor={gradient[0]} />
            <stop offset="1" stopColor={gradient[1]} />
          </linearGradient>
        </defs>
      )}
      {SUIT_PATH[suit]}
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Colours and type

// New York (Apple's system serif) has full-height numerals; Georgia's old-style 7 and 9 sit oddly.
const SERIF = "ui-serif, 'New York', 'Iowan Old Style', 'Times New Roman', serif";
const ROUNDED = "ui-rounded, 'SF Pro Rounded', -apple-system, system-ui, sans-serif";
const CONDENSED = "'Avenir Next Condensed', 'Arial Narrow', 'Roboto Condensed', sans-serif";

/** Ink per suit; the four-colour deck makes diamonds blue and clubs green. */
function ink(suit: Card["suit"], four: boolean) {
  if (suit === "h") return "#d42a2a";
  if (suit === "d") return four ? "#1f5fd6" : "#d42a2a";
  if (suit === "c") return four ? "#16803c" : "#16181d";
  return "#16181d";
}

/** Fill colours for the coloured faces: [top, bottom]. */
function fill(suit: Card["suit"], four: boolean, muted: boolean): [string, string] {
  const red = muted ? ["#b3484c", "#a23f43"] : ["#ef4444", "#b91c1c"];
  const black = muted ? ["#32353c", "#2a2d33"] : ["#3f4350", "#15171c"];
  const blue = muted ? ["#3b6694", "#335b85"] : ["#3b82f6", "#1d4ed8"];
  const green = muted ? ["#3f7c53", "#376f4a"] : ["#22c55e", "#15803d"];
  if (suit === "h") return red as [string, string];
  if (suit === "d") return (four ? blue : red) as [string, string];
  if (suit === "c") return (four ? green : black) as [string, string];
  return black as [string, string];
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
      const [a, b] = fill(card.suit, four, false);
      return (
        <div className="absolute inset-0 text-white" style={{ background: `linear-gradient(165deg, ${a}, ${b})` }}>
          <Index card={card} font={ROUNDED} weight={800} />
          <div className="absolute inset-x-0 flex justify-center" style={{ bottom: "6%" }}>
            <Rank card={card} font={ROUNDED} weight={900} size="72cqw" lineHeight={0.85} spacing="-0.03em" />
          </div>
        </div>
      );
    }

    case "muted": {
      const [a, b] = fill(card.suit, four, true);
      return (
        <div className="absolute inset-0 text-white" style={{ background: `linear-gradient(180deg, ${a}, ${b})` }}>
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
            <Suit suit={card.suit} size="52cqw" gradient={[`${c}b3`, c]} />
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
              style={{ left: "24%", right: "24%", top: "15%", bottom: "15%", border: `1.2cqw solid ${c}`, borderRadius: "5cqw", background: `${c}0d` }}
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
// Backs

function BackFace({ back, pattern }: { back: CardBack; pattern: BackPattern }) {
  const [a, b] = CARD_BACKS[back].colors;
  const style: CSSProperties =
    pattern === "stripes"
      ? { background: `repeating-linear-gradient(45deg, ${a} 0 4.5cqw, ${b} 4.5cqw 9cqw)` }
      : pattern === "diamonds"
        ? {
            background: `repeating-linear-gradient(45deg, ${b} 0 1.2cqw, transparent 1.2cqw 9cqw), repeating-linear-gradient(-45deg, ${b} 0 1.2cqw, transparent 1.2cqw 9cqw), ${a}`,
          }
        : { background: `linear-gradient(160deg, ${b}, ${a})` };
  return (
    <div className="absolute overflow-hidden" style={{ inset: "5cqw", borderRadius: "4cqw", ...style }}>
      {pattern === "plain" && <div className="absolute" style={{ inset: "4cqw", borderRadius: "2.5cqw", border: "1cqw solid rgba(255,255,255,0.35)" }} />}
    </div>
  );
}

// ---------------------------------------------------------------------------

export function PlayingCard({
  card,
  size = "md",
  fourColor,
  className = "",
  style,
}: {
  card?: Card;
  size?: CardSize;
  /** overrides the app-wide setting */
  fourColor?: boolean;
  className?: string;
  /** extra styles, e.g. an animation delay */
  style?: CSSProperties;
}) {
  const look = useContext(CardLookContext);
  const four = fourColor ?? look.fourColor;
  const tile = card && look.face === "tile";
  const coloured = card && (look.face === "block" || look.face === "muted");

  return (
    <div
      className={`${WIDTH[size]} ${className} relative aspect-[5/7] shrink-0 select-none overflow-hidden`}
      style={{
        containerType: "inline-size",
        borderRadius: tile ? "14% / 10%" : look.face === "muted" && card ? "6% / 4.3%" : RADIUS,
        background: tile ? "linear-gradient(180deg, #fffdf8, #efeadf)" : coloured ? undefined : "#fbfbf9",
        boxShadow: tile
          ? "0 6px 14px rgba(0,0,0,0.28), 0 1px 2px rgba(0,0,0,0.2)"
          : coloured
            ? // a fine light edge keeps coloured cards distinct on any felt
              "inset 0 0 0 1px rgba(255,255,255,0.28), 0 6px 14px rgba(0,0,0,0.3), 0 1px 2px rgba(0,0,0,0.25)"
            : "0 1px 0 rgba(255,255,255,0.6) inset, 0 6px 14px rgba(0,0,0,0.28), 0 1px 2px rgba(0,0,0,0.2)",
        ...style,
      }}
    >
      {card ? <Face card={card} face={look.face} four={four} /> : <BackFace back={look.back} pattern={look.pattern} />}
      {/* Tile's raised bottom edge. Drawn as a child: cqw on the card itself would measure the window. */}
      {tile && <div className="absolute inset-x-0 bottom-0" style={{ height: "3.5cqw", background: "linear-gradient(180deg, #ddd7c8, #cfc8b6)" }} />}
    </div>
  );
}
