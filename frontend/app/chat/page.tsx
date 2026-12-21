"use client";

import { AnalystProvider, useAnalyst } from "@/components/chat/AnalystProvider";
import { AskForm, ClearButton, Conversation, Suggestions } from "@/components/chat/AnalystPanel";
import { Panel } from "@/components/ui/primitives";

/** The analyst at full width: the same conversation the dock shows elsewhere. */
export default function ChatPage() {
  return (
    <AnalystProvider>
      <ChatContent />
    </AnalystProvider>
  );
}

function ChatContent() {
  const { messages, history, error, ask } = useAnalyst();
  const isEmpty = messages.length === 0 && !error;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 xl:grid-cols-[minmax(0,1fr)_240px]">
      <div className="flex min-h-[70vh] min-w-0 flex-col gap-5">
        <div className="flex-1">
          {isEmpty ? (
            <EmptyChat />
          ) : (
            <>
              <div className="mb-4 flex justify-end">
                <ClearButton />
              </div>
              <Conversation />
            </>
          )}
        </div>

        {/* Sits above the phone tab bar, and at the bottom edge beside the rail. */}
        <Panel className="sticky bottom-[calc(68px+env(safe-area-inset-bottom,0px))] z-20 p-3 shadow-[0_8px_24px_rgba(0,0,0,.45)] lg:bottom-4">
          <AskForm />
        </Panel>

        <p className="m-0 text-center text-xs text-ink-ghost">
          The first question about a session takes 30 to 120s while the timing data is
          fetched. After that it is instant.
        </p>
      </div>

      <aside className="hidden xl:block">
        <div className="gm-label mb-3">This session</div>
        {history.length === 0 ? (
          <p className="m-0 text-xs leading-relaxed text-ink-ghost">
            Questions you ask appear here. Conversations are not saved. They end
            when you close the tab.
          </p>
        ) : (
          <ol className="m-0 flex list-none flex-col gap-2 p-0">
            {history.map((q, i) => (
              <li key={`${q}-${i}`}>
                <button
                  type="button"
                  onClick={() => void ask(q)}
                  className="w-full text-left text-sm leading-snug text-ink-dim hover:text-ink"
                >
                  {q}
                </button>
              </li>
            ))}
          </ol>
        )}
      </aside>
    </div>
  );
}

function EmptyChat() {
  return (
    <div className="animate-fade">
      <h1 className="gm-title m-0 text-[clamp(32px,4.5vw,50px)]">Ask the Race Analyst</h1>
      <p className="mt-3 max-w-[560px] text-base leading-relaxed text-ink-muted text-pretty">
        I can explore race results, driver performance, strategy, tyres, pit stops
        and season standings. Every number comes from stored timing data. If it is
        not in the database, I will say so rather than guess.
      </p>
      <div className="mt-7 max-w-[640px]">
        <Suggestions />
      </div>
    </div>
  );
}
