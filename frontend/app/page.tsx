"use client";

import Link from "next/link";
import { useCallback } from "react";
import { getDashboard } from "@/lib/api/races";
import { useAsync } from "@/lib/hooks/useAsync";
import { useSettings } from "@/components/SettingsProvider";
import { AsyncBoundary } from "@/components/AsyncBoundary";
import {
  Button,
  EmptyState,
  Panel,
  SectionHeading,
  SkeletonRows,
  StatCard,
} from "@/components/ui/primitives";
import type { DashboardSummary } from "@/lib/api/types";
import { TeamName } from "@/components/ui/TeamName";

export default function DashboardPage() {
  const { season } = useSettings();
  const load = useCallback(() => getDashboard(season), [season]);
  const state = useAsync<DashboardSummary>(load, [season]);

  return (
    <div className="flex flex-col gap-5">
      <Hero />
      <AsyncBoundary state={state} loading={<DashboardSkeleton />}>
        {(data) => <DashboardContent data={data} />}
      </AsyncBoundary>
    </div>
  );
}

function Hero() {
  return (
    <section className="gm-rail animate-fade rounded-2xl bg-rail p-[clamp(26px,4vw,48px)]">
      <div className="max-w-[840px]">
        <div className="mb-3 text-sm font-medium text-rail-ink">
          Live data, on demand
        </div>
        <h1 className="m-0 mb-5 gm-title text-[clamp(36px,4.6vw,60px)] text-white">
          Ask questions.
          <br />
          Explore the data.
          <br />
          <span className="text-rail-dim">Understand the race.</span>
        </h1>
        <p className="m-0 mb-[30px] max-w-[520px] text-base leading-[1.55] text-white text-pretty">
          Just ask your question in plain English. The analyst finds the right
          session and fetches its timing data for you.
        </p>
        <div className="flex flex-wrap gap-2.5">
          <Link href="/chat">
            <Button>Ask the Analyst</Button>
          </Link>
          <Link href="/races">
            <Button variant="ghost" className="!border-rail-dim !text-white hover:!bg-rail-hover">
              Browse Races
            </Button>
          </Link>
        </div>
      </div>
    </section>
  );
}

function DashboardContent({ data }: { data: DashboardSummary }) {
  const stats = [
    {
      label: "Rounds ingested",
      value: String(data.rounds_ingested),
      sub: `of ${data.rounds_on_calendar} on the calendar`,
    },
    {
      label: "Laps stored",
      value: data.laps_stored.toLocaleString(),
      sub: "timing rows available offline",
    },
    {
      label: "Avg cold fetch",
      // Nothing fetched yet: show the usual range rather than a blank.
      value:
        data.average_cold_fetch_seconds === null
          ? "30 - 120 s"
          : `${Math.round(data.average_cold_fetch_seconds)}s`,
      sub:
        data.average_cold_fetch_seconds === null
          ? "typical session pull from the timing API"
          : "session pull from the timing API",
    },
    {
      label: "Reports written",
      value: String(data.reports_written),
      sub: "stored permanently once generated",
    },
  ];

  return (
    <>
      <div className="my-4 grid grid-cols-2 gap-x-6 gap-y-7 min-[720px]:grid-cols-4">
        {stats.map((s) => (
          <StatCard key={s.label} {...s} />
        ))}
      </div>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(300px,100%),1fr))] gap-5">
        <Panel className="p-[22px]">
          <SectionHeading right={data.latest_race?.event_name}>
            Latest Podium
          </SectionHeading>
          {data.latest_podium.length === 0 ? (
            <EmptyState
              title="No results yet"
              body="Nothing has been ingested for this season. Ask the analyst about a race and the timing data will be fetched on the spot."
              action={
                <Link href="/chat">
                  <Button variant="quiet">Ask the analyst</Button>
                </Link>
              }
            />
          ) : (
            <div className="flex flex-col">
              {data.latest_podium.slice(0, 3).map((row) => (
                <div
                  key={row.position}
                  className="flex animate-rise items-center gap-3.5 border-t border-line py-3.5 first:border-t-0"
                >
                  <div className="w-[26px] font-display text-3xl font-extrabold text-ink">
                    {row.position}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-display text-xl font-semibold">
                      {row.driver_name}
                    </div>
                    <TeamName name={row.constructor_name} className="text-sm text-ink-faint" />
                  </div>
                  <div className="font-mono text-sm text-ink-muted">
                    {row.gap_to_leader ?? "-"}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Panel>

        <Panel className="flex flex-col p-[22px]">
          <SectionHeading>Latest Report</SectionHeading>
          {data.latest_report === null ? (
            <EmptyState
              title="No report yet"
              body="Reports are written automatically once a race concludes, and on request for historic races."
              action={
                <Link href="/races">
                  <Button variant="quiet">Pick a race</Button>
                </Link>
              }
            />
          ) : (
            <>
              <div className="mb-3 font-display text-2xl font-semibold leading-[1.1]">
                {data.latest_report.event_name}
              </div>
              <p className="m-0 mb-[18px] text-sm leading-[1.6] text-ink-muted text-pretty">
                {data.latest_report.sections[0]?.body ?? ""}
              </p>
              <div className="mt-auto">
                <Link href={`/reports/${data.latest_report.id}`}>
                  <Button variant="quiet" className="gm-case">READ REPORT</Button>
                </Link>
              </div>
            </>
          )}
        </Panel>
      </div>
    </>
  );
}

function DashboardSkeleton() {
  return (
    <>
      <div className="my-4 grid grid-cols-2 gap-x-6 gap-y-7 min-[720px]:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i}>
            <SkeletonRows count={2} />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(300px,100%),1fr))] gap-5">
        <Panel className="p-[22px]">
          <SkeletonRows count={4} />
        </Panel>
        <Panel className="p-[22px]">
          <SkeletonRows count={4} />
        </Panel>
      </div>
    </>
  );
}
