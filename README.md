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

## Download

Installers for macOS (Apple silicon and Intel), Windows and Linux are attached to each [GitHub Release](../../releases).

macOS builds are signed and notarised once signing is configured (see [Code signing](#code-signing-macos)). Windows builds are not signed: if SmartScreen warns you, choose More info > Run anyway. If a macOS build is unsigned, right-click the app in Applications and choose Open the first time.

## Releasing

CI (`.github/workflows/ci.yml`) lints, type-checks and builds every push and pull request.

To publish a release, tag a version and push the tag:

```bash
git tag v0.2.0
git push origin v0.2.0
```

The release workflow (`.github/workflows/release.yml`) builds installers on macOS, Windows and Linux, uploads them to a new GitHub Release named after the tag, and publishes it. The tag sets the app's version, so there's nothing to bump by hand. Use plain `vX.Y.Z` tags: Windows installers can't take versions like `1.0.0-beta`.

## Code signing (macOS)

Release builds are signed with a Developer ID certificate and notarised by Apple once these secrets exist in the repository's protected **release** environment. That environment only runs for `v*` tags, and only the repository admin can create those tags. Until the secrets are added, releases are built unsigned.

| Secret | Value |
| --- | --- |
| `APPLE_CERTIFICATE` | Developer ID Application certificate exported as `.p12`, base64-encoded |
| `APPLE_CERTIFICATE_PASSWORD` | The password set when exporting the `.p12` |
| `APPLE_SIGNING_IDENTITY` | e.g. `Developer ID Application: Your Name (TEAMID)` |
| `APPLE_API_ISSUER` | App Store Connect API issuer ID |
| `APPLE_API_KEY` | App Store Connect API key ID |
| `APPLE_API_PRIVATE_KEY` | Contents of the downloaded `AuthKey_<KEYID>.p8` |

Setup, done once on the Mac that holds your Apple Developer account:

1. **Certificate request.** Keychain Access > Certificate Assistant > Request a Certificate From a Certificate Authority. Enter your email, choose *Saved to disk*.
2. **Certificate.** At [developer.apple.com > Certificates](https://developer.apple.com/account/resources/certificates/add) choose **Developer ID Application**, upload the request, download the `.cer` and double-click it to add it to your keychain.
3. **Export.** In Keychain Access > My Certificates, right-click the new certificate > Export as `.p12` and set a password.
4. **API key** (for notarisation). In [App Store Connect > Users and Access > Integrations](https://appstoreconnect.apple.com/access/integrations/api), generate a Team Key with the *Developer* role. Download the `.p8` (it can only be downloaded once) and note the Key ID and Issuer ID.
5. **Secrets.** From the repository folder, run these. Each prompts for, or reads, the value without echoing it:

   ```bash
   base64 -i certificate.p12 | gh secret set APPLE_CERTIFICATE --env release
   gh secret set APPLE_CERTIFICATE_PASSWORD --env release
   security find-identity -v -p codesigning   # copy the "Developer ID Application: …" name
   gh secret set APPLE_SIGNING_IDENTITY --env release
   gh secret set APPLE_API_ISSUER --env release
   gh secret set APPLE_API_KEY --env release
   gh secret set APPLE_API_PRIVATE_KEY --env release < AuthKey_KEYID.p8
   ```

6. Delete the exported `.p12` and `.p8` files (keep a backup in a password manager). Signing files are git-ignored as a safety net.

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

## Licence

[MIT](LICENSE)
