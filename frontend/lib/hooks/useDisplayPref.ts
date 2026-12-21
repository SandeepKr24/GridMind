"use client";

import { useCallback, useSyncExternalStore } from "react";
import { DISPLAY_PREFS, storageKey, type DisplayPref } from "@/lib/displayPrefs";

const listeners = new Set<() => void>();

/** The attribute on <html> is the state, so the head script, CSS and React always agree. */
function isOn(pref: DisplayPref): boolean {
  return document.documentElement.dataset[pref] === DISPLAY_PREFS[pref][1];
}

function apply(pref: DisplayPref, on: boolean) {
  document.documentElement.dataset[pref] = DISPLAY_PREFS[pref][on ? 1 : 0];
  for (const listener of listeners) listener();
}

/** Sets a choice (true is the non-default value) and remembers it. */
export function setDisplayPref(pref: DisplayPref, on: boolean) {
  try {
    window.localStorage.setItem(storageKey(pref), DISPLAY_PREFS[pref][on ? 1 : 0]);
  } catch {
    // Storage blocked: the choice lasts for this visit only.
  }
  apply(pref, on);
}

/** Another tab changed a choice. A null key means storage was cleared. */
function onStorage(event: StorageEvent) {
  for (const pref of Object.keys(DISPLAY_PREFS) as DisplayPref[]) {
    if (event.key === storageKey(pref) || event.key === null) {
      apply(pref, event.newValue === DISPLAY_PREFS[pref][1]);
    }
  }
}

function subscribe(onChange: () => void): () => void {
  if (listeners.size === 0) window.addEventListener("storage", onStorage);
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
    if (listeners.size === 0) window.removeEventListener("storage", onStorage);
  };
}

/** Whether a display choice is off its default ("light", "folded"), and its toggle. */
export function useDisplayPref(pref: DisplayPref): [boolean, () => void] {
  const on = useSyncExternalStore(subscribe, () => isOn(pref), () => false);
  const toggle = useCallback(() => setDisplayPref(pref, !isOn(pref)), [pref]);
  return [on, toggle];
}
