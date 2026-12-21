/**
 * Display choices kept as attributes on <html> (`data-theme="light"`), so CSS
 * can act on them before React loads. Each has a default value and one other;
 * no attribute means the default. Also used by the server layout, so no hooks.
 */
export const DISPLAY_PREFS = {
  theme: ["dark", "light"],
  /** The left rail, from `lg` up. */
  rail: ["open", "folded"],
  /** The analyst beside the page, from `dock` up. */
  dock: ["open", "folded"],
} as const;

export type DisplayPref = keyof typeof DISPLAY_PREFS;

export const storageKey = (pref: DisplayPref) => `gm.${pref}`;

/** Runs in <head> before the first paint, so saved choices never flash the default. */
export const DISPLAY_PREFS_SCRIPT = `try{${Object.entries(DISPLAY_PREFS)
  .map(([pref, [, other]]) => `if(localStorage.getItem("gm.${pref}")==="${other}")document.documentElement.dataset.${pref}="${other}";`)
  .join("")}}catch{}`;
