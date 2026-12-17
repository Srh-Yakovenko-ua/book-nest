import "@testing-library/jest-dom/vitest";

import type { ComponentProps } from "react";

import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import type { BookQuotesListState } from "../model/book-quotes-list-state";

import { makeQuote, makeQuoteBookCover } from "../model/quotes.fixtures";
import { BookQuotesList } from "./book-quotes-list";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>,
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }),
}));

const COPY = {
  addQuote: "Додати цитату",
  clearAll: messages.common.filters.clearAll,
  clearSearch: "Очистити пошук",
  emptyBook: "У цій книзі ще немає цитат",
  emptyCombined: messages.quotes.noResults.title,
  emptyFilters: "За цим фільтром цитат немає",
  emptySearch: messages.common.contentState.search.title,
  error: "Не вдалося завантажити цитати",
  loading: "Завантаження цитат...",
  openBooks: "Перейти до книг",
  retry: "Повторити",
} as const;

const QUOTES = [
  makeQuote({
    book: { ...makeQuote().book, cover: makeQuoteBookCover() },
    id: "quote-1",
    text: "Страх — убивця розуму.",
  }),
  makeQuote({ id: "quote-2", text: "Спайс мусить текти." }),
];

async function findEmptyState(title: string): Promise<HTMLElement> {
  const container = (await screen.findByRole("heading", { name: title })).parentElement;
  if (container === null) throw new Error(`no empty state for ${title}`);
  return container;
}

function readyState(
  overrides: Partial<Extract<BookQuotesListState, { kind: "ready" }>> = {},
): BookQuotesListState {
  return {
    allShown: false,
    canLoadMore: false,
    isRefreshing: false,
    kind: "ready",
    nextPage: "none",
    quotes: QUOTES,
    ...overrides,
  };
}

function renderList(state: BookQuotesListState) {
  const actions = {
    onAddQuote: vi.fn(),
    onClearAll: vi.fn(),
    onClearSearch: vi.fn(),
    onLoadMore: vi.fn(),
    onRetry: vi.fn(),
    retryButtonRef: null,
  };
  renderWithProviders(<BookQuotesList state={state} {...actions} />);
  return actions;
}

describe("BookQuotesList ready", () => {
  it("lays the quotes out in one column, each item tagged with its quote id", () => {
    renderList(readyState());

    const list = screen.getByRole("list");
    const items = within(list).getAllByRole("listitem");

    expect(list.className).not.toMatch(/grid-cols-2/);
    expect(items.map((item) => item.getAttribute("data-quote-id"))).toEqual(["quote-1", "quote-2"]);
  });

  it("renders the embedded card without the book title, author or cover", () => {
    renderList(readyState());

    expect(screen.getByText("Страх — убивця розуму.")).toBeInTheDocument();
    expect(screen.queryByText("Дюна")).not.toBeInTheDocument();
    expect(screen.queryByText("Френк Герберт")).not.toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(document.querySelector("img")).toBeNull();
  });

  it("says when every quote of a list longer than one page is shown", () => {
    renderList(readyState({ allShown: true }));

    expect(screen.getByText("Усі цитати показано")).toBeInTheDocument();
  });

  it("says nothing about the end when the quotes fit one page", () => {
    renderList(readyState());

    expect(screen.queryByText("Усі цитати показано")).not.toBeInTheDocument();
  });

  it("dims the previous quotes and keeps them out of reach while new criteria load", () => {
    renderList(readyState({ isRefreshing: true }));

    const region = screen.getByRole("list").parentElement;
    expect(region).toHaveAttribute("aria-busy", "true");
    expect(region).toHaveClass("opacity-60");
    expect(region).toHaveAttribute("inert");
  });

  it("leaves the quotes bright and reachable when nothing is loading", () => {
    renderList(readyState());

    const region = screen.getByRole("list").parentElement;
    expect(region).toHaveAttribute("aria-busy", "false");
    expect(region).not.toHaveClass("opacity-60");
    expect(region).not.toHaveAttribute("inert");
  });

  it("keeps the loaded cards and retries only the next page after it fails", async () => {
    const { onLoadMore } = renderList(readyState({ nextPage: "error" }));

    expect(screen.getByRole("alert")).toHaveTextContent("Не вдалося завантажити ще цитати");
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByRole("button", { name: COPY.retry })).not.toHaveFocus();

    await userEvent.click(screen.getByRole("button", { name: COPY.retry }));

    expect(onLoadMore).toHaveBeenCalledOnce();
  });
});

describe("BookQuotesList states", () => {
  it("shows its own skeleton while loading", () => {
    renderList({ kind: "loading" });

    expect(screen.getByRole("group", { name: COPY.loading })).toHaveAttribute("aria-busy", "true");
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("offers to add the first quote when the book has none, never to open the books", async () => {
    const { onAddQuote } = renderList({ kind: "empty", reason: "book" });

    const empty = await findEmptyState(COPY.emptyBook);
    expect(screen.queryByRole("button", { name: COPY.openBooks })).not.toBeInTheDocument();

    await userEvent.click(within(empty).getByRole("button", { name: COPY.addQuote }));

    expect(onAddQuote).toHaveBeenCalledOnce();
  });

  it("clears the search when the search finds nothing", async () => {
    const view = renderList({ kind: "empty", reason: "search" });

    const empty = await findEmptyState(COPY.emptySearch);
    await userEvent.click(within(empty).getByRole("button", { name: COPY.clearSearch }));

    expect(view.onClearSearch).toHaveBeenCalledOnce();
    expect(view.onClearAll).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: COPY.openBooks })).not.toBeInTheDocument();
  });

  it("clears the search and the filter together when both together match nothing", async () => {
    const view = renderList({ kind: "empty", reason: "combined" });

    const empty = await findEmptyState(COPY.emptyCombined);
    await userEvent.click(within(empty).getByRole("button", { name: COPY.clearAll }));

    expect(view.onClearAll).toHaveBeenCalledOnce();
    expect(view.onClearSearch).not.toHaveBeenCalled();
    expect(within(empty).queryByRole("button", { name: COPY.clearSearch })).not.toBeInTheDocument();
  });

  it("clears everything when the filter matches nothing", async () => {
    const view = renderList({ kind: "empty", reason: "filters" });

    const empty = await findEmptyState(COPY.emptyFilters);
    expect(within(empty).queryByRole("button", { name: COPY.addQuote })).not.toBeInTheDocument();
    await userEvent.click(within(empty).getByRole("button", { name: COPY.clearAll }));

    expect(view.onClearAll).toHaveBeenCalledOnce();
    expect(view.onClearSearch).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: COPY.openBooks })).not.toBeInTheDocument();
  });

  it("retries the first page after it fails", async () => {
    const { onRetry } = renderList({ kind: "error" });

    expect(screen.getByRole("alert")).toHaveTextContent(COPY.error);
    await userEvent.click(screen.getByRole("button", { name: COPY.retry }));

    expect(onRetry).toHaveBeenCalledOnce();
  });
});
