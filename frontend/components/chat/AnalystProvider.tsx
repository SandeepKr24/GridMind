"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Suspense,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { sendChatMessage } from "@/lib/api/chat";
import { ApiError, describeError } from "@/lib/api/client";
import { useIngestionJob } from "@/lib/hooks/useIngestionJob";
import {
  MAX_QUESTION_LENGTH,
  askHref,
  isValidJobId,
  isValidQuestion,
  useUrlParam,
} from "@/lib/hooks/useUrlParam";
import { setDisplayPref } from "@/lib/hooks/useDisplayPref";
import { notifyRoundsChanged } from "@/lib/roundsChanged";
import { JobPit } from "@/components/LoadingPit";
import type { ChatMessage, ChatResponse } from "@/lib/api/types";

/**
 * While an ingestion job runs, the question waiting on it is kept in
 * sessionStorage, keyed by job id. The job id itself lives in the URL. Together
 * they let a refresh mid-ingest reattach to the job and still answer the
 * original question once the data lands.
 */
const PENDING_PREFIX = "gm.chat.pending.";

function savePendingQuestion(jobId: string, question: string) {
  try {
    window.sessionStorage.setItem(PENDING_PREFIX + jobId, question);
  } catch {
    // Storage blocked. A refresh mid-ingest then loses the question — the job
    // still completes and the data is stored, the user just re-asks.
  }
}

function takePendingQuestion(jobId: string): string | null {
  try {
    const value = window.sessionStorage.getItem(PENDING_PREFIX + jobId);
    window.sessionStorage.removeItem(PENDING_PREFIX + jobId);
    return value && value.length <= MAX_QUESTION_LENGTH ? value : null;
  } catch {
    return null;
  }
}

let messageCounter = 0;
const nextId = () => `m${++messageCounter}`;

interface Analyst {
  messages: ChatMessage[];
  history: string[];
  input: string;
  setInput: (value: string) => void;
  /** The mounted question box, or null when no chat is on screen. */
  inputRef: RefObject<HTMLInputElement | null>;
  pending: boolean;
  error: { title: string; body: string } | null;
  jobId: string | null;
  /** The job runs on with its Loading Pit closed. */
  inBackground: boolean;
  showJob: () => void;
  ask: (question: string, isRetry?: boolean) => Promise<void>;
  retry: () => void;
  clear: () => void;
}

const AnalystContext = createContext<Analyst | null>(null);

export function useAnalyst(): Analyst {
  const ctx = useContext(AnalystContext);
  if (!ctx) throw new Error("useAnalyst must be used inside AnalystProvider");
  return ctx;
}

/**
 * The conversation with the race analyst. It lives in the app shell, above the
 * pages, so the dock beside a race and the full /chat page are the same
 * conversation, and moving between pages does not end it.
 *
 * Nested providers defer to the outer one, so the chat page can bring its own
 * and still share the shell's when there is one.
 */
export function AnalystProvider({ children }: { children: ReactNode }) {
  const outer = useContext(AnalystContext);
  return outer ? <>{children}</> : <RootAnalystProvider>{children}</RootAnalystProvider>;
}

