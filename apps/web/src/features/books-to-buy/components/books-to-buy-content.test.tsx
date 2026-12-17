import "@testing-library/jest-dom/vitest";

import type { ReactNode } from "react";

import { describe, expect, it, vi } from "vitest";

import type { ContentActivity, EmptyReason, ResolvedContentState } from "@/lib/content-state";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import { makeWishlistBook } from "../model/books-to-buy.fixtures";
import { BooksToBuyContent } from "./books-to-buy-content";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

const emptyTitle = messages.booksToBuy.empty.title;
const contentState = messages.common.contentState;
const clearSearchLabel = messages.common.collection.search.clear;

const IDLE_ACTIVITY: ContentActivity = {
  allShown: false,
  canLoadMore: false,
  pagination: "none",
  paused: false,
  refetchFailed: false,
  update: "idle",
};

const STATES = {
  error: { activity: IDLE_ACTIVITY, base: { kind: "error" } },
  loading: { activity: IDLE_ACTIVITY, base: { kind: "loading", paused: false, reason: "initial" } },
  ready: { activity: IDLE_ACTIVITY, base: { kind: "ready" } },
  updatingCriteria: {
    activity: { ...IDLE_ACTIVITY, update: "updating-criteria" },
    base: { kind: "ready" },
  },
} as const satisfies Record<string, ResolvedContentState>;

type ContentProps = Parameters<typeof BooksToBuyContent>[0];

function emptyBecause(reason: EmptyReason): ResolvedContentState {
  return { activity: IDLE_ACTIVITY, base: { kind: "empty", reason } };
}

function renderContent(overrides: Partial<ContentProps> = {}) {
  const props: ContentProps = {
    books: [makeWishlistBook()],
    libraryPresence: { kind: "ready", total: 3 },
    onAddBook: vi.fn(),
    onClearAll: vi.fn(),
    onClearSearch: vi.fn(),
    onOpenLibrary: vi.fn(),
    onRetry: vi.fn(),
    retryButtonRef: null,
    state: STATES.ready,
    ...overrides,
  };
  return renderWithProviders(<BooksToBuyContent {...props} />);
}

describe("BooksToBuyContent", () => {
  it("lists every wishlist book in the given order", () => {
    renderContent({
      books: [
        makeWishlistBook({ id: "alpha", title: "Альфа" }),
        makeWishlistBook({ id: "beta", title: "Бета" }),
      ],
    });

    const headings = screen.getAllByRole("heading", { level: 3 });
    expect(headings.map((heading) => heading.textContent)).toEqual(["Альфа", "Бета"]);
  });

  it("renders wishlist books as horizontal rows in list view", () => {
    renderContent({ view: "list" });

    expect(document.querySelector("[data-slot=book-row]")).toBeInTheDocument();
    expect(document.querySelector("[data-slot=book-card]")).not.toBeInTheDocument();
    expect(screen.getByText("Клуб Сімейного Дозвілля")).toBeInTheDocument();
  });

  it("marks the previous rows busy while new criteria load", () => {
    renderContent({
      books: [makeWishlistBook({ id: "alpha", title: "Альфа" })],
      state: STATES.updatingCriteria,
    });

    const refreshing = screen.getByRole("generic", { busy: true });
    expect(within(refreshing).getByRole("heading", { name: "Альфа" })).toBeInTheDocument();
  });

  it("shows a busy skeleton while the wishlist is loading", () => {
    renderContent({ books: [], state: STATES.loading });

    expect(document.querySelector("[aria-busy]")).toBeInTheDocument();
    expect(screen.queryByText(emptyTitle)).not.toBeInTheDocument();
  });

  it("announces an error and retries on demand", async () => {
    const onRetry = vi.fn();
    renderContent({ books: [], onRetry, state: STATES.error });

    const alert = screen.getByRole("alert");
    expect(within(alert).getByText(messages.booksToBuy.error.title)).toBeInTheDocument();

    await userEvent.click(
      within(alert).getByRole("button", { name: messages.booksToBuy.error.retry }),
    );

    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("invites the reader to add a first book when the wishlist is empty", async () => {
    const onAddBook = vi.fn();
    renderContent({
      books: [],
      libraryPresence: { kind: "ready", total: 0 },
      onAddBook,
      state: emptyBecause("initial"),
    });

    expect(screen.getByText(emptyTitle)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: messages.booksToBuy.empty.cta }));

    expect(onAddBook).toHaveBeenCalledOnce();
  });

  it("offers the library from the empty wishlist state", async () => {
    const onOpenLibrary = vi.fn();
    renderContent({
      books: [],
      libraryPresence: { kind: "ready", total: 3 },
      onOpenLibrary,
      state: emptyBecause("initial"),
    });

    await userEvent.click(
      screen.getByRole("button", { name: messages.booksToBuy.empty.secondary }),
    );

    expect(onOpenLibrary).toHaveBeenCalledOnce();
  });

  it("drops the library path from the empty wishlist when the account has no books", () => {
    renderContent({
      books: [],
      libraryPresence: { kind: "ready", total: 0 },
      state: emptyBecause("initial"),
    });

    expect(screen.getByText(emptyTitle)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: messages.booksToBuy.empty.secondary }),
    ).not.toBeInTheDocument();
  });

  it("holds the empty wishlist invitation until the library check answers", () => {
    renderContent({
      books: [],
      libraryPresence: { kind: "pending" },
      state: emptyBecause("initial"),
    });

    expect(screen.queryByText(emptyTitle)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: messages.booksToBuy.empty.cta }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(document.querySelector("[aria-busy]")).toBeInTheDocument();
  });

  it("retries the library check from the empty wishlist when it fails", async () => {
    const retry = vi.fn();
    renderContent({
      books: [],
      libraryPresence: { kind: "error", retry },
      state: emptyBecause("initial"),
    });

    const alert = screen.getByRole("alert");
    await userEvent.click(
      within(alert).getByRole("button", { name: messages.booksToBuy.error.retry }),
    );

    expect(retry).toHaveBeenCalledOnce();
    expect(screen.queryByText(emptyTitle)).not.toBeInTheDocument();
  });

  it("names the filters and resets them when nothing matches the filters", async () => {
    const onClearAll = vi.fn();
    const onClearSearch = vi.fn();
    renderContent({ books: [], onClearAll, onClearSearch, state: emptyBecause("filters") });

    expect(screen.getByText(contentState.filters.title)).toBeInTheDocument();
    expect(screen.queryByText(emptyTitle)).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: contentState.resetFilters }));

    expect(onClearAll).toHaveBeenCalledOnce();
    expect(onClearSearch).not.toHaveBeenCalled();
  });

  it("clears every criterion from a search combined with filters that matches nothing", async () => {
    const onClearAll = vi.fn();
    const onClearSearch = vi.fn();
    renderContent({ books: [], onClearAll, onClearSearch, state: emptyBecause("combined") });

    expect(screen.getByText(messages.booksToBuy.noResults.title)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: clearSearchLabel })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: contentState.clearAllCriteria }));

    expect(onClearAll).toHaveBeenCalledOnce();
    expect(onClearSearch).not.toHaveBeenCalled();
  });

  it("clears only the search when a search alone matches nothing", async () => {
    const onClearAll = vi.fn();
    const onClearSearch = vi.fn();
    renderContent({ books: [], onClearAll, onClearSearch, state: emptyBecause("search") });

    expect(screen.getByText(contentState.search.title)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: clearSearchLabel }));

    expect(onClearSearch).toHaveBeenCalledOnce();
    expect(onClearAll).not.toHaveBeenCalled();
  });
});
