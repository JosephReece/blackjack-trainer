# Joe's Blackjack Trainer

A desktop app for practising blackjack basic strategy, card counting, deviations and bet spreads. Built with [Tauri 2](https://tauri.app), [Next.js](https://nextjs.org) (static export) and Tailwind CSS.

## Features

**Training**: play real hands dealt from one shoe and pick what to practise:
- Basic strategy (hard, soft and pair hands)
- Deviations (Illustrious 18, Fab 4 surrenders, insurance)
- Count tracking, with periodic running-count checks
- Bet spread, betting each hand from your ramp

**Drills**: one quick exercise per session: card flash (running count), true count conversion, deviations, bet spread, or strategy flashcards.

**Also**
- Strategy charts in the style of a printed card, with EV and a true-count selector that highlights deviations
- House-rule presets for UK casinos, plus full rule settings (decks, S17/H17, DAS, surrender, no hole card, doubling restrictions)
- Counting systems: Hi-Lo, KO, Hi-Opt I and II, Omega II, Zen, Red 7, Wong Halves
- Points or bankroll scoring, session and per-decision timers
- Session history, a stats page and per-session reviews that value each mistake in EV lost
- Card styles, felt colours, card animations and synthesised sound effects

Settings and history are stored locally on your machine.

## Development

Requirements: Node.js 20+ and a Rust toolchain ([rustup](https://rustup.rs)).

```bash
npm install
npm run app:dev      # desktop window with hot reload
npm run dev          # browser only, http://localhost:3000
npm run app:build    # release bundle in src-tauri/target/release/bundle/
```

## Keyboard

| Key | Action |
| --- | --- |
| `H` `S` `D` `P` `R` | Hit, stand, double, split, surrender |
| `Y` / `N` | Take or decline insurance |
| `1`–`9` | Choose a bet |
| `Enter` | Start, or submit a count |
| `Space` | Next hand |
| `C` | Strategy charts |
| `M` | Mute or unmute |
| `Esc` | Pause, or close a panel |

## Notes

Strategy charts are multi-deck; EV figures come from an infinite-deck model. Deviation indices are Hi-Lo values. House-rule presets reflect typical published rules and vary between casinos, so check the table's rule card.
