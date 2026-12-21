import "@testing-library/jest-dom/vitest";

import type { QuoteView } from "@app/shared";
import type { QueryClient } from "@tanstack/react-query";
import type { ComponentProps } from "react";

import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { makeQuote } from "@/features/quotes/model/quotes.fixtures";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import { bookChangeEffects } from "../api/book-change-effects";
import { bookKeys } from "../api/book-keys";
import { BookDetails } from "./book-details";
import { makeBookDetailsView } from "./book-details.fixtures";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>,
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }),
}));

const BOOK_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const BOOK_TITLE = "Останнє бажання";
const COVER_ALT = messages.books.details.coverAlt.replace("{title}", BOOK_TITLE);

const common = messages.common;
const states = messages.books.details.states;
const backToLibrary = messages.books.details.backToLibrary;

const ILLUSTRATION = {
  error: "error-generic.png",
  notFound: "error-not-found.png",
} as const;

const MALFORMED_BOOK_ID = "not-a-book-id";

const PATHS = {
  bookQuotes: `/api/books/${BOOK_ID}/quotes`,
  chapters: `/api/books/${BOOK_ID}/chapters`,
  detail: `/api/books/${BOOK_ID}`,
  facets: "/api/quotes/facets",
  list: "/api/quotes",
  malformedDetail: `/api/books/${MALFORMED_BOOK_ID}`,
} as const;

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

let detailStatus: number;
let serverQuotes: QuoteView[];

function bookReadCount(): number {
  return fetchMock.mock.calls.filter(
    ([input]) => new URL(String(input), "http://localhost").pathname === PATHS.detail,
  ).length;
}

function json(body: unknown, status = 200): Promise<Response> {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      headers: { "Content-Type": "application/json" },
      status,
    }),
  );
}

function quotesTabNamed(count: number): Promise<HTMLElement> {
  return screen.findByRole("tab", { name: new RegExp(`^Цитати\\s*, ${count}$`) });
}

async function refetchBookWith(status: number, queryClient: QueryClient) {
  detailStatus = status;
  await act(() =>
    queryClient.invalidateQueries({ exact: true, queryKey: bookKeys.detail(BOOK_ID) }),
  );
}

function renderBookDetails(id = BOOK_ID) {
  return renderWithProviders(
    <NuqsTestingAdapter>
      <BookDetails id={id} />
    </NuqsTestingAdapter>,
  );
}

function reply(url: URL, method: string, init?: RequestInit): Promise<Response> {
  if (method === "GET" && url.pathname === PATHS.malformedDetail) {
    return json({ message: "Validation failed (uuid is expected)" }, 400);
  }
  if (method === "GET" && url.pathname === PATHS.detail) {
    if (detailStatus !== 200) return json({ message: "boom" }, detailStatus);
    return json(
      makeBookDetailsView({ id: BOOK_ID, quotesCount: serverQuotes.length, title: BOOK_TITLE }),
    );
  }
  if (method === "GET" && url.pathname === PATHS.list) {
    return json({
      items: serverQuotes,
      page: 1,
      pagesCount: serverQuotes.length === 0 ? 0 : 1,
      pageSize: 20,
      totalCount: serverQuotes.length,
    });
  }
  if (method === "POST" && url.pathname === PATHS.bookQuotes) {
    const input: unknown = JSON.parse(String(init?.body));
    const text = typeof input === "object" && input !== null && "text" in input ? input.text : "";
    const created = makeQuote({ bookId: BOOK_ID, id: "quote-new", text: String(text) });
    serverQuotes = [created, ...serverQuotes];
    return json(created, 201);
  }
  if (method === "DELETE" && url.pathname.startsWith(`${PATHS.bookQuotes}/`)) {
    const quoteId = url.pathname.split("/").at(-1);
    serverQuotes = serverQuotes.filter((quote) => quote.id !== quoteId);
    return Promise.resolve(new Response(null, { status: 204 }));
  }
  if (method === "GET" && url.pathname === PATHS.chapters) return json({ chapters: [] });
  return json({ message: "not found" }, 404);
}

