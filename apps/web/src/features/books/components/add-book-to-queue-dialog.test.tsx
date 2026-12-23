import "@testing-library/jest-dom/vitest";

import type { ReadingQueueSummaryView } from "@app/shared";
import type { ReactNode } from "react";

import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import { AddBookToQueueDialog } from "./add-book-to-queue-dialog";
import { makeBookView } from "./book-details.fixtures";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }),
}));

const add = messages.readingQueue.add;
const picker = messages.books.singlePicker;
const position = messages.readingQueue.position;
const fetchMock = vi.fn();
const onOpenChange = vi.fn();

let releaseAdd: (response: Response) => void;
let respondToAdd: () => Promise<Response> | Response;
let respondToBooks: (url: URL) => unknown;
let queuedCount: number;
let libraryTotal: number;

const VISIBLE_COPY = "p:not([role=status])";

function addRequestBody() {
  const call = addRequests()[0] as [string, RequestInit] | undefined;
  return JSON.parse(String(call?.[1].body));
}

function addRequests() {
  return fetchMock.mock.calls.filter(
    ([url, init]) =>
      String(url).includes("/api/reading-queue") &&
      (init?.method ?? "GET").toUpperCase() === "POST",
  );
}

function bookSearches(): string[] {
  return fetchMock.mock.calls
    .map(([url]) => new URL(String(url), "http://localhost"))
    .filter((url) => url.pathname === "/api/books")
    .map((url) => url.searchParams.get("q"))
    .filter((term) => term !== null);
}

function booksPage() {
  return {
    items: [
      makeBookView({
        id: "book-available",
        isInReadingQueue: false,
        readingStatus: "not_started",
        title: "Доступна книга",
      }),
      makeBookView({ id: "book-queued", isInReadingQueue: true, title: "Уже додана книга" }),
    ],
    page: 1,
    pagesCount: 1,
    pageSize: 20,
    totalCount: 2,
  };
}

function emptyBooksPage() {
  return { items: [], page: 1, pagesCount: 0, pageSize: 20, totalCount: 0 };
}

