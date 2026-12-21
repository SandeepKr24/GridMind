"use client";

import { useDisplayPref } from "@/lib/hooks/useDisplayPref";

const ICON = {
  viewBox: "0 0 24 24",
  "aria-hidden": true,
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

/**
 * Shows the theme a press switches to: a sun in the dark, a moon in the light.
 * CSS picks the icon, so it is right before React has loaded.
 */
export function ThemeToggle() {
  const [isLight, toggle] = useDisplayPref("theme");
  const label = `Switch to ${isLight ? "dark" : "light"} mode`;
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-rail-deep text-white hover:bg-rail-hover"
    >
      <svg {...ICON} className="h-[18px] w-[18px] [[data-theme=light]_&]:hidden">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </svg>
      <svg {...ICON} className="hidden h-[18px] w-[18px] [[data-theme=light]_&]:block">
        <path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z" />
      </svg>
    </button>
  );
}
