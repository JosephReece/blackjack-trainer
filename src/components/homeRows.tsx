"use client";

import { ReactNode } from "react";
import { SYSTEMS, SystemId } from "@/lib/counting";
import type { Settings } from "@/lib/settings";
import { Segmented } from "./controls";

type Set = <K extends keyof Settings>(k: K, v: Settings[K]) => void;

/** One label column, stacked on narrow screens. */
export const OptionGrid = ({ children }: { children: ReactNode }) => (
  <div className="grid items-center justify-start justify-items-start gap-x-3 gap-y-1 border-t border-dashed border-ink/40 pt-5 text-sm *:even:mb-2 @md/home:grid-cols-[6rem_auto] @md/home:gap-y-1.5 @md/home:*:even:mb-0">{children}</div>
);

/** `open` is false when the option doesn't apply: it dims rather than disappears, so nothing shifts. */
export function OptionRow({ label, open = true, title, children }: { label: string; open?: boolean; title?: string; children: ReactNode }) {
  return (
    <>
      <span className={`font-semibold transition-opacity ${open ? "" : "opacity-40"}`}>{label}</span>
      <div className={`transition-opacity ${open ? "" : "pointer-events-none opacity-30"}`} aria-disabled={!open} title={title}>
        {children}
      </div>
    </>
  );
}

export function SessionRow({ s, setSettings }: { s: Settings; setSettings: (s: Settings) => void }) {
  return (
    <OptionRow label="Session">
      <Segmented
        value={s.sessionMode === "endless" ? "endless" : s.sessionMode === "timed" ? `t${s.sessionMinutes}` : `q${s.sessionQuestions}`}
        onChange={(v) => {
          if (v === "endless") setSettings({ ...s, sessionMode: "endless" });
          else if (v.startsWith("t")) setSettings({ ...s, sessionMode: "timed", sessionMinutes: Number(v.slice(1)) });
          else setSettings({ ...s, sessionMode: "questions", sessionQuestions: Number(v.slice(1)) });
        }}
        options={[
          { value: "endless", label: "Endless" },
          { value: "t2", label: "2m" },
          { value: "t5", label: "5m" },
          { value: "t10", label: "10m" },
          { value: "q25", label: "25" },
          { value: "q50", label: "50" },
          { value: "q100", label: "100" },
        ]}
      />
    </OptionRow>
  );
}

export const LimitRow = ({ s, set, label }: { s: Settings; set: Set; label: string }) => (
  <OptionRow label={label}>
    <Segmented value={s.decisionLimit} onChange={(v) => set("decisionLimit", v)} options={[0, 2, 3, 5, 10].map((n) => ({ value: n, label: n === 0 ? "Off" : `${n}s` }))} />
  </OptionRow>
);

/** Names short enough to sit in a row. */
const SYSTEM_SHORT: Partial<Record<SystemId, string>> = { hiopt1: "HO I", hiopt2: "HO II", omega2: "Omega", halves: "Halves" };

export const SystemRow = ({ s, set }: { s: Settings; set: Set }) => (
  <Segmented
    value={s.system}
    onChange={(v) => set("system", v)}
    options={(Object.keys(SYSTEMS) as SystemId[]).map((id) => ({
      value: id,
      label: SYSTEM_SHORT[id] ?? SYSTEMS[id].name,
      title: `${SYSTEMS[id].name}${SYSTEMS[id].balanced ? "" : " (unbalanced)"}`,
    }))}
  />
);
