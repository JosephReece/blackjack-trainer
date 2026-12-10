"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { tossSheet } from "@/lib/motion";
import { RELEASE_PAGE, findUpdate } from "@/lib/update";

/** Long enough for the home page to finish popping up. */
const SETTLE_MS = 2600;

/** Looks for a newer version once, when the desktop app opens, and says so the next time `show` is true. */
export function UpdateNotice({ show, onNever }: { show: boolean; onNever: () => void }) {
  const [version, setVersion] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    const timer = setTimeout(async () => {
      const found = await findUpdate();
      if (live) setVersion(found);
    }, SETTLE_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, []);
  const close = useCallback(
    (never: boolean) => {
      setVersion(null);
      if (never) onNever();
    },
    [onNever],
  );
  return show && version ? <Notice version={version} onClose={close} /> : null;
}

function Notice({ version, onClose }: { version: string; onClose: (never: boolean) => void }) {
  const [never, setNever] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    panel.current?.focus();
    return panel.current ? tossSheet(panel.current) : undefined;
  }, []);
  useEffect(() => {
    // Captured first, so no key reaches the home page: Enter there starts a session.
    const onKey = (e: KeyboardEvent) => {
      e.stopImmediatePropagation();
      if (e.key === "Escape") onClose(never);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose, never]);

  return (
    <div data-dialog className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-[#2b1e0a]/45 p-4" onMouseDown={() => onClose(never)}>
      <div ref={panel} tabIndex={-1} role="dialog" aria-label="Update available" className="paper edge-2 relative flex flex-col items-center gap-4 px-12 py-7 outline-none" onMouseDown={(e) => e.stopPropagation()}>
        <button onClick={() => onClose(never)} aria-label="Close" className="absolute right-1.5 top-1.5 p-2 text-ink/70 hover:text-ink">
          <X size="1rem" />
        </button>
        <h2 className="font-cut text-3xl leading-none">Update available</h2>
        {/* A link, so Tauri's opener plugin sends it to the browser. */}
        <a href={RELEASE_PAGE} target="_blank" rel="noreferrer" onClick={() => onClose(never)} className="paper paper-button construction edge-3 px-5 py-2 font-cut text-xl leading-none [--sheet:var(--color-cut-yellow)]">
          Download {version}
        </a>
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" checked={never} onChange={(e) => setNever(e.target.checked)} className="size-4 accent-ink" />
          Don&apos;t show this again
        </label>
      </div>
    </div>
  );
}
