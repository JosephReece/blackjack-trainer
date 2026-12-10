"use client";

import { ReactNode } from "react";
import { CutWord } from "./paper";
import { BackButton, Panel } from "./StatsView";

const SONGS = [
  { title: "Lobby Time", where: "on the main menu", url: "https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1600054" },
  { title: "Cool Vibes", where: "during a game", url: "https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100863" },
];

/** Opens in the browser; on desktop, Tauri's opener plugin sees to that. */
function Out({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="underline decoration-dashed underline-offset-4 hover:decoration-solid">
      {children}
    </a>
  );
}

export function CreditsView({ onBack }: { onBack: () => void }) {
  return (
    <div className="relative mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6">
      <div className="@container space-y-4">
        <div className="mb-6">
          <BackButton onClick={onBack}>Back</BackButton>
          <h2><CutWord text="Credits" className="text-6xl font-black leading-none" /></h2>
        </div>
        {/* The licence asks for the titles, the composer, both links and a word on what was changed. */}
        <Panel title="Music">
          <p>
            Both songs are by Kevin MacLeod, who shares his music at <Out href="https://incompetech.com">incompetech.com</Out>. Thank you, Kevin.
          </p>
          <ul className="my-4 space-y-2">
            {SONGS.map((x) => (
              <li key={x.title} className="flex flex-wrap items-baseline gap-x-3">
                <span className="font-cut text-2xl leading-tight"><Out href={x.url}>{x.title}</Out></span>
                <span className="font-pencil text-xl leading-none">{x.where}</span>
              </li>
            ))}
          </ul>
          <p className="text-sm text-ink/75">
            Used under <Out href="https://creativecommons.org/licenses/by/4.0/">Creative Commons Attribution 4.0</Out>. The songs have been trimmed, matched in volume and compressed for this app.
          </p>
        </Panel>
        <Panel title="Fonts">
          <p>
            <Out href="https://fontsource.org/fonts/londrina-solid">Londrina Solid</Out> by Marcelo Magalhães for the headings, <Out href="https://fontsource.org/fonts/gaegu">Gaegu</Out> by
            JIKJI SOFT for the handwriting and <Out href="https://fontsource.org/fonts/besley">Besley</Out> by Owen Earl for everything else.
          </p>
          <p className="mt-3 text-sm text-ink/75">All three are free to use under the SIL Open Font License.</p>
        </Panel>
        {/* The card, shark and cat need a credit, Streamline's link and a word on what was changed; the rest is thanks. */}
        <Panel title="Doodles">
          <p>
            The playing card, shark fin and lucky cat are from the Freehand set by <Out href="https://streamlinehq.com">Streamline</Out>. The coins and coffee are
            from <Out href="https://khushmeen.com/icons.html">Doodle Icons</Out> by Khushmeen Sidhu.
          </p>
          <p className="mt-3 text-sm text-ink/75">
            Streamline’s are used under <Out href="https://creativecommons.org/licenses/by/4.0/">Creative Commons Attribution 4.0</Out> and Khushmeen’s are in the public domain (
            <Out href="https://creativecommons.org/publicdomain/zero/1.0/">CC0</Out>). All five have been recoloured to match the pencil, and the coins and coffee have thinner lines.
          </p>
        </Panel>
        <Panel title="The app">
          <p>
            Made by Joe Reece with <Out href="https://tauri.app">Tauri</Out>, <Out href="https://nextjs.org">Next.js</Out>, <Out href="https://react.dev">React</Out>,{" "}
            <Out href="https://tailwindcss.com">Tailwind CSS</Out>, <Out href="https://gsap.com">GSAP</Out> and <Out href="https://lucide.dev">Lucide</Out> icons.
          </p>
          <p className="mt-3">
            The code is <Out href="https://github.com/JosephReece/blackjack-trainer">on GitHub</Out> and free to use under the MIT licence. The music, doodles and fonts keep their own licences.
          </p>
        </Panel>
      </div>
    </div>
  );
}