function RootAnalystProvider({ children }: { children: ReactNode }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [history, setHistory] = useState<string[]>([]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<{ title: string; body: string } | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [jobId, setJobId] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const conversationId = useRef<string | null>(null);
  const lastQuestion = useRef<string | null>(null);

  const appendAssistant = useCallback((res: ChatResponse) => {
    const text = res.needs_clarification
      ? res.clarifying_question ?? "Which race did you mean?"
      : res.answer;

    setMessages((prev) => [
      ...prev,
      {
        id: nextId(),
        role: "assistant",
        text,
        entities: res.needs_clarification ? null : res.resolved_entities,
        table: res.table,
        sources: res.sources,
      },
    ]);
  }, []);

  /**
   * Conversations live only in the backend's memory, so a backend restart
   * forgets them. The backend answers an unknown conversation id with 404; when
   * that happens we drop the id and ask again as a fresh conversation, rather
   * than showing the user an error for something they did not cause.
   */
  const send = useCallback(async (question: string): Promise<ChatResponse> => {
    try {
      return await sendChatMessage(question, conversationId.current);
    } catch (err) {
      if (
        err instanceof ApiError &&
        err.kind === "not_found" &&
        conversationId.current !== null
      ) {
        conversationId.current = null;
        return sendChatMessage(question, null);
      }
      throw err;
    }
  }, []);

  const ask = useCallback(
    async (question: string, isRetry = false) => {
      const q = question.trim().slice(0, MAX_QUESTION_LENGTH);
      if (!q || pending) return;

      setError(null);
      setInput("");
      setDismissed(false);
      lastQuestion.current = q;

      if (!isRetry) {
        setMessages((prev) => [...prev, { id: nextId(), role: "user", text: q }]);
        setHistory((prev) => [...prev, q].slice(-8));
      }

      setPending(true);
      try {
        const res = await send(q);
        // Kept from every reply, including "fetching first": the backend holds
        // the resolved race on this conversation, so the re-ask after ingestion
        // skips the LLM resolver only if it arrives in the same conversation.
        if (res.conversation_id) conversationId.current = res.conversation_id;

        // Ingestion required: the backend returned early with a job id. Show the
        // Loading Pit, then re-ask once the data has landed.
        if (res.ingestion?.required && res.ingestion.job_id) {
          savePendingQuestion(res.ingestion.job_id, q);
          setJobId(res.ingestion.job_id);
          return;
        }

        appendAssistant(res);
      } catch (err) {
        setError(describeError(err));
      } finally {
        setPending(false);
      }
    },
    [pending, send, appendAssistant]
  );

  const onJobComplete = useCallback(
    (ok: boolean) => {
      // On failure, keep the job in the URL (the Loading Pit shows the failure)
      // and the question in storage (so Retry still knows what was asked).
      if (!jobId || !ok) return;
      const restored = takePendingQuestion(jobId);

      setJobId(null);
      notifyRoundsChanged();
      // Asked in this page's lifetime: the user message is already on screen.
      if (lastQuestion.current) {
        void ask(lastQuestion.current, true);
      } else if (restored) {
        // Reattached after a refresh: nothing is on screen yet, so show it.
        void ask(restored);
      }
    },
    [jobId, ask]
  );

  const job = useIngestionJob(jobId, onJobComplete);

  const retry = useCallback(() => {
    // After a refresh, the question only survives in storage.
    const restored = jobId ? takePendingQuestion(jobId) : null;
    setError(null);
    setJobId(null);
    if (lastQuestion.current) void ask(lastQuestion.current, true);
    else if (restored) void ask(restored);
  }, [ask, jobId]);

  const clear = useCallback(() => {
    setMessages([]);
    setError(null);
    conversationId.current = null;
    lastQuestion.current = null;
  }, []);

  const showJob = useCallback(() => setDismissed(false), []);
  const inBackground = (job.isActive || job.isFailed) && dismissed;

  const value = useMemo<Analyst>(
    () => ({
      messages, history, input, setInput, inputRef, pending, error,
      jobId, inBackground, showJob, ask, retry, clear,
    }),
    [messages, history, input, pending, error, jobId, inBackground, showJob, ask, retry, clear]
  );

  return (
    <AnalystContext.Provider value={value}>
      {children}
      {/* Reading the URL needs Suspense; kept to this one empty component so
          the pages themselves are still prerendered. */}
      <Suspense fallback={null}>
        <AnalystUrlSync jobId={jobId} adoptJob={setJobId} fillInput={setInput} />
      </Suspense>
      <JobPit
        job={job}
        hidden={dismissed}
        onRetry={retry}
        onHide={() => setDismissed(true)}
        onClear={() => setJobId(null)}
      />
    </AnalystContext.Provider>
  );
}

/**
 * Mirrors the chat's job id into the URL, so a refresh mid-ingest reattaches,
 * and types in the question carried by an "ask about this race" link.
 *
 * A race page keeps its own ingestion job in `job`, so there the chat uses a
 * separate key; sharing one would make each react to the other's job.
 */
function AnalystUrlSync({
  jobId,
  adoptJob,
  fillInput,
}: {
  jobId: string | null;
  adoptJob: (jobId: string) => void;
  fillInput: (question: string) => void;
}) {
  const pathname = usePathname();
  const [linked] = useUrlParam("q", isValidQuestion);
  const [urlJob, setUrlJob] = useUrlParam(
    pathname.startsWith("/races/") ? "chatJob" : "job",
    isValidJobId
  );

  // Only the URL the app was opened with is adopted. Later the state leads, so
  // going back to an old address cannot restart a finished job.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    if (urlJob) adoptJob(urlJob);
  }, [urlJob, adoptJob]);

  const written = useRef<string | null>(null);
  useEffect(() => {
    if (written.current === jobId) return;
    written.current = jobId;
    if (urlJob !== jobId) setUrlJob(jobId);
  }, [jobId, urlJob, setUrlJob]);

  // Typed in, never sent: every question costs LLM tokens.
  useEffect(() => {
    if (linked) fillInput(linked.trim());
  }, [linked, fillInput]);

  return null;
}

/**
 * A link that hands the analyst a question. With the dock on screen it types
 * the question there (unfolding it first) and the reader keeps their page; otherwise, or when
 * opened in a new tab, it goes to the chat page.
 */
export function AskLink({
  question,
  className,
  children,
}: {
  question: string;
  className?: string;
  children: ReactNode;
}) {
  const analyst = useContext(AnalystContext);
  return (
    <Link
      href={askHref(question)}
      className={className}
      onClick={(event) => {
        const box = analyst?.inputRef.current;
        if (!analyst || !box || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        setDisplayPref("dock", false);
        analyst.setInput(question);
        box.focus();
      }}
    >
      {children}
    </Link>
  );
}