function emptyQueue() {
  return { count: 0, items: [], totalCount: 0, totalPagesCount: 0 };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function libraryOverview(total: number) {
  return {
    recentlyAdded: [],
    summary: {
      borrowed: 0,
      favorites: 0,
      finished: 0,
      inTransit: 0,
      reading: 0,
      series: 0,
      solo: 0,
      total,
      wantToBuy: 0,
      wantToRead: 0,
    },
    topGenres: [],
    topTags: [],
  };
}

function queuedBooksPage() {
  return {
    ...booksPage(),
    items: [
      makeBookView({ id: "book-queued", isInReadingQueue: true, title: "Уже додана книга" }),
      makeBookView({ id: "book-queued-2", isInReadingQueue: true, title: "Друга в черзі" }),
    ],
  };
}

function queueSummary(totalCount: number): ReadingQueueSummaryView {
  return {
    availableNowCount: totalCount,
    blockedBySeriesOrderCount: 0,
    seriesBooksCount: 0,
    seriesInQueueCount: 0,
    standaloneBooksCount: totalCount,
    totalCount,
    unavailableByOwnership: { inTransit: 0, lentToSomeone: 0, none: 0, wantToBuy: 0 },
    unavailableCount: 0,
  };
}

const QUEUE_ITEMS = [
  { id: "q1", position: 1, title: "Черга 1" },
  { id: "q2", position: 2, title: "Черга 2" },
  { id: "q3", position: 3, title: "Черга 3" },
];

function renderDialog(queueItems = QUEUE_ITEMS) {
  return renderWithProviders(
    <AddBookToQueueDialog onOpenChange={onOpenChange} open queueItems={queueItems} />,
  );
}

beforeEach(() => {
  respondToAdd = () => jsonResponse(emptyQueue());
  respondToBooks = () => booksPage();
  queuedCount = 1;
  libraryTotal = 2;
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? "GET").toUpperCase();
    if (url.includes("/api/reading-queue") && method === "POST") {
      return Promise.resolve(respondToAdd());
    }
    if (url.includes("/api/reading-queue/summary")) {
      return Promise.resolve(jsonResponse(queueSummary(queuedCount)));
    }
    if (url.includes("/api/books/overview")) {
      return Promise.resolve(jsonResponse(libraryOverview(libraryTotal)));
    }
    if (url.includes("/api/books")) {
      return Promise.resolve(jsonResponse(respondToBooks(new URL(url, "http://localhost"))));
    }
    return Promise.reject(new Error(`unexpected ${method} ${url}`));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("AddBookToQueueDialog", () => {
  it("disables books that are already in the queue", async () => {
    renderDialog();

    expect(await screen.findByRole("radio", { name: /Уже додана книга/ })).toBeDisabled();
    expect(screen.getByText(add.alreadyInQueue)).toBeInTheDocument();
  });

  it("reveals the placement selector only after a book is selected", async () => {
    renderDialog();
    await screen.findByRole("radio", { name: /Доступна книга/ });

    expect(screen.queryByText(position.legend)).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("radio", { name: /Доступна книга/ }));

    expect(screen.getByText(position.legend)).toBeInTheDocument();
  });

  it("posts the selected book with the default end placement", async () => {
    renderDialog();

    await userEvent.click(await screen.findByRole("radio", { name: /Доступна книга/ }));
    await userEvent.click(screen.getByRole("button", { name: add.submit }));

    await waitFor(() =>
      expect(addRequestBody()).toEqual({ bookId: "book-available", placement: "end" }),
    );
  });

  it("posts a specific position when chosen", async () => {
    renderDialog();

    await userEvent.click(await screen.findByRole("radio", { name: /Доступна книга/ }));
    await userEvent.click(screen.getByRole("radio", { name: position.specific }));
    await userEvent.clear(screen.getByLabelText(position.positionLabel));
    await userEvent.type(screen.getByLabelText(position.positionLabel), "2");
    await userEvent.click(screen.getByRole("button", { name: add.submit }));

    await waitFor(() =>
      expect(addRequestBody()).toEqual({
        bookId: "book-available",
        placement: "specific",
        position: 2,
      }),
    );
  });

  it("surfaces the duplicate message when the server rejects with a conflict", async () => {
    respondToAdd = () => jsonResponse({ message: "duplicate" }, 409);
    renderDialog();

    await userEvent.click(await screen.findByRole("radio", { name: /Доступна книга/ }));
    await userEvent.click(screen.getByRole("button", { name: add.submit }));

    expect(await screen.findByText(add.duplicateToast)).toBeInTheDocument();
  });

  it("surfaces the already-queued message for the backend already-queued code", async () => {
    respondToAdd = () =>
      jsonResponse({ code: "READING_QUEUE_ALREADY_QUEUED", message: "Already queued" }, 409);
    renderDialog();

    await userEvent.click(await screen.findByRole("radio", { name: /Доступна книга/ }));
    await userEvent.click(screen.getByRole("button", { name: add.submit }));

    expect(await screen.findByText(add.duplicateToast)).toBeInTheDocument();
  });

  it("surfaces the closed-status message when the server refuses a finished or abandoned book", async () => {
    respondToAdd = () =>
      jsonResponse({ code: "READING_QUEUE_CLOSED_STATUS", message: "Closed status" }, 409);
    renderDialog();

    await userEvent.click(await screen.findByRole("radio", { name: /Доступна книга/ }));
    await userEvent.click(screen.getByRole("button", { name: add.submit }));

    expect(await screen.findByText(add.closedToast)).toBeInTheDocument();
  });

  it("disables finished and currently read books with the reason", async () => {
    respondToBooks = () => ({
      items: [
        makeBookView({ id: "book-finished", readingStatus: "finished", title: "Прочитана книга" }),
        makeBookView({ id: "book-reading", readingStatus: "reading", title: "Читана книга" }),
      ],
      page: 1,
      pagesCount: 1,
      pageSize: 20,
      totalCount: 2,
    });
    renderDialog();

    expect(
      await screen.findByRole("radio", {
        name: new RegExp(`Прочитана книга.*${add.unavailableForStatus}`),
      }),
    ).toBeDisabled();
    expect(
      screen.getByRole("radio", { name: new RegExp(`Читана книга.*${add.alreadyReading}`) }),
    ).toBeDisabled();
  });
});

describe("AddBookToQueueDialog search", () => {
  it("sends one request for a settled search term", async () => {
    renderDialog();
    await screen.findByRole("radio", { name: /Доступна книга/ });

    await userEvent.type(screen.getByRole("textbox", { name: picker.search }), "дюна");

    await waitFor(() => expect(bookSearches()).toEqual(["дюна"]));
  });

  it("keeps the chosen book through a search that does not contain it", async () => {
    respondToBooks = (url) => (url.searchParams.has("q") ? emptyBooksPage() : booksPage());
    renderDialog();
    await userEvent.click(await screen.findByRole("radio", { name: /Доступна книга/ }));
    await userEvent.click(screen.getByRole("button", { name: picker.change }));

    await userEvent.type(screen.getByRole("textbox", { name: picker.search }), "zzz");
    await screen.findByText(picker.noMatch, { selector: VISIBLE_COPY });
    await userEvent.click(screen.getByRole("button", { name: picker.collapse }));

    expect(screen.getByText("Доступна книга")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: add.submit })).toBeEnabled();
  });
});

