import type { HomeNextReadCandidate, HomeNextReadView, ReadingStatus } from "@app/shared";
import type { ComponentProps } from "react";

import { defaultUserProfileSettings } from "@app/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { makeBookDetailsView } from "@/features/books/components/book-details.fixtures";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import { homeNextReadState } from "../model/home-next-read";
import { HomeNextRead } from "./home-next-read";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>,
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

const { toastError } = vi.hoisted(() => ({ toastError: vi.fn() }));

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: toastError, info: vi.fn(), success: vi.fn() }),
}));

const nextRead = messages.home.nextRead;
const startDialog = messages.readingQueue.start;
const reading = messages.books.details.reading;
const BOOK_IDS = [
  "cccccccc-0000-4000-8000-000000000001",
  "cccccccc-0000-4000-8000-000000000002",
  "cccccccc-0000-4000-8000-000000000003",
] as const;

type CandidateBook = { id: string; title: string };

const FIRST_BOOK: CandidateBook = { id: BOOK_IDS[0], title: "Нейромант" };

const fetchMock = vi.fn();
let respondToStatusChange: () => Promise<Response>;
let serverReadingStatus: ReadingStatus;

function candidate(
  { id, title }: CandidateBook = FIRST_BOOK,
  overrides: Partial<HomeNextReadCandidate> = {},
): HomeNextReadCandidate {
  return {
    action: "start",
    book: {
      authors: [{ id: "author-1", name: "Вільям Ґібсон" }],
      cover: null,
      currentPage: null,
      id,
      isFavorite: false,
      ownershipStatus: "owned",
      pagesCount: 320,
      progressPercent: null,
      readingStatus: "want_to_read",
      title,
    },
    queue: null,
    reason: "planned",
    series: null,
    source: "library",
    ...overrides,
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function pausedQueueCandidate(): HomeNextReadCandidate {
  const queued = queueCandidate();
  return {
    ...queued,
    action: "resume",
    book: { ...queued.book, currentPage: 128, progressPercent: 40, readingStatus: "paused" },
  };
}

function queueCandidate(): HomeNextReadCandidate {
  return candidate(FIRST_BOOK, {
    queue: { position: 1, priority: null, reason: null, targetDate: null },
    reason: "queue_next",
    source: "queue",
  });
}

function showNextRead(view: HomeNextReadView) {
  return renderWithProviders(
    <HomeNextRead
      isRetrying={false}
      isStale={false}
      onRetry={vi.fn()}
      state={homeNextReadState({ data: view, isError: false })}
    />,
  );
}

function statusChangeCalls() {
  return fetchMock.mock.calls.filter(([input]) => String(input).includes("/reading-status"));
}

beforeEach(() => {
  respondToStatusChange = () => new Promise<Response>(() => {});
  serverReadingStatus = "want_to_read";
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? "GET").toUpperCase();
    if (url.includes("/reading-status") && method === "POST") return respondToStatusChange();
    if (url.includes("/api/profile/settings")) {
      return Promise.resolve(jsonResponse(defaultUserProfileSettings));
    }
    const requestedBook = BOOK_IDS.find((id) => url.endsWith(`/api/books/${id}`));
    if (requestedBook !== undefined && method === "GET") {
      return Promise.resolve(
        jsonResponse(
          makeBookDetailsView({
            id: requestedBook,
            readingProgress: null,
            readingStatus: serverReadingStatus,
            title: requestedBook === BOOK_IDS[0] ? FIRST_BOOK.title : "Дюна",
          }),
        ),
      );
    }
    return Promise.reject(new Error(`unexpected ${method} ${url}`));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("HomeNextRead queue candidate", () => {
  it("opens the start reading dialog with the remove-from-queue choice", async () => {
    showNextRead({ candidates: [queueCandidate()], unavailableSources: [] });

    await userEvent.click(screen.getByRole("button", { name: nextRead.action.start }));

    expect(await screen.findByRole("dialog", { name: startDialog.title })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: startDialog.removeLabel })).toBeChecked();
    expect(statusChangeCalls()).toHaveLength(0);
  });
});

describe("HomeNextRead paused queue candidate", () => {
  it("opens the resume form that waits for an explicit mode before it can be saved", async () => {
    serverReadingStatus = "paused";
    showNextRead({ candidates: [pausedQueueCandidate()], unavailableSources: [] });

    await userEvent.click(screen.getByRole("button", { name: nextRead.action.resume }));

    const modes = await screen.findByRole("radiogroup", { name: reading.statusDialog.resumeMode });
    expect(screen.getByRole("dialog", { name: reading.intents.resume })).toBeInTheDocument();
    expect(
      within(modes).getByRole("radio", { name: reading.statusDialog.modes.reading }),
    ).not.toBeChecked();
    expect(
      within(modes).getByRole("radio", { name: reading.statusDialog.modes.rereading }),
    ).not.toBeChecked();
    const save = screen.getByRole("button", { name: reading.intentSubmit.resume });
    expect(save).toBeDisabled();

    await userEvent.click(
      within(modes).getByRole("radio", { name: reading.statusDialog.modes.reading }),
    );

    expect(save).toBeEnabled();
    expect(statusChangeCalls()).toHaveLength(0);
  });
});

describe("HomeNextRead library candidate", () => {
  it("opens the start reading form instead of changing the status at once", async () => {
    showNextRead({ candidates: [candidate()], unavailableSources: [] });

    await userEvent.click(screen.getByRole("button", { name: nextRead.action.start }));

    expect(await screen.findByRole("dialog", { name: reading.intents.start })).toBeInTheDocument();
    expect(statusChangeCalls()).toHaveLength(0);
  });

  it("starts reading through the reading status request once the form is confirmed", async () => {
    showNextRead({ candidates: [candidate()], unavailableSources: [] });

    await userEvent.click(screen.getByRole("button", { name: nextRead.action.start }));
    const dialog = await screen.findByRole("dialog", { name: reading.intents.start });
    await userEvent.click(within(dialog).getByRole("button", { name: reading.intentSubmit.start }));

    await waitFor(() => expect(statusChangeCalls()).toHaveLength(1));
    const [url, init] = statusChangeCalls()[0] ?? [];
    expect(String(url)).toContain(`/api/books/${BOOK_IDS[0]}/reading-status`);
    expect(JSON.parse(String(init?.body))).toMatchObject({ status: "reading" });
  });

  it("keeps the start form open with an error when starting fails", async () => {
    respondToStatusChange = () =>
      Promise.resolve(
        new Response(JSON.stringify({ message: "boom" }), {
          headers: { "Content-Type": "application/json" },
          status: 500,
        }),
      );
    showNextRead({
      candidates: [candidate(), candidate({ id: BOOK_IDS[1], title: "Дюна" })],
      unavailableSources: [],
    });

    await userEvent.click(screen.getByRole("button", { name: nextRead.action.start }));
    const dialog = await screen.findByRole("dialog", { name: reading.intents.start });
    await userEvent.click(within(dialog).getByRole("button", { name: reading.intentSubmit.start }));

    expect(await within(dialog).findByText(reading.errors.generic)).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: reading.intents.start })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Нейромант" })).toBeInTheDocument();
  });
});

