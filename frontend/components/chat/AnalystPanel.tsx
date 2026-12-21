"use client";

import { useEffect, useRef } from "react";
import { MAX_QUESTION_LENGTH } from "@/lib/hooks/useUrlParam";
import { ChatMessageView } from "@/components/chat/ChatMessage";
import { useAnalyst } from "@/components/chat/AnalystProvider";
import { Button, ErrorState, SkeletonRows } from "@/components/ui/primitives";

const SUGGESTIONS = [
  "Who gained the most positions at Monza?",
  "Which drivers used a one-stop strategy at Spa?",
  "Compare Norris and Leclerc's race pace.",
  "Who has the most points this season?",
];

export function Suggestions() {
  const { ask } = useAnalyst();
  return (
    <div className="flex flex-col gap-2">
      {SUGGESTIONS.map((s) => (
        <button
          key={s}
          type="button"
          onClick={() => void ask(s)}
          className="rounded-[10px] border border-line-strong bg-surface-inset px-4 py-3 text-left text-sm text-ink-muted transition-colors hover:border-link hover:text-ink"
        >
          {s}
        </button>
      ))}
    </div>
  );
}

/** The messages, the reply on its way, and what went wrong if anything did. */
export function Conversation() {
  const { messages, pending, jobId, inBackground, showJob, error, retry } = useAnalyst();
  return (
    <div className="flex flex-col gap-6">
      {messages.map((m) => (
        <ChatMessageView key={m.id} message={m} />
      ))}
      {pending && !jobId ? (
        <div>
          <div className="gm-label mb-2">Race analyst</div>
          <SkeletonRows count={2} />
        </div>
      ) : null}
      {inBackground ? (
        <p className="m-0 text-sm text-ink-muted">
          Still fetching the timing data. The answer will appear here.{" "}
          <button type="button" onClick={showJob} className="font-semibold text-link underline-offset-2 hover:underline">
            Show progress
          </button>
        </p>
      ) : null}
      {error ? <ErrorState title={error.title} body={error.body} onRetry={retry} /> : null}
    </div>
  );
}

export function AskForm() {
  const { input, setInput, inputRef, ask, pending } = useAnalyst();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void ask(input);
      }}
      className="flex gap-2"
    >
      <label htmlFor="chat-input" className="sr-only">
        Ask about a Formula 1 race
      </label>
      <input
        ref={inputRef}
        id="chat-input"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        maxLength={MAX_QUESTION_LENGTH}
        placeholder="Ask anything about F1..."
        disabled={pending}
        autoComplete="off"
        className="min-h-[46px] min-w-0 flex-1 rounded-[10px] border border-ink-trace bg-surface-base px-3.5 text-base text-ink placeholder:text-ink-ghost disabled:opacity-50"
      />
      <Button type="submit" className="gm-case !px-5 !py-0" disabled={pending || !input.trim()}>
        SEND
      </Button>
    </form>
  );
}

export function ClearButton() {
  const { messages, error, pending, jobId, clear } = useAnalyst();
  if (messages.length === 0 && !error) return null;
  return (
    <button
      type="button"
      onClick={clear}
      disabled={pending || jobId !== null}
      className="shrink-0 py-1 text-sm font-semibold text-link underline-offset-2 hover:underline disabled:opacity-40"
    >
      New chat
    </button>
  );
}

/** The analyst beside the page, on screens wide enough for both. */
export function AnalystDock() {
  const { messages, error } = useAnalyst();
  const logRef = useRef<HTMLDivElement>(null);
  const count = messages.length;

  // Show the newest question at the top, so its answer reads from the start.
  useEffect(() => {
    const log = logRef.current;
    const question = [...(log?.querySelectorAll<HTMLElement>("[data-role=user]") ?? [])].at(-1);
    if (log && question) log.scrollTop = question.offsetTop - log.offsetTop - 8;
  }, [count]);

  return (
    <>
      <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-5">
        <div>
          <h2 className="m-0 font-display text-xl font-bold tracking-[-0.02em]">Race analyst</h2>
          <p className="m-0 mt-0.5 text-sm text-ink-dim">Every number comes from stored timing data.</p>
        </div>
        <ClearButton />
      </div>
      <div
        ref={logRef}
        role="region"
        aria-label="Conversation"
        tabIndex={0}
        data-lenis-prevent
        className="gm-scroll-box min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5 pt-1"
      >
        {count === 0 && !error ? <Suggestions /> : <Conversation />}
      </div>
      <div className="px-4 pb-4 pt-3">
        <AskForm />
        <p className="m-0 mt-2.5 text-xs text-ink-ghost">
          The first question about a session takes 30 to 120s while its data is fetched.
        </p>
      </div>
    </>
  );
}
