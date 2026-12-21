"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { getCalendar } from "@/lib/api/races";
import { formatDayMonth } from "@/lib/format";
import { onRoundsChanged } from "@/lib/roundsChanged";
import type { CalendarRound } from "@/lib/api/types";

type Loaded = { season: number; rounds: CalendarRound[] | null };

/** "Italian Grand Prix" is just "Italian" in a list where every row is one. */
const shortName = (name: string) => name.replace(/ Grand Prix$/i, "");

/**
 * The season's rounds, one click from any page. Bold rounds marked "Ready" are
 * stored; the others show their date. Rounds not raced yet are not links,
 * the same as on the calendar.
 */
export function RoundList({ season }: { season: number }) {
  const pathname = usePathname();
  const boxRef = useRef<HTMLElement>(null);
  // `rounds: null` means the request failed. The last good list stays on
  // screen during a refresh, so the rail does not flash or lose its scroll.
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [attempt, setAttempt] = useState(0);
  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => onRoundsChanged(reload), [reload]);

  useEffect(() => {
    let cancelled = false;
    getCalendar(season)
      .then((rounds) => {
        if (!cancelled) setLoaded({ season, rounds });
      })
      .catch(() => {
        if (cancelled) return;
        setLoaded((prev) => (prev?.season === season && prev.rounds ? prev : { season, rounds: null }));
      });
    return () => {
      cancelled = true;
    };
  }, [season, attempt]);

  const rounds = loaded?.season === season ? loaded.rounds : undefined;

  // Bring the open race into view inside the list, without moving the page.
  useEffect(() => {
    const box = boxRef.current;
    const current = box?.querySelector<HTMLElement>("[aria-current]");
    if (!box || !current) return;
    const top = current.offsetTop - box.offsetTop;
    if (top < box.scrollTop || top + current.offsetHeight > box.scrollTop + box.clientHeight) {
      box.scrollTop = top - box.clientHeight / 2;
    }
  }, [rounds, pathname]);

  return (
    <nav
      ref={boxRef}
      aria-label={`${season} rounds`}
      data-lenis-prevent
      className="gm-rail-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-2.5 pb-3"
    >
      {rounds === undefined ? (
        <p className="m-0 px-3 py-2 text-sm text-rail-ink">Loading rounds…</p>
      ) : rounds === null ? (
        <div className="px-3 py-2 text-sm text-rail-ink">
          <p className="m-0">The rounds could not be loaded.</p>
          <button type="button" onClick={reload} className="mt-1 py-1 font-semibold text-white underline underline-offset-2">
            Load again
          </button>
        </div>
      ) : rounds.length === 0 ? (
        <p className="m-0 px-3 py-2 text-sm text-rail-ink">No rounds for {season}.</p>
      ) : (
        <ol className="m-0 list-none p-0">
          {rounds.map((round) => (
            <li key={round.round}>
              <RoundRow round={round} pathname={pathname} />
            </li>
          ))}
        </ol>
      )}
    </nav>
  );
}

function RoundRow({ round, pathname }: { round: CalendarRound; pathname: string }) {
  const href = `/races/${round.season}-${round.round}`;
  const row = "grid min-h-[38px] grid-cols-[26px_minmax(0,1fr)_auto] items-center gap-1 rounded-lg px-3 py-1";
  const cells = (
    <>
      <span className="font-mono text-xs opacity-80">{round.round}</span>
      <span className="truncate">{shortName(round.event_name)}</span>
      <span className="text-xs font-medium">{round.state === "ingested" ? "Ready" : formatDayMonth(round.event_date)}</span>
    </>
  );

  if (round.state === "upcoming") {
    return (
      <div title={`${round.event_name}, not yet raced`} className={`${row} text-rail-dim`}>
        {cells}
      </div>
    );
  }

  const current = pathname === href;
  return (
    <Link
      href={href}
      title={round.event_name}
      aria-current={current ? "page" : undefined}
      className={`${row} no-underline transition-colors ${round.state === "ingested" ? "font-bold" : ""} ${
        current ? "bg-white text-[#11143A]" : "text-white hover:bg-rail-hover"
      }`}
    >
      {cells}
    </Link>
  );
}