describe("HomeNextRead another book", () => {
  it("cycles to the next candidate and wraps around", async () => {
    showNextRead({
      candidates: [
        candidate(),
        candidate({ id: BOOK_IDS[1], title: "Дюна" }),
        candidate({ id: BOOK_IDS[2], title: "Соляріс" }),
      ],
      unavailableSources: [],
    });

    const another = screen.getByRole("button", { name: nextRead.another });
    await userEvent.click(another);
    expect(screen.getByRole("link", { name: "Дюна" })).toBeInTheDocument();

    await userEvent.click(another);
    expect(screen.getByRole("link", { name: "Соляріс" })).toBeInTheDocument();

    await userEvent.click(another);
    expect(screen.getByRole("link", { name: "Нейромант" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Соляріс" })).not.toBeInTheDocument();
  });

  it("is hidden with a single candidate", () => {
    showNextRead({ candidates: [candidate()], unavailableSources: [] });

    expect(screen.queryByRole("button", { name: nextRead.another })).not.toBeInTheDocument();
  });
});

describe("HomeNextRead completeness", () => {
  it("notes that the advice may be incomplete when a source failed", () => {
    showNextRead({ candidates: [candidate()], unavailableSources: ["favorite_series"] });

    expect(screen.getByRole("status")).toHaveTextContent(nextRead.incomplete.note);
    expect(screen.getByRole("link", { name: "Нейромант" })).toBeInTheDocument();
  });

  it("shows no incomplete note when every source answered", () => {
    showNextRead({ candidates: [candidate()], unavailableSources: [] });

    expect(screen.queryByText(nextRead.incomplete.note)).not.toBeInTheDocument();
  });

  it("shows the empty message with queue and library links when nothing is left to suggest", () => {
    showNextRead({ candidates: [], unavailableSources: [] });

    expect(screen.getByText(nextRead.empty.description)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: nextRead.empty.toQueue })).toHaveAttribute(
      "href",
      "/reading-queue",
    );
    expect(screen.getByRole("link", { name: nextRead.empty.toCatalogue })).toHaveAttribute(
      "href",
      "/books",
    );
  });

  it("keeps the suggestion under a stale notice with a retry when a refetch fails", async () => {
    const onRetry = vi.fn();
    renderWithProviders(
      <HomeNextRead
        isRetrying={false}
        isStale
        onRetry={onRetry}
        state={homeNextReadState({
          data: { candidates: [candidate()], unavailableSources: [] },
          isError: true,
        })}
      />,
    );

    expect(screen.getByRole("link", { name: FIRST_BOOK.title })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(messages.home.stale.message);
    await userEvent.click(screen.getByRole("button", { name: messages.home.stale.retry }));

    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("region", { name: nextRead.title })).toHaveFocus();
  });

  it("does not claim an empty library when a source failed and nothing came back", () => {
    showNextRead({ candidates: [], unavailableSources: ["queue"] });

    expect(screen.getByRole("alert")).toHaveTextContent(nextRead.incomplete.empty);
    expect(screen.queryByText(nextRead.empty.description)).not.toBeInTheDocument();
  });
});
