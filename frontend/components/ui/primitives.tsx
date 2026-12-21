import type { ButtonHTMLAttributes, ReactNode } from "react";
import type { IngestionState } from "@/lib/api/types";

export function Panel({
  children,
  className = "",
  as: Tag = "div",
  id,
}: {
  children: ReactNode;
  className?: string;
  as?: "div" | "section" | "article";
  /** Makes the panel a jump target for in-page links such as `#classification`. */
  id?: string;
}) {
  return (
    <Tag id={id} className={`min-w-0 rounded-xl bg-surface-raised ${className}`}>
      {children}
    </Tag>
  );
}

export function SectionHeading({
  children,
  right,
}: {
  children: ReactNode;
  right?: ReactNode;
}) {
  return (
    <div className="mb-[18px] flex items-baseline justify-between gap-3">
      <h2 className="gm-heading m-0 text-xl">{children}</h2>
      {right ? <div className="text-sm text-ink-dim">{right}</div> : null}
    </div>
  );
}

/**
 * Ingestion-state badge. Always renders a text label alongside the colour dot —
 * no information is conveyed by colour alone.
 */
export function IngestionBadge({ state }: { state: IngestionState }) {
  const config: Record<
    IngestionState,
    { label: string; dot: string; text: string; ring: string }
  > = {
    ingested: {
      label: "INGESTED",
      dot: "bg-status-ready",
      text: "text-status-ready",
      ring: "border-status-ready/30 bg-status-ready/10",
    },
    available: {
      label: "AVAILABLE",
      dot: "bg-status-pending",
      text: "text-status-pending",
      ring: "border-status-pending/30 bg-status-pending/10",
    },
    upcoming: {
      label: "UPCOMING",
      dot: "bg-status-idle",
      text: "text-ink-ghost",
      ring: "border-line-strong bg-surface-hover",
    },
  };

  const c = config[state];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-[7px] py-[3px] text-xs font-semibold ${c.ring} ${c.text}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${c.dot}`} aria-hidden="true" />
      <span className="gm-case">{c.label}</span>
    </span>
  );
}

export function StatCard({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub: string;
}) {
  return (
    <div>
      <div className="gm-label mb-1">{label}</div>
      <div className="gm-title font-mono text-4xl">{value}</div>
      <div className="mt-1.5 text-sm text-ink-dim">{sub}</div>
    </div>
  );
}

export function Button({
  variant = "primary",
  type = "button",
  className = "",
  ...rest
}: { variant?: "primary" | "ghost" | "quiet" } & ButtonHTMLAttributes<HTMLButtonElement>) {
  const base =
    "rounded-[10px] font-display font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-40";
  const styles = {
    primary: "bg-accent text-accent-ink hover:bg-accent-bright px-6 py-3 text-base",
    ghost:
      "border border-line-strong bg-transparent text-ink hover:border-ink hover:bg-surface-hover px-6 py-3 text-base",
    quiet:
      "border border-line-strong bg-transparent text-ink-muted hover:border-ink-dim hover:text-ink px-5 py-2.5 font-body text-sm font-semibold",
  }[variant];

  return <button type={type} className={`${base} ${styles} ${className}`} {...rest} />;
}

/** Circular-arrow "reload" glyph. Sized by font size; decorative only. */
export function ReloadIcon({ spinning = false }: { spinning?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={`h-[1em] w-[1em] shrink-0 ${spinning ? "motion-safe:animate-spin" : ""}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.25"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M20 12a8 8 0 1 1-2.34-5.66" />
      <path d="M20 4v5h-5" />
    </svg>
  );
}

/** Loading placeholder. Used while a real request is genuinely in flight. */
export function SkeletonRows({ count = 6 }: { count?: number }) {
  return (
    <div className="flex flex-col gap-2.5" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <div
          key={i}
          className="h-3 animate-pulse-slow rounded bg-surface-hover"
          style={{ width: `${92 - i * 7}%`, animationDelay: `${i * 120}ms` }}
        />
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-dashed border-line-strong px-6 py-10 text-center">
      <div className="font-display text-xl font-bold text-ink">
        {title}
      </div>
      <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-ink-dim text-pretty">
        {body}
      </p>
      {action ? <div className="mt-6 flex justify-center">{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  title,
  body,
  onRetry,
}: {
  title: string;
  body: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="rounded-xl border border-accent/40 bg-accent/[0.06] px-6 py-8 text-center"
    >
      <div className="gm-case font-display text-xl font-bold text-ink">
        {title}
      </div>
      <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-ink-muted text-pretty">
        {body}
      </p>
      {onRetry ? (
        <div className="mt-6 flex justify-center">
          <Button variant="quiet" className="gm-case" onClick={onRetry}>
            TRY AGAIN
          </Button>
        </div>
      ) : null}
    </div>
  );
}
