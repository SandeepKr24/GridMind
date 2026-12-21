// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ pathname: "/", search: "", replaced: [] as string[] }));

vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useRouter: () => ({ replace: (href: string) => nav.replaced.push(href) }),
  useSearchParams: () => new URLSearchParams(nav.search),
}));
vi.mock("next/link", async () => {
  const { createElement } = await import("react");
  return {
    default: ({ href, children, ...rest }: { href: string; children: ReactNode }) =>
      createElement("a", { href, ...rest }, children),
  };
});
vi.mock("@/lib/api/races", () => ({ getCalendar: vi.fn() }));
vi.mock("@/lib/api/chat", () => ({ sendChatMessage: vi.fn() }));
vi.mock("@/lib/api/jobs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/jobs")>();
  return { ...actual, getJob: vi.fn(() => new Promise(() => {})) };
});

import { getCalendar } from "@/lib/api/races";
import { sendChatMessage } from "@/lib/api/chat";
import type { CalendarRound, ChatResponse } from "@/lib/api/types";
import { notifyRoundsChanged } from "@/lib/roundsChanged";
import { AnalystDock } from "./chat/AnalystPanel";
import { AnalystProvider, AskLink } from "./chat/AnalystProvider";
import { RoundList } from "./RoundList";
import { SettingsProvider } from "./SettingsProvider";

const calendar = vi.mocked(getCalendar);
const chat = vi.mocked(sendChatMessage);

const round = (n: number, name: string, state: CalendarRound["state"]): CalendarRound => ({
  season: 2025,
  round: n,
  event_name: `${name} Grand Prix`,
  circuit_name: name,
  country: null,
  event_date: "2025-09-07",
  state,
  total_laps: null,
});

beforeEach(() => {
  nav.pathname = "/";
  nav.search = "";
  nav.replaced.length = 0;
  calendar.mockReset();
  chat.mockReset();
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("RoundList", () => {
  it("links rounds that can be opened, marks the open one, and leaves upcoming ones unlinked", async () => {
    nav.pathname = "/races/2025-14";
    calendar.mockResolvedValue([
      round(14, "Italian", "ingested"),
      round(15, "Azerbaijan", "available"),
      round(16, "Singapore", "upcoming"),
    ]);
    render(<RoundList season={2025} />);

    const italian = (await screen.findByText("Italian")).closest("a");
    expect(italian?.getAttribute("href")).toBe("/races/2025-14");
    expect(italian?.getAttribute("aria-current")).toBe("page");
    expect(italian?.textContent).toContain("Ready");
    expect(screen.getByText("Azerbaijan").closest("a")?.getAttribute("aria-current")).toBeNull();
    expect(screen.getByText("Singapore").closest("a")).toBeNull();
  });

  it("refreshes when a session is stored", async () => {
    calendar.mockResolvedValueOnce([round(15, "Azerbaijan", "available")]);
    calendar.mockResolvedValueOnce([round(15, "Azerbaijan", "ingested")]);
    render(<RoundList season={2025} />);
    await screen.findByText("7 Sep");

    act(() => notifyRoundsChanged());

    expect(await screen.findByText("Ready")).toBeTruthy();
  });

  it("offers to load again after a failure", async () => {
    calendar.mockRejectedValueOnce(new Error("down")).mockResolvedValueOnce([round(14, "Italian", "ingested")]);
    render(<RoundList season={2025} />);

    fireEvent.click(await screen.findByRole("button", { name: "Load again" }));

    expect(await screen.findByText("Italian")).toBeTruthy();
  });
});

describe("Analyst dock", () => {
  const needsFetch: ChatResponse = {
    answer: "",
    data: [],
    table: null,
    sources: [],
    query_type: null,
    resolved_entities: null,
    ingestion: { required: true, job_id: "c9" },
    needs_clarification: false,
    clarifying_question: null,
    conversation_id: "c1",
  } as unknown as ChatResponse;

  const mount = (dock = true) =>
    render(
      <SettingsProvider>
        <AnalystProvider>
          <AskLink question="Who won?">Ask who won</AskLink>
          {dock ? <AnalystDock /> : null}
        </AnalystProvider>
      </SettingsProvider>
    );
  const box = () => screen.getByLabelText("Ask about a Formula 1 race") as HTMLInputElement;

  it("takes a linked question without sending it or leaving the page", () => {
    mount();
    const followed = fireEvent.click(screen.getByText("Ask who won"));

    expect(followed).toBe(false); // default prevented
    expect(box().value).toBe("Who won?");
    expect(document.activeElement).toBe(box());
    expect(chat).not.toHaveBeenCalled();
  });

  it("lets the link go to the chat page when there is no dock", () => {
    mount(false);
    const link = screen.getByText("Ask who won");
    expect(link.getAttribute("href")).toBe("/chat?q=Who%20won%3F");
    expect(fireEvent.click(link)).toBe(true);
  });

  it("keeps its job apart from the race page's own job", async () => {
    nav.pathname = "/races/2025-14";
    nav.search = "job=race1";
    chat.mockResolvedValue(needsFetch);
    mount();
    expect(screen.queryByRole("dialog")).toBeNull(); // race1 is not the chat's

    fireEvent.change(box(), { target: { value: "Pace at Baku?" } });
    fireEvent.click(screen.getByText("SEND"));

    await waitFor(() => expect(nav.replaced).toContain("/races/2025-14?job=race1&chatJob=c9"));
  });

  it("starts over with New chat", async () => {
    chat.mockResolvedValue({ ...needsFetch, ingestion: null, answer: "Norris won." });
    mount();
    fireEvent.change(box(), { target: { value: "Who won?" } });
    fireEvent.click(screen.getByText("SEND"));
    await screen.findByText("Norris won.");

    fireEvent.click(screen.getByText("New chat"));
    expect(screen.queryByText("Norris won.")).toBeNull();

    fireEvent.change(box(), { target: { value: "And second?" } });
    fireEvent.click(screen.getByText("SEND"));
    await waitFor(() => expect(chat).toHaveBeenLastCalledWith("And second?", null));
  });
});