beforeEach(() => {
  detailStatus = 200;
  serverQuotes = [
    makeQuote({ bookId: BOOK_ID, id: "quote-1", text: "Страх — убивця розуму." }),
    makeQuote({ bookId: BOOK_ID, id: "quote-2", text: "Спайс мусить текти." }),
  ];
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) =>
    reply(
      new URL(String(input), "http://localhost"),
      String(init?.method ?? "GET").toUpperCase(),
      init,
    ),
  );
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("BookDetails quotes badge", () => {
  it("counts a new quote and drops a deleted one from the quotes tab badge", async () => {
    renderWithProviders(
      <NuqsTestingAdapter hasMemory searchParams="?tab=quotes">
        <BookDetails id={BOOK_ID} />
      </NuqsTestingAdapter>,
    );

    expect(await quotesTabNamed(2)).toHaveAttribute("aria-selected", "true");
    await screen.findByText("Страх — убивця розуму.");

    await userEvent.click(screen.getByRole("button", { name: "Додати цитату" }));
    const dialog = await screen.findByRole("dialog", { name: "Додати цитату" });
    await userEvent.type(within(dialog).getByLabelText(/Текст цитати/), "Нова цитата.");
    await userEvent.click(within(dialog).getByRole("button", { name: "Зберегти цитату" }));

    expect(await quotesTabNamed(3)).toBeInTheDocument();
    expect(await screen.findByText("Нова цитата.")).toBeInTheDocument();

    const newCard = screen.getByText("Нова цитата.").closest("article");
    if (newCard === null) throw new Error("no card for the new quote");
    await userEvent.click(within(newCard).getByRole("button", { name: "Дії для цитати" }));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: messages.quotes.actions.delete }),
    );
    const confirmation = await screen.findByRole("alertdialog");
    await userEvent.click(
      within(confirmation).getByRole("button", { name: messages.quotes.delete.confirm }),
    );

    expect(await quotesTabNamed(2)).toBeInTheDocument();
  });
});

