"use client";

import { useEffect, useRef, useState } from "react";
import { apiBaseUrl } from "@/lib/api/client";
import { useSettings } from "@/components/SettingsProvider";

/**
 * Cold-start notice.
 *
 * The backend sleeps after a stretch without traffic and takes up to a minute
 * to wake. On first load we ping `/health` (no database work, so it is cheap).
 * A fast answer means the backend was awake and nothing is shown. A slow or
 * failed answer brings up a centered notice that stays until `/health` answers,
 * then disappears on its own.
 */

/** How long a healthy, awake backend may take before we call it asleep. */
const SHOW_AFTER_MS = 1500;
/** One ping may hang while the host spins the service up, so allow a long wait. */
const PING_TIMEOUT_MS = 60_000;
/** Pause between pings when the host answers with an error during start-up. */
const RETRY_DELAY_MS = 3000;

async function pingHealth(base: string, signal: AbortSignal): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PING_TIMEOUT_MS);
  const onAbort = () => controller.abort();
  signal.addEventListener("abort", onAbort);
  try {
    const res = await fetch(`${base}/health`, {
      cache: "no-store",
      signal: controller.signal,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", onAbort);
  }
}

export function BackendWakeNotice({ onWake }: { onWake?: () => void }) {
  const { reducedMotion } = useSettings();
  const [visible, setVisible] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const onWakeRef = useRef(onWake);
  useEffect(() => {
    onWakeRef.current = onWake;
  }, [onWake]);

  useEffect(() => {
    const base = apiBaseUrl();
    if (!base) return;

    const controller = new AbortController();
    let shown = false;
    const showTimer = setTimeout(() => {
      shown = true;
      setVisible(true);
    }, SHOW_AFTER_MS);

    (async () => {
      while (!controller.signal.aborted) {
        if (await pingHealth(base, controller.signal)) break;
        if (controller.signal.aborted) return;
        await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
      }
      if (controller.signal.aborted) return;
      clearTimeout(showTimer);
      setVisible(false);
      // Requests the page made while the backend slept have likely timed out,
      // so let the shell re-run them now that it is up.
      if (shown) onWakeRef.current?.();
    })();

    return () => {
      controller.abort();
      clearTimeout(showTimer);
    };
  }, []);

  // Elapsed counter, so a long wait still looks alive.
  useEffect(() => {
    if (!visible) return;
    const started = Date.now();
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(id);
  }, [visible]);

  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-[95] flex animate-fade items-center justify-center bg-surface-base/70 p-5 backdrop-blur-[2px]">
      <div
        role="status"
        aria-live="polite"
        className="relative w-full max-w-[460px] overflow-hidden border border-line bg-[#0C0E11] px-[clamp(20px,4vw,30px)] py-6 text-center shadow-[0_20px_60px_rgba(0,0,0,.6)]"
      >
        {!reducedMotion ? (
          <div
            aria-hidden="true"
            className="absolute left-0 top-0 h-0.5 w-[30%] animate-sweep-fast bg-gradient-to-r from-transparent via-accent to-transparent"
          />
        ) : null}
        <div className="font-display text-lg font-semibold uppercase tracking-[0.12em] text-ink">
          Warming up the engine
        </div>
        <p className="mt-2.5 text-sm text-ink-muted">
          The backend went to sleep after a period of inactivity and is starting
          back up. This can take up to a minute. Please wait.
        </p>
        <div className="mt-3 font-mono text-xs text-ink-faint">{elapsed}s elapsed</div>
      </div>
    </div>
  );
}
