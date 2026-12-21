"use client";

import { useDisplayPref } from "@/lib/hooks/useDisplayPref";

/**
 * The tab on a side panel's inner edge that folds the panel away and brings it
 * back. It stays at the edge of the screen while the panel is folded. The
 * folding itself is CSS, in globals.css.
 */
export function PanelToggle({ panel, name, controls }: { panel: "rail" | "dock"; name: string; controls: string }) {
  const [folded, toggle] = useDisplayPref(panel);
  const label = `${folded ? "Show" : "Hide"} ${name}`;
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      aria-expanded={!folded}
      aria-controls={controls}
      className={`fixed top-1/2 z-40 hidden h-14 w-5 -translate-y-1/2 items-center justify-center ${
        panel === "rail"
          ? "gm-rail gm-rail-tab rounded-r-lg bg-rail text-white hover:bg-rail-hover lg:flex"
          : "gm-dock-tab rounded-l-lg border border-r-0 border-line-strong bg-surface-raised text-ink-dim hover:bg-surface-hover hover:text-ink dock:flex"
      }`}
    >
      <svg viewBox="0 0 12 12" aria-hidden="true" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d={panel === "rail" ? "M7.5 2 3.5 6l4 4" : "M4.5 2l4 4-4 4"} />
      </svg>
    </button>
  );
}
