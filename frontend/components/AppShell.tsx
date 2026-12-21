"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useSettings } from "@/components/SettingsProvider";
import { SiteFooter } from "@/components/SiteFooter";
import { FORZA_HELPER_URL, QuickIsland } from "@/components/QuickIsland";
import { PanelToggle } from "@/components/PanelToggle";
import { ThemeToggle } from "@/components/ThemeToggle";
import { BackendWakeNotice } from "@/components/BackendWakeNotice";
import { RoundList } from "@/components/RoundList";
import { AnalystProvider } from "@/components/chat/AnalystProvider";
import { AnalystDock } from "@/components/chat/AnalystPanel";
import { DOCK_QUERY, RAIL_QUERY, useMediaQuery } from "@/lib/hooks/useMediaQuery";
import { usePublishedHeight } from "@/lib/hooks/usePublishedHeight";
import { startSmoothScroll } from "@/lib/smoothScroll";
import { availableSeasons } from "@/lib/hooks/useSeason";

/** `railOnly` links have no room in the phone tab bar; there the quick-links island has them. */
const NAV = [
  { href: "/", label: "Dashboard", railOnly: false },
  { href: "/races", label: "Races", railOnly: false },
  { href: "/chat", label: "Analyst", railOnly: false },
  { href: "/drivers", label: "Drivers", railOnly: true },
  { href: "/teams", label: "Teams", railOnly: true },
] as const;

/**
 * The workspace: rounds on the left, the page in the middle, the analyst on the
 * right. The page is what scrolls; the two sides stay put, and either can be
 * folded away.
 *
 * Below `lg` the rail becomes a top bar plus a tab bar at the bottom. It is one
 * header in the markup either way, so each control exists once. Below `dock`
 * the analyst is only the /chat page.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const { soundEnabled, toggleSound, reducedMotion, season, setSeason } = useSettings();
  const pathname = usePathname();
  const headerRef = useRef<HTMLElement>(null);
  const hasRail = useMediaQuery(RAIL_QUERY);
  const hasDockRoom = useMediaQuery(DOCK_QUERY);
  const onChatPage = pathname.startsWith("/chat");

  usePublishedHeight(headerRef, "--header-height");

  // Bumped when the backend wakes from sleep: remounting the page re-runs the
  // requests that timed out while it was starting.
  const [wakeKey, setWakeKey] = useState(0);
  const handleWake = useCallback(() => setWakeKey((k) => k + 1), []);

  // Eased wheel scrolling, off under reduced motion.
  useEffect(() => (reducedMotion ? undefined : startSmoothScroll()), [reducedMotion]);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  return (
    <AnalystProvider>
      <div
        className={`gm-workspace relative min-h-screen bg-surface-base pb-[calc(56px+env(safe-area-inset-bottom,0px))] lg:pb-0 ${
          onChatPage ? "" : "gm-workspace-dock"
        }`}
      >
        {/* No filter or transform here: the tab bar inside is fixed to the screen. */}
        <header
          ref={headerRef}
          id="side-rail"
          className="gm-rail gm-rail-panel sticky top-0 z-40 flex flex-wrap items-center gap-x-3 gap-y-1 bg-rail px-4 py-2.5 text-white lg:fixed lg:inset-y-0 lg:w-[256px] lg:flex-col lg:flex-nowrap lg:items-stretch lg:gap-0 lg:p-0"
        >
          <div className="mr-auto flex items-center gap-2.5 lg:mr-0 lg:gap-4 lg:px-5 lg:pb-3 lg:pt-5">
            <Link href="/" className="flex items-center gap-2.5 text-white no-underline">
              {/* The start-lights icon, served from app/icon.svg. Decorative: the wordmark names the link. */}
              <Image src="/icon.svg" alt="" width={32} height={32} unoptimized priority />
              <span className="max-[374px]:sr-only">
                <span className="block font-display text-xl font-extrabold leading-tight tracking-[-0.03em]">GridMind</span>
                <span className="hidden text-xs text-rail-ink lg:block">AI race analyst</span>
              </span>
            </Link>
            <ThemeToggle />
          </div>

          <nav
            aria-label="Main"
            className="fixed inset-x-0 bottom-0 grid grid-cols-3 bg-rail pb-[env(safe-area-inset-bottom,0px)] lg:static lg:flex lg:flex-col lg:gap-0.5 lg:px-2.5 lg:pb-3"
          >
            {NAV.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`min-h-[56px] items-center justify-center font-semibold no-underline transition-colors lg:min-h-[36px] lg:justify-start lg:rounded-lg lg:px-3 ${
                    item.railOnly ? "hidden lg:flex" : "flex"
                  } ${
                    active
                      ? "bg-white text-[#11143A] lg:bg-rail-deep lg:text-white"
                      : "text-white hover:bg-rail-hover"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 lg:justify-between lg:border-t lg:border-rail-hover lg:px-5 lg:py-3">
            <label className="flex items-center gap-2 text-sm text-rail-ink">
              <span className="max-lg:sr-only">Season</span>
              <select
                value={season}
                onChange={(e) => setSeason(Number(e.target.value))}
                className="min-h-[36px] rounded-md bg-rail-deep px-2 font-mono text-sm font-semibold text-white"
              >
                {availableSeasons().map((year) => (
                  <option key={year} value={year}>
                    {year}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={toggleSound}
              aria-pressed={soundEnabled}
              className="gm-case min-h-[36px] rounded-md bg-rail-deep px-2.5 text-sm font-semibold text-white hover:bg-rail-hover"
            >
              SOUND {soundEnabled ? "ON" : "OFF"}
            </button>
          </div>

          {hasRail ? (
            <>
              <RoundList key={wakeKey} season={season} />
              <a
                href={FORZA_HELPER_URL}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Forza Helper (opens in a new tab)"
                className="flex items-center gap-2.5 border-t border-rail-hover px-5 py-3 text-sm font-semibold text-white no-underline hover:bg-rail-hover"
              >
                <Image src="/forzahelper.png" alt="" width={20} height={20} unoptimized className="h-5 w-5 rounded" />
                Forza Helper
              </a>
            </>
          ) : null}
        </header>
        <PanelToggle panel="rail" name="menu" controls="side-rail" />

        {/* md:max-lg:pr-[76px] keeps text clear of the quick-links island (48px, 12px from the edge). */}
        <main className="mx-auto max-w-[1160px] px-5 pb-20 pt-7 md:max-lg:pr-[76px] lg:px-9 lg:pt-9" key={wakeKey}>
          {children}
        </main>

        <SiteFooter />

        {onChatPage ? null : (
          <>
            <PanelToggle panel="dock" name="race analyst" controls="analyst-dock" />
            <aside
              id="analyst-dock"
              aria-label="Race analyst"
              className="gm-dock-panel fixed inset-y-0 z-30 hidden w-[372px] flex-col border-l border-line bg-surface-raised dock:flex"
            >
              {hasDockRoom ? <AnalystDock /> : null}
            </aside>
          </>
        )}
      </div>

      <QuickIsland />
      <BackendWakeNotice onWake={handleWake} />
    </AnalystProvider>
  );
}