describe("BookDetails load and refresh errors", () => {
  it("retries a failed first load from the error screen and then shows the book", async () => {
    detailStatus = 500;
    renderBookDetails();

    expect(await screen.findByRole("heading", { name: states.errorTitle })).toBeInTheDocument();
    detailStatus = 200;
    await userEvent.click(screen.getByRole("button", { name: common.retry }));

    expect(await screen.findByRole("heading", { level: 1, name: BOOK_TITLE })).toBeInTheDocument();
  });

  it("moves focus to the book title when a retried first load succeeds", async () => {
    detailStatus = 500;
    renderBookDetails();
    await screen.findByRole("heading", { name: states.errorTitle });

    detailStatus = 200;
    await userEvent.click(screen.getByRole("button", { name: common.retry }));

    expect(await screen.findByRole("heading", { level: 1, name: BOOK_TITLE })).toHaveFocus();
  });

  it("does not move focus to the book title when the first load succeeds", async () => {
    renderBookDetails();

    expect(await screen.findByRole("heading", { level: 1, name: BOOK_TITLE })).not.toHaveFocus();
  });

  it("puts focus on the new retry button when a retried first load fails again", async () => {
    detailStatus = 500;
    renderBookDetails();
    await screen.findByRole("heading", { name: states.errorTitle });
    const firstRetry = screen.getByRole("button", { name: common.retry });

    await userEvent.click(firstRetry);
    await waitFor(() => {
      expect(firstRetry).not.toBeInTheDocument();
    });

    expect(await screen.findByRole("button", { name: common.retry })).toHaveFocus();
  });

  it("shows the not-found state without a retry when the first load returns 404", async () => {
    detailStatus = 404;
    renderBookDetails();

    expect(await screen.findByRole("heading", { name: states.notFoundTitle })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: common.retry })).not.toBeInTheDocument();
  });

  it("treats a malformed id the API rejects with 400 as not found, with no retry", async () => {
    renderBookDetails(MALFORMED_BOOK_ID);

    const heading = await screen.findByRole("heading", { level: 1, name: states.notFoundTitle });
    expect(heading).toHaveFocus();
    expect(heading).toHaveAccessibleDescription(states.notFoundDescription);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: backToLibrary })).toHaveAttribute("href", "/books");
    expect(screen.queryByRole("button", { name: common.retry })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: states.errorTitle })).not.toBeInTheDocument();
  });

  it("offers a retry when the API rejects a well-formed id with 400", async () => {
    detailStatus = 400;
    renderBookDetails();

    expect(await screen.findByRole("heading", { name: states.errorTitle })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: common.retry })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: states.notFoundTitle })).not.toBeInTheDocument();
  });

  it("keeps the loaded book and shows the refresh banner when a refetch fails", async () => {
    const { queryClient } = renderBookDetails();
    await screen.findByRole("heading", { level: 1, name: BOOK_TITLE });

    await refetchBookWith(500, queryClient);

    expect(await screen.findByText(common.refetchError)).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: BOOK_TITLE })).toBeInTheDocument();
  });

  it("clears the refresh banner once its retry reaches the server again", async () => {
    const { queryClient } = renderBookDetails();
    await screen.findByRole("heading", { level: 1, name: BOOK_TITLE });
    await refetchBookWith(500, queryClient);
    await screen.findByText(common.refetchError);

    detailStatus = 200;
    await userEvent.click(screen.getByRole("button", { name: common.retry }));

    await waitFor(() => {
      expect(screen.queryByText(common.refetchError)).not.toBeInTheDocument();
    });
    expect(screen.getByRole("heading", { level: 1, name: BOOK_TITLE })).toBeInTheDocument();
  });

  it("replaces the loaded book with the not-found state when a refetch returns 404", async () => {
    const { queryClient } = renderBookDetails();
    await screen.findByRole("heading", { level: 1, name: BOOK_TITLE });

    await refetchBookWith(404, queryClient);

    expect(await screen.findByRole("heading", { name: states.notFoundTitle })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: BOOK_TITLE })).not.toBeInTheDocument();
    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: backToLibrary })).toHaveAttribute("href", "/books");
    expect(screen.queryByRole("button", { name: common.retry })).not.toBeInTheDocument();
    expect(screen.queryByText(common.refetchError)).not.toBeInTheDocument();
  });

  it("replaces the open book with the not-found state once the book is deleted", async () => {
    const { queryClient } = renderBookDetails();
    await screen.findByRole("heading", { level: 1, name: BOOK_TITLE });
    const readsBefore = bookReadCount();

    await act(() => bookChangeEffects.booksRemoved(queryClient, [BOOK_ID]));

    expect(await screen.findByRole("heading", { name: states.notFoundTitle })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: BOOK_TITLE })).not.toBeInTheDocument();
    expect(bookReadCount()).toBe(readsBefore);
  });
});

describe("BookDetails illustrations", () => {
  it("shows cover art under the translated cover alt when the book has no cover", async () => {
    renderBookDetails();

    await screen.findByRole("heading", { level: 1, name: BOOK_TITLE });
    expect(screen.getByRole("img", { name: COVER_ALT })).toHaveAttribute(
      "src",
      expect.stringMatching(/book-covers.*cover-\d\.png/),
    );
  });

  it("shows the not-found art when the first load returns 404", async () => {
    detailStatus = 404;
    renderBookDetails();

    await screen.findByRole("heading", { name: states.notFoundTitle });
    expect(screen.getByRole("presentation")).toHaveAttribute(
      "src",
      expect.stringContaining(ILLUSTRATION.notFound),
    );
  });

  it("shows the generic error art when the first load fails", async () => {
    detailStatus = 500;
    renderBookDetails();

    await screen.findByRole("heading", { name: states.errorTitle });
    expect(screen.getByRole("presentation")).toHaveAttribute(
      "src",
      expect.stringContaining(ILLUSTRATION.error),
    );
  });
});
