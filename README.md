# Joe's Blackjack Trainer

A desktop and web app for practising blackjack basic strategy, card counting, deviations and bet spreads. Built with [Tauri 2](https://tauri.app), [Next.js](https://nextjs.org) (static export) and Tailwind CSS.

Try it in the browser at **https://josephreece.github.io/blackjack-trainer/**, or download the desktop app from [Releases](../../releases).

## Features

**Training**: play real hands dealt from one shoe and pick what to practise:
- Basic strategy (hard, soft and pair hands)
- Deviations, with a true-count range to focus on (for example −1 to +5) and insurance
- Count tracking, with periodic running-count checks and a discard tray to judge decks left from
- Bet spread, betting each hand from your ramp

Deal targeted hands (every round is a decision) or naturally from the shoe, and make just the first decision or play every hand through, splits included. Plays within a small EV margin of the best (0.005 units by default) count as close calls and are marked right.

**Drills**: quick exercises for skills a table session doesn't isolate, each with its own options and a crib sheet:
- Card flash: cards flash past, then enter the running count
- True count: convert a running count and decks left
- Discard tray: judge how many decks are left from the height of the discard tray
- Quick add: remember a count, total a hand that shows for a moment (soft 18, hard 9), then recall the count

**Also**
- Strategy charts in the style of a printed card, worked out from EV for the selected rules, with a true-count selector that highlights deviations and a cog for changing rules on the spot
- House-rule presets for UK and US casinos, plus full rule settings (decks, S17/H17, DAS, surrender, hole card: peek, no hole card or original bets only, doubling restrictions)
- Counting systems: Hi-Lo, KO, Hi-Opt I and II, Omega II, Zen, Red 7, Wong Halves
- Points or bankroll scoring (with EV lost shown as you play), session and per-decision timers
- Framerate graphs under Settings > Developer tools, to see how smoothly it runs on your machine
- Session history, a stats page and per-session reviews that value each mistake in EV lost
- Fits any window, from a phone to a large monitor: cards size themselves to the space, with a UI scale setting for everything
- A paper look throughout: cut-out cards, a notepad of options, charts that unfold like a leaflet and a receipt at the end. Textures, animations ([GSAP](https://gsap.com)) and sound effects are all made in code, and can be turned down or off
- Background music, one song for the menus and one for a session, with its own switch and volume
- Card styles, card backs, table paper and strategy chart colours
- The desktop app says when there's a newer version to download. It asks GitHub once each time it opens, which is the only time it goes online by itself, and can be turned off under Settings > Updates

Settings and history are stored locally: in the app's storage on desktop, or in the browser's local storage on the web version (per browser, so they don't sync between devices).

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
git tag v0.3.0
git push origin v0.3.0
```

The same tag also redeploys the web version: `.github/workflows/pages.yml` builds the static export with the `/blackjack-trainer` base path and publishes it to GitHub Pages. It can also be run by hand from the Actions tab. Pushes to `main` don't redeploy the site.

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
| `H` / `S` | Call your total hard or soft in Quick add |
| `1`–`9` | Add a chip to your bet (`0` sits out, `Backspace` undoes) |
| `Enter` | Start, deal a bet, or submit a number |
| `Space` | Next hand |
| `C` | Strategy charts |
| `M` | Mute or unmute everything |
| `Esc` | Pause, or close a panel |

## Notes

Basic strategy and deviations are worked out from expected value, not copied from fixed tables. The model uses the shoe's real deck count with the player's cards and the dealer's upcard removed, and shifts the composition for the true count. Charts and indices therefore follow whichever rules you pick, including single and double deck. Deviation indices are computed for Hi-Lo. House-rule presets reflect typical published rules and vary between casinos, so check the table's rule card.

## Credits

Both songs are by Kevin MacLeod, and are used with silence trimmed, volume adjusted and files made smaller:

- "[Lobby Time](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1600054)" Kevin MacLeod (incompetech.com), licensed under [Creative Commons: By Attribution 4.0](https://creativecommons.org/licenses/by/4.0/)
- "[Cool Vibes](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100863)" Kevin MacLeod (incompetech.com), licensed under [Creative Commons: By Attribution 4.0](https://creativecommons.org/licenses/by/4.0/)

The fonts are [Besley](https://fontsource.org/fonts/besley), [Londrina Solid](https://fontsource.org/fonts/londrina-solid) and [Gaegu](https://fontsource.org/fonts/gaegu), under the SIL Open Font License 1.1.

The doodles in the notebook have been recoloured to match the pencil:

- The playing card, shark fin and lucky cat are from the Freehand set by [Streamline](https://streamlinehq.com), licensed under [Creative Commons: By Attribution 4.0](https://creativecommons.org/licenses/by/4.0/)
- The coins and coffee are from [Doodle Icons](https://khushmeen.com/icons.html) by Khushmeen Sidhu, under [CC0](https://creativecommons.org/publicdomain/zero/1.0/), with their lines thinned

The app lists all of this under Settings > Credits.

## Licence

The code is [MIT](LICENSE). The music in `src/music`, the doodles in `src/components/Sketches.tsx` and the fonts keep their own licences, above.
