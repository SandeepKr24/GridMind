"use client";

import Link from "next/link";
import { useCallback } from "react";
import { useParams } from "next/navigation";
import { getReport } from "@/lib/api/reports";
import { useAsync } from "@/lib/hooks/useAsync";
import { AsyncBoundary } from "@/components/AsyncBoundary";
import { AskLink } from "@/components/chat/AnalystProvider";
import {
  Button,
  EmptyState,
  Panel,
  SkeletonRows,
} from "@/components/ui/primitives";
import { formatTimestamp } from "@/lib/format";
import type { Report } from "@/lib/api/types";

export default function ReportPage() {
  const params = useParams<{ id: string }>();
  const reportId = params.id;

  const load = useCallback(() => getReport(reportId), [reportId]);
  const state = useAsync<Report>(load, [reportId]);

  return (
    <AsyncBoundary state={state} loading={<SkeletonRows count={8} />}>
      {(report) => (
        <article className="mx-auto flex max-w-[860px] animate-fade flex-col gap-6">
          <header className="border-b border-line pb-6">
            <div className="gm-case gm-label">
              {report.report_type.toUpperCase().replace(/_/g, " ")}
            </div>
            <h1 className="m-0 mt-3 gm-title text-[clamp(32px,5vw,56px)]">
              {report.event_name}
            </h1>
            <div className="mt-3 flex flex-wrap gap-4 text-sm text-ink-ghost">
              <span>{report.season} season</span>
              <span>
                {report.trigger === "automatic" ? "Auto-generated" : "On request"}
              </span>
              <span>{report.model}</span>
              <span>{formatTimestamp(report.generated_at)}</span>
            </div>
          </header>

          {report.sections.length === 0 ? (
            <EmptyState
              title="Empty report"
              body="This report was stored without any sections. That is a backend problem rather than a display one."
            />
          ) : (
            <div className="flex flex-col gap-8">
              {report.sections.map((section) => (
                <section key={section.heading}>
                  <h2 className="gm-case gm-heading m-0 mb-2 text-2xl">{section.heading}</h2>
                  <p className="m-0 whitespace-pre-line text-lg leading-[1.75] text-ink-muted text-pretty">
                    {section.body}
                  </p>
                </section>
              ))}
            </div>
          )}

          <Panel className="mt-2 flex flex-wrap items-center justify-between gap-4 p-5">
            <div className="text-sm text-ink-dim">
              Every number in this report came from stored timing data.
            </div>
            <div className="flex flex-wrap gap-2.5">
              <Link href={`/races/${report.race_id}`}>
                <Button variant="quiet" className="gm-case">RACE DATA</Button>
              </Link>
              <AskLink
                question={`Who gained the most positions at the ${report.season} ${report.event_name}?`}
              >
                <Button variant="quiet" className="gm-case">ASK ABOUT THIS RACE</Button>
              </AskLink>
            </div>
          </Panel>
        </article>
      )}
    </AsyncBoundary>
  );
}