describe("AddBookToQueueDialog closing", () => {
  it("closes at once when only a search was typed", async () => {
    renderDialog();
    await screen.findByRole("radio", { name: /Доступна книга/ });
    await userEvent.type(screen.getByRole("textbox", { name: picker.search }), "дюна");

    await userEvent.click(screen.getByRole("button", { name: messages.common.form.cancel }));

    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("asks before a chosen book is dropped", async () => {
    renderDialog();
    await userEvent.click(await screen.findByRole("radio", { name: /Доступна книга/ }));

    await userEvent.click(screen.getByRole("button", { name: messages.common.form.cancel }));

    expect(await screen.findByText(messages.common.discardChanges.title)).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});

describe("AddBookToQueueDialog notices", () => {
  it("explains that every book is already in the queue", async () => {
    queuedCount = 2;
    respondToBooks = () => queuedBooksPage();
    renderDialog();

    expect(await screen.findByText(add.allQueued)).toBeInTheDocument();
  });

  it("links to a new book when every book is already in the queue", async () => {
    queuedCount = 2;
    respondToBooks = () => queuedBooksPage();
    renderDialog();

    expect(await screen.findByRole("link", { name: add.addNewBook })).toHaveAttribute(
      "href",
      "/books/new",
    );
  });

  it("keeps the selectable books while some are still out of the queue", async () => {
    renderDialog();

    expect(await screen.findByRole("radio", { name: /Доступна книга/ })).toBeEnabled();
    expect(screen.queryByText(add.allQueued)).not.toBeInTheDocument();
  });

  it("offers the first book when the library has no books", async () => {
    queuedCount = 0;
    libraryTotal = 0;
    respondToBooks = () => emptyBooksPage();
    renderDialog();

    expect(await screen.findByText(add.noBooks)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: messages.books.firstBook.cta })).toHaveAttribute(
      "href",
      "/books/new",
    );
  });

  it("keeps the not-found message when a search matches no book", async () => {
    queuedCount = 2;
    respondToBooks = (url) => (url.searchParams.has("q") ? emptyBooksPage() : queuedBooksPage());
    renderDialog();
    await screen.findByText(add.allQueued);

    await userEvent.type(screen.getByRole("textbox", { name: picker.search }), "zzz");

    expect(await screen.findByText(picker.noMatch, { selector: VISIBLE_COPY })).toBeInTheDocument();
    expect(screen.queryByText(add.allQueued)).not.toBeInTheDocument();
  });
});

describe("AddBookToQueueDialog while the add is pending", () => {
  beforeEach(() => {
    respondToAdd = () =>
      new Promise<Response>((resolve) => {
        releaseAdd = resolve;
      });
  });

  async function submitSpecificPosition() {
    await userEvent.click(await screen.findByRole("radio", { name: /Доступна книга/ }));
    await userEvent.click(screen.getByRole("radio", { name: position.specific }));
    await userEvent.clear(screen.getByRole("textbox", { name: position.positionLabel }));
    await userEvent.type(screen.getByRole("textbox", { name: position.positionLabel }), "2");
    const submit = screen.getByRole("button", { name: add.submit });
    await userEvent.click(submit);
    await waitFor(() => expect(addRequests()).toHaveLength(1));
    return submit;
  }

  it("locks every control, keeps the dialog open and sends one request", async () => {
    renderDialog();
    const submit = await submitSpecificPosition();

    expect(await screen.findByText(messages.common.form.saving)).toBeInTheDocument();
    await userEvent.click(submit);
    await userEvent.keyboard("{Escape}");

    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    expect(screen.getByRole("button", { name: messages.common.close })).toBeDisabled();
    expect(screen.getByText("Доступна книга")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: picker.change })).toBeDisabled();
    const placements = within(
      screen.getByRole("radiogroup", { name: position.legend }),
    ).getAllByRole("radio");
    for (const placement of placements) {
      expect(placement).toBeDisabled();
    }
    expect(screen.getByRole("textbox", { name: position.positionLabel })).toBeDisabled();
    expect(addRequests()).toHaveLength(1);
  });

  it("unlocks with the chosen book and position kept after a failed add", async () => {
    renderDialog();
    await submitSpecificPosition();

    await act(async () => {
      releaseAdd(jsonResponse({ message: "Rejected" }, 400));
    });

    expect(await screen.findByRole("button", { name: add.submit })).toBeEnabled();
    expect(screen.getByText("Доступна книга")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: position.specific })).toBeChecked();
    expect(screen.getByRole("textbox", { name: position.positionLabel })).toHaveValue("2");
    expect(screen.getByRole("button", { name: picker.change })).toBeEnabled();
    expect(screen.getByRole("button", { name: messages.common.close })).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });
});
