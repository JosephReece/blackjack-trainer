"use client";

import type { ReactNode } from "react";
import { ANY_SPLITS, type RuleFields } from "@/lib/settings";
import { Segmented, Stepper, Toggle } from "./controls";

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h4 className="border-b-2 border-ink/50 pb-1 font-cut text-lg leading-tight">{title}</h4>
      <div className="divide-y divide-dashed divide-ink/25">{children}</div>
    </section>
  );
}

/** Every rule takes up the same height, whatever its control. */
function Rule({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-3 py-1">
      <div>
        <div className="whitespace-nowrap text-sm">{label}</div>
        {hint && <div className="text-xs leading-tight text-ink/70">{hint}</div>}
      </div>
      <div className="ml-auto max-w-full">{children}</div>
    </div>
  );
}

/** Every house rule, for Settings and for the charts. Two columns where there's room. */
export function RuleRows({ r, onChange }: { r: RuleFields; onChange: (patch: Partial<RuleFields>) => void }) {
  return (
    <div className="grid items-start gap-x-10 gap-y-5 @2xl:grid-cols-2">
      <Group title="Table">
        <Rule label="Decks">
          <Segmented value={r.decks} onChange={(v) => onChange({ decks: v })} options={[1, 2, 4, 6, 8].map((n) => ({ value: n, label: String(n) }))} />
        </Rule>
        <Rule label="Penetration">
          <Stepper value={r.penetration} min={0.5} max={0.9} step={0.05} onChange={(v) => onChange({ penetration: v })} format={(v) => `${Math.round(v * 100)}%`} />
        </Rule>
        <Rule label="Blackjack pays">
          <Segmented
            value={r.bjPays}
            onChange={(v) => onChange({ bjPays: v })}
            options={[
              { value: "3:2", label: "3:2" },
              { value: "6:5", label: "6:5" },
            ]}
          />
        </Rule>
        <Rule label="Dealer soft 17">
          <Segmented
            value={r.h17 ? "h" : "s"}
            onChange={(v) => onChange({ h17: v === "h" })}
            options={[
              { value: "s", label: "Stands" },
              { value: "h", label: "Hits" },
            ]}
          />
        </Rule>
        <Rule label="Hole card">
          <Segmented
            value={!r.enhc ? "peek" : r.obo ? "obo" : "all"}
            onChange={(v) => onChange({ enhc: v !== "peek", obo: v === "obo" })}
            options={[
              { value: "peek", label: "Peek", title: "The dealer checks for blackjack before you act" },
              { value: "all", label: "No peek", title: "No hole card: a dealer blackjack takes doubles and splits too" },
              { value: "obo", label: "No peek, OBO", title: "No hole card, but a dealer blackjack takes only the original bet" },
            ]}
          />
        </Rule>
        <Rule label="Late surrender">
          <Toggle value={r.surrender} onChange={(v) => onChange({ surrender: v })} />
        </Rule>
      </Group>
      <div className="space-y-5">
        <Group title="Doubling">
          <Rule label="Double on">
            <Segmented
              value={r.doubleOn}
              onChange={(v) => onChange({ doubleOn: v })}
              options={[
                { value: "any", label: "Any two" },
                { value: "9-11", label: "9–11" },
                { value: "10-11", label: "10–11" },
              ]}
            />
          </Rule>
          <Rule label="Double after split">
            <Toggle value={r.das} onChange={(v) => onChange({ das: v })} />
          </Rule>
        </Group>
        <Group title="Splitting">
          <Rule label="Most hands">
            <Segmented value={r.splitHands} onChange={(v) => onChange({ splitHands: v })} options={[2, 3, 4, ANY_SPLITS].map((n) => ({ value: n, label: n === ANY_SPLITS ? "Any" : String(n) }))} />
          </Rule>
          <Rule label="Resplit aces" hint={r.splitHands > 2 ? undefined : "Needs more than 2 hands"}>
            <Toggle value={r.resplitAces} onChange={(v) => onChange({ resplitAces: v })} disabled={r.splitHands <= 2} />
          </Rule>
          <Rule label="Hit split aces" hint="And double them if you can double after a split. Otherwise one card each">
            <Toggle value={r.hitSplitAces} onChange={(v) => onChange({ hitSplitAces: v })} />
          </Rule>
        </Group>
      </div>
    </div>
  );
}
