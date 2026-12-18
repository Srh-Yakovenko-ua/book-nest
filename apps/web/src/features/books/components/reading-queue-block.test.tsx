import type { BookView, ReadingStatus } from "@app/shared";
import type { ReactNode } from "react";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent } from "@/test-utils";

import { makeBookView } from "./book-details.fixtures";
import { ReadingQueueBlock } from "./reading-queue-block";

const copy = messages.books.details.queue;
const removal = messages.readingQueue.remove;
const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

function deleteCalls() {
  return fetchMock.mock.calls.filter(
    ([url, init]) =>
      String(url).includes("/api/reading-queue") &&
      (init?.method ?? "GET").toUpperCase() === "DELETE",
  );
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function queueOf(book: BookView) {
  return { count: 1, items: [{ book, position: 1 }], totalCount: 1, totalPagesCount: 1 };
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? "GET").toUpperCase();
    if (url.includes("/api/reading-queue") && method === "GET") {
      return Promise.resolve(jsonResponse(queueOf(makeBookView({ isInReadingQueue: true }))));
    }
    return Promise.reject(new Error(`unexpected ${method} ${url}`));
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("ReadingQueueBlock add button", () => {
  it.each<ReadingStatus>(["not_started", "want_to_read", "paused"])(
    "offers to add a %s book that is not queued",
    (readingStatus) => {
      renderWithProviders(
        <ReadingQueueBlock book={makeBookView({ isInReadingQueue: false, readingStatus })} />,
      );

      expect(screen.getByRole("button", { name: copy.add })).toBeInTheDocument();
    },
  );

  it.each<ReadingStatus>(["reading", "rereading", "finished", "dnf"])(
    "offers no add button for a %s book",
    (readingStatus) => {
      renderWithProviders(
        <ReadingQueueBlock book={makeBookView({ isInReadingQueue: false, readingStatus })} />,
      );

      expect(screen.queryByRole("button", { name: copy.add })).not.toBeInTheDocument();
    },
  );

  it("offers removal instead of adding for a queued book", () => {
    renderWithProviders(
      <ReadingQueueBlock
        book={makeBookView({ isInReadingQueue: true, readingStatus: "not_started" })}
      />,
    );

    expect(screen.queryByRole("button", { name: copy.add })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: copy.remove })).toBeInTheDocument();
  });
});

describe("ReadingQueueBlock removal", () => {
  it("asks for confirmation before removing a book with a target date", async () => {
    renderWithProviders(
      <ReadingQueueBlock
        book={makeBookView({
          isInReadingQueue: true,
          queuePriorityTargetDate: "2027-01-15",
          readingStatus: "not_started",
        })}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: copy.remove }));

    expect(
      await screen.findByRole("alertdialog", { name: removal.confirm.title }),
    ).toBeInTheDocument();
    expect(deleteCalls()).toHaveLength(0);
  });
});
