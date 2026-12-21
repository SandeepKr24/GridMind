"use client";

import { useCallback, useSyncExternalStore } from "react";

/** Where the left rail replaces the phone header. Matches Tailwind's `lg`. */
export const RAIL_QUERY = "(min-width: 1024px)";
/** Where the analyst dock fits beside the page. Matches the `dock` screen in tailwind.config.ts. */
export const DOCK_QUERY = "(min-width: 1360px)";

/**
 * Whether a media query matches. False on the server and on the first client
 * render, so use it to skip work a small screen never shows (a request, a
 * second chat box), and leave plain layout to CSS.
 */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (typeof window.matchMedia !== "function") return () => {};
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    [query]
  );
  const getSnapshot = useCallback(
    () => typeof window.matchMedia === "function" && window.matchMedia(query).matches,
    [query]
  );
  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}
