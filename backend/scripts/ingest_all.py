"""Bulk-ingest every past race and qualifying session.

    python -m scripts.ingest_all                       # 2018 to this year
    python -m scripts.ingest_all --from 2023 --to 2024
    python -m scripts.ingest_all --sessions race qualifying sprint

Walks each season's calendar, skips weekends that have not happened yet and
sessions already stored, and ingests the rest one at a time. A failure on one
session is logged and the run moves on, so it can be stopped and re-run at any
point: stored sessions are skipped on the next pass.
"""

from __future__ import annotations

import argparse
import asyncio
import datetime as dt
import logging
import sys

from app.config import Settings
from app.db.database import Database
from app.db.models.enums import SessionType
from app.ingestion.base import ProviderError, SessionNotAvailableError
from app.ingestion.fastf1_provider import FastF1Provider
from app.ingestion.schedule import FIRST_SEASON
from app.runtime import configure_event_loop
from scripts.ingest_session import already_stored, fetch_and_store

logger = logging.getLogger("ingest_all")

DEFAULT_SESSIONS = (SessionType.QUALIFYING, SessionType.RACE)


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    this_year = dt.date.today().year
    parser = argparse.ArgumentParser(description="Ingest every past F1 session.")
    parser.add_argument("--from", type=int, default=FIRST_SEASON, dest="first")
    parser.add_argument("--to", type=int, default=this_year, dest="last")
    parser.add_argument(
        "--sessions",
        nargs="+",
        choices=[s.value for s in SessionType],
        default=[s.value for s in DEFAULT_SESSIONS],
    )
    parser.add_argument("--force", action="store_true", help="re-ingest stored sessions")
    return parser.parse_args(argv)


async def run(args: argparse.Namespace) -> int:
    settings = Settings()  # type: ignore[call-arg]
    wanted = [SessionType(s) for s in args.sessions]
    provider = FastF1Provider(settings.fastf1_cache_dir)
    database = Database(settings)
    today = dt.date.today()
    stored = skipped = unavailable = 0
    failed: list[str] = []

    try:
        for season in range(max(args.first, FIRST_SEASON), args.last + 1):
            try:
                events = await asyncio.to_thread(provider.fetch_schedule, season)
            except ProviderError as error:
                logger.error("%s", error)
                failed.append(f"{season} calendar")
                continue

            for event in events:
                # A weekend whose race is still ahead has no data worth asking for.
                if event.event_date is None or event.event_date >= today:
                    continue
                for session_type in (s for s in event.sessions if s in wanted):
                    label = (
                        f"{season} R{event.round_number} {event.event_name} {session_type.value}"
                    )
                    if not args.force and await already_stored(
                        database, season, event.round_number, session_type
                    ):
                        skipped += 1
                        continue
                    try:
                        logger.info("fetching %s", label)
                        result = await fetch_and_store(
                            provider, database, season, event.round_number, session_type
                        )
                        stored += 1
                        logger.info(
                            "stored %s: %d rows, complete=%s",
                            label,
                            result.rows_written,
                            result.is_complete,
                        )
                    except SessionNotAvailableError as error:
                        unavailable += 1
                        logger.warning("%s not available: %s", label, error)
                    except Exception as error:  # keep going; re-run picks it up
                        failed.append(label)
                        logger.error("%s failed: %s", label, error)
    finally:
        await database.dispose()

    logger.info(
        "done: %d stored, %d already stored, %d not available, %d failed",
        stored,
        skipped,
        unavailable,
        len(failed),
    )
    for label in failed:
        logger.info("  failed: %s", label)
    return 1 if failed else 0


def main(argv: list[str] | None = None) -> int:
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
    configure_event_loop()
    return asyncio.run(run(parse_args(argv)))


if __name__ == "__main__":
    sys.exit(main())
