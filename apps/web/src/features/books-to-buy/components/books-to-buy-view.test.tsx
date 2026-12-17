import "@testing-library/jest-dom/vitest";

import type { WishlistBookView, WishlistSummaryView } from "@app/shared";
import type { OnUrlUpdateFunction } from "nuqs/adapters/testing";
import type { ReactNode } from "react";

import { createTranslator } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DETAILS_GENRES_FIXTURE } from "@/features/books/components/book-details.fixtures";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import { wishlistKeys } from "../api/wishlist-keys";
import {
  makeStoreLink,
  makeWishlistBook,
  makeWishlistSummary,
} from "../model/books-to-buy.fixtures";
import { BooksToBuyView } from "./books-to-buy-view";

const { routerPush } = vi.hoisted(() => ({ routerPush: vi.fn() }));

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ push: routerPush, replace: vi.fn() }),
}));

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }),
}));

const fetchMock = vi.fn();

const COPY = {
  refetchError: messages.common.refetchError,
  retry: messages.common.retry,
  searchLabel: messages.booksToBuy.toolbar.searchLabel,
  updating: messages.common.collection.results.updating,
};

const FILTERS = messages.common.filters;

const COLLECTION = messages.common.collection;

const CONTENT_STATE = messages.common.contentState;

const BEST_OFFERS_TITLE = messages.booksToBuy.sidebar.bestOffers.title;

const translateResults = createTranslator({
  locale: "uk",
  messages,
  namespace: "booksToBuy.results",
});

const LIBRARY_CHIPS = messages.books.library.activeFilters;

const CHIP_IDS = {
  author: "7c1e5a2b-3d4f-4a6b-8c9d-0e1f2a3b4c5d",
  publisher: "9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a",
  tag: "3a4b5c6d-7e8f-4a9b-8c0d-1e2f3a4b5c6d",
} as const;

let libraryTotal: number;
let respondToBookFacets: () => Promise<Response>;
let respondToOverview: () => Promise<Response>;
let respondToWishlist: (url: string) => Promise<Response>;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function overviewOf(total: number) {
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

function renderWishlist(searchParams = "", onUrlUpdate?: OnUrlUpdateFunction) {
  return renderWithProviders(
    <NuqsTestingAdapter hasMemory onUrlUpdate={onUrlUpdate} searchParams={searchParams}>
      <BooksToBuyView />
    </NuqsTestingAdapter>,
  );
}

function wishlistCallCount() {
  return fetchMock.mock.calls.filter(([url]) => {
    const value = String(url);
    return value.includes("/api/books/wishlist") && !value.includes("/facets");
  }).length;
}

function wishlistOf(books: WishlistBookView[], summary?: Partial<WishlistSummaryView>) {
  return {
    books,
    summary: makeWishlistSummary({ booksCount: books.length, ...summary }),
    totalBooksCount: books.length,
  };
}

beforeEach(() => {
  libraryTotal = 3;
  respondToBookFacets = () => Promise.resolve(jsonResponse({ authors: [], genres: [] }));
  respondToOverview = () => Promise.resolve(jsonResponse(overviewOf(libraryTotal)));
  respondToWishlist = () => Promise.resolve(jsonResponse(wishlistOf([makeWishlistBook()])));
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? "GET").toUpperCase();
    if (url.includes("/api/genres")) return Promise.resolve(jsonResponse(DETAILS_GENRES_FIXTURE));
    if (url.includes("/api/books/wishlist/facets")) {
      return Promise.resolve(jsonResponse({ stores: [] }));
    }
    if (url.includes("/api/books/facets?scope=wishlist")) return respondToBookFacets();
    if (url.includes("/api/tags")) {
      return Promise.resolve(
        jsonResponse({ items: [], page: 1, pagesCount: 1, pageSize: 20, totalCount: 0 }),
      );
    }
    if (url.includes("/api/books/wishlist")) return respondToWishlist(url);
    if (url.includes("/api/books/overview")) return respondToOverview();
    if (url.includes("/api/books?")) {
      return Promise.resolve(
        jsonResponse({ items: [], page: 1, pagesCount: 0, pageSize: 24, totalCount: 0 }),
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

describe("BooksToBuyView", () => {
  it("lists the wishlist books once they arrive", async () => {
    respondToWishlist = () =>
      Promise.resolve(
        jsonResponse(
          wishlistOf([
            makeWishlistBook({
              createdAt: "2026-03-01T00:00:00.000Z",
              id: "alpha",
              title: "Альфа",
            }),
            makeWishlistBook({ createdAt: "2026-03-02T00:00:00.000Z", id: "beta", title: "Бета" }),
          ]),
        ),
      );

    renderWishlist();

    expect(await screen.findByRole("heading", { name: "Альфа" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Бета" })).toBeInTheDocument();
  });

  it("switches between grid cards and horizontal list rows", async () => {
    renderWishlist();

    expect(await screen.findByRole("heading", { name: "Останнє бажання" })).toBeInTheDocument();
    expect(document.querySelector("[data-slot=book-card]")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("radio", { name: "Список" }));

    expect(document.querySelector("[data-slot=book-row]")).toBeInTheDocument();
    expect(document.querySelector("[data-slot=book-card]")).not.toBeInTheDocument();
  });

  it("shows a busy skeleton while the wishlist loads", () => {
    respondToWishlist = () => new Promise<Response>(() => {});

    renderWishlist();

    expect(document.querySelector("[aria-busy]")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: FILTERS.trigger })).not.toBeInTheDocument();
  });

  it("announces a failed wishlist load and hides the toolbar and the sidebar while nothing is applied", async () => {
    respondToWishlist = () => Promise.resolve(jsonResponse({ message: "boom" }, 500));

    renderWishlist();

    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText(messages.booksToBuy.error.title)).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: COPY.searchLabel })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: FILTERS.trigger })).not.toBeInTheDocument();
    expect(screen.queryByRole("complementary", { name: "Огляд бажань" })).toBeNull();
  });

  it("keeps the applied search above a failed wishlist load", async () => {
    respondToWishlist = () => Promise.resolve(jsonResponse({ message: "boom" }, 500));

    renderWishlist("?q=dune");
    await screen.findByRole("alert");

    expect(screen.getByRole("textbox", { name: COPY.searchLabel })).toHaveValue("dune");
    expect(screen.getByRole("button", { name: FILTERS.trigger })).toBeInTheDocument();
  });

  it("refetches the wishlist when the reader retries", async () => {
    respondToWishlist = () => Promise.resolve(jsonResponse({ message: "boom" }, 500));

    renderWishlist();

    const alert = await screen.findByRole("alert");
    const callsBeforeRetry = wishlistCallCount();
    await userEvent.click(within(alert).getByRole("button", { name: "Спробувати ще раз" }));

    await waitFor(() => expect(wishlistCallCount()).toBeGreaterThan(callsBeforeRetry));
  });

  it("invites the reader to add a book when the wishlist is empty", async () => {
    respondToWishlist = () => Promise.resolve(jsonResponse(wishlistOf([])));

    renderWishlist();

    expect(await screen.findByText(messages.booksToBuy.empty.title)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: FILTERS.trigger })).not.toBeInTheDocument();
  });

  it("keeps one add-book action on an empty wishlist and opens the create form with the wishlist status", async () => {
    respondToWishlist = () => Promise.resolve(jsonResponse(wishlistOf([])));
    renderWishlist();
    await screen.findByText(messages.booksToBuy.empty.title);

    const addButtons = screen.getAllByRole("button", { name: messages.booksToBuy.empty.cta });
    expect(addButtons).toHaveLength(1);
    expect(addButtons[0]?.closest("header")).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: messages.booksToBuy.empty.cta }));

    expect(routerPush.mock.calls).toEqual([["/books/new?ownershipStatus=want_to_buy"]]);
  });

  it("keeps the header add-book action while the wishlist is still loading", () => {
    respondToWishlist = () => new Promise<Response>(() => {});

    renderWishlist();

    expect(screen.getByRole("button", { name: messages.booksToBuy.addBook })).toBeInTheDocument();
  });

  it("leads an empty wishlist to the library when the account has books", async () => {
    respondToWishlist = () => Promise.resolve(jsonResponse(wishlistOf([])));
    renderWishlist();

    await userEvent.click(
      await screen.findByRole("button", { name: messages.booksToBuy.empty.secondary }),
    );

    expect(routerPush).toHaveBeenCalledWith("/books");
  });

  it("drops the library path from an empty wishlist when the account has no books", async () => {
    libraryTotal = 0;
    respondToWishlist = () => Promise.resolve(jsonResponse(wishlistOf([])));
    renderWishlist();

    await screen.findByText(messages.booksToBuy.empty.title);

    expect(
      screen.queryByRole("button", { name: messages.booksToBuy.empty.secondary }),
    ).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: messages.booksToBuy.empty.cta })).toHaveLength(1);
  });

  it("shows the error state instead of the empty invitation when the library check fails", async () => {
    respondToOverview = () => Promise.resolve(jsonResponse({ message: "boom" }, 500));
    respondToWishlist = () => Promise.resolve(jsonResponse(wishlistOf([])));
    renderWishlist();

    const alert = await screen.findByRole("alert");

    expect(within(alert).getByText(messages.booksToBuy.error.title)).toBeInTheDocument();
    expect(
      within(alert).getByRole("button", { name: messages.booksToBuy.error.retry }),
    ).toBeInTheDocument();
    expect(screen.queryByText(messages.booksToBuy.empty.title)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: messages.booksToBuy.addBook })).toBeInTheDocument();
  });

  it("asks for the library again from the failed check and shows the empty invitation once it answers", async () => {
    let overviewRequests = 0;
    respondToOverview = () => {
      overviewRequests += 1;
      return Promise.resolve(
        overviewRequests === 1
          ? jsonResponse({ message: "boom" }, 500)
          : jsonResponse(overviewOf(0)),
      );
    };
    respondToWishlist = () => Promise.resolve(jsonResponse(wishlistOf([])));
    renderWishlist();

    const alert = await screen.findByRole("alert");
    await userEvent.click(
      within(alert).getByRole("button", { name: messages.booksToBuy.error.retry }),
    );

    expect(await screen.findByText(messages.booksToBuy.empty.title)).toBeInTheDocument();
    expect(overviewRequests).toBe(2);
  });

  it("shows the wishlist overview alongside a loaded wishlist", async () => {
    renderWishlist();

    expect(await screen.findByRole("complementary", { name: "Огляд бажань" })).toBeInTheDocument();
  });

  it("sums up the wishlist in four cards above the list", async () => {
    respondToWishlist = () =>
      Promise.resolve(
        jsonResponse(
          wishlistOf([makeWishlistBook()], {
            booksCount: 33,
            counts: {
              addedLast30Days: 5,
              missingFromSeries: { booksCount: 4, seriesCount: 2 },
              nextInSeries: { booksCount: 7, seriesCount: 3 },
              waitingOverSixMonths: 9,
            },
          }),
        ),
      );

    renderWishlist();

    const total = await screen.findByText("Усього в списку");
    expect(total.closest("[data-slot=stat-card]")).toHaveTextContent("33книги");
    expect(total.closest("[data-slot=stat-card]")).toHaveTextContent("+5 за останні 30 днів");

    const missing = screen.getByText("Пропущені в серіях");
    expect(missing.closest("[data-slot=stat-card]")).toHaveTextContent("4книги");
    expect(missing.closest("[data-slot=stat-card]")).toHaveTextContent(
      "Закривають пропуски у 2 серіях",
    );

    const next = screen.getByText("Наступні в серіях");
    expect(next.closest("[data-slot=stat-card]")).toHaveTextContent("7книг");
    expect(next.closest("[data-slot=stat-card]")).toHaveTextContent("Продовжують 3 серії");

    const waiting = screen.getByText("Давно чекають");
    expect(waiting.closest("[data-slot=stat-card]")).toHaveTextContent("9книг");
    expect(waiting.closest("[data-slot=stat-card]")).toHaveTextContent("Понад 6 місяців у списку");
  });

  it("repeats the same four stats on the narrow tiles the desktop cards show", async () => {
    renderWishlist();

    await screen.findByText("Усього в списку");

    for (const tile of ["Книги", "Пропущені", "Наступні", "Давно"]) {
      expect(screen.getByText(tile)).toBeInTheDocument();
    }
  });

  it("tells a filtered-out wishlist apart from an empty one", async () => {
    respondToWishlist = () =>
      Promise.resolve(jsonResponse({ ...wishlistOf([]), totalBooksCount: 1 }));

    renderWishlist("?link=without_links");

    expect(
      await screen.findByRole("heading", { name: CONTENT_STATE.filters.title }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/^Показано 0 з /)).not.toBeInTheDocument();
    expect(screen.queryByText(messages.booksToBuy.empty.title)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: messages.booksToBuy.addBook })).toBeInTheDocument();
  });

  it("drops every filter from the url when the reader clears a filtered-out list", async () => {
    respondToWishlist = () =>
      Promise.resolve(jsonResponse({ ...wishlistOf([]), totalBooksCount: 1 }));
    const events: string[] = [];

    renderWishlist("?link=without_links", (event) => {
      events.push(event.queryString);
    });

    const results = screen.getByRole("region", { name: messages.booksToBuy.listLabel });
    await userEvent.click(
      await within(results).findByRole("button", { name: CONTENT_STATE.resetFilters }),
    );

    await waitFor(() => expect(events.at(-1)).toBe(""));
  });

  it("hands the chosen sort to the endpoint", async () => {
    respondToWishlist = () => Promise.resolve(jsonResponse(wishlistOf([makeWishlistBook()])));

    renderWishlist("?sort=price_asc");

    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([url]) => String(url).includes("sort=price_asc"))).toBe(
        true,
      ),
    );
  });

  it("keeps a filter chip for every applied filter", async () => {
    respondToWishlist = () => Promise.resolve(jsonResponse(wishlistOf([makeWishlistBook()])));

    renderWishlist("?link=has_price&currency=USD");

    const chips = await screen.findByRole("group", { name: "Активні фільтри" });
    expect(within(chips).getByText("З ціною")).toBeInTheDocument();
    expect(within(chips).getByText("USD")).toBeInTheDocument();
  });

  it("sends link filters to the wishlist endpoint", async () => {
    respondToWishlist = () =>
      Promise.resolve(
        jsonResponse(
          wishlistOf([
            makeWishlistBook({
              id: "linked",
              storeLinks: [makeStoreLink({ id: "link-1" })],
              title: "З посиланням",
            }),
            makeWishlistBook({ id: "bare", storeLinks: [], title: "Без посилання" }),
          ]),
        ),
      );

    renderWishlist();

    await userEvent.click(await screen.findByRole("button", { name: "Фільтри" }));
    const linkSection = screen.getByRole("group", { name: "Посилання та ціни" });
    await userEvent.click(within(linkSection).getByRole("radio", { name: "Є посилання" }));
    await userEvent.click(screen.getByRole("button", { name: FILTERS.apply }));

    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([url]) => String(url).includes("link=has_links"))).toBe(
        true,
      ),
    );
  });

  it("keeps the search field and the previous rows marked busy while a new search loads", async () => {
    let releaseSearch: (response: Response) => void = () => undefined;
    const searchResponse = new Promise<Response>((resolve) => {
      releaseSearch = resolve;
    });
    const staleWishlist = wishlistOf([makeWishlistBook({ id: "alpha", title: "Альфа" })]);
    respondToWishlist = (url) =>
      url.includes("q=dune") ? searchResponse : Promise.resolve(jsonResponse(staleWishlist));

    renderWishlist();
    await screen.findByRole("heading", { name: "Альфа" });

    await userEvent.type(screen.getByRole("textbox", { name: COPY.searchLabel }), "dune");
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([url]) => String(url).includes("q=dune"))).toBe(true),
    );

    const refreshing = await screen.findByRole("generic", { busy: true });
    expect(within(refreshing).getByRole("heading", { name: "Альфа" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: COPY.searchLabel })).toHaveValue("dune");

    releaseSearch(jsonResponse(wishlistOf([makeWishlistBook({ id: "dune", title: "Дюна" })])));

    expect(await screen.findByRole("heading", { name: "Дюна" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Альфа" })).not.toBeInTheDocument();
    expect(screen.queryByRole("generic", { busy: true })).not.toBeInTheDocument();
  });

  it("swaps an empty search for a busy skeleton and the updating status while another search loads", async () => {
    respondToWishlist = (url) =>
      url.includes("q=dune")
        ? new Promise<Response>(() => undefined)
        : Promise.resolve(jsonResponse({ ...wishlistOf([]), totalBooksCount: 1 }));

    renderWishlist("?q=zzz");
    expect(
      await screen.findByRole("heading", { name: CONTENT_STATE.search.title }),
    ).toBeInTheDocument();
    expect(screen.queryByText(COPY.updating)).not.toBeInTheDocument();

    const search = screen.getByRole("textbox", { name: COPY.searchLabel });
    await userEvent.clear(search);
    await userEvent.type(search, "dune");
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([url]) => String(url).includes("q=dune"))).toBe(true),
    );

    expect(await screen.findByText(COPY.updating)).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: CONTENT_STATE.search.title }),
    ).not.toBeInTheDocument();
    const results = screen.getByRole("region", { name: messages.booksToBuy.listLabel });
    expect(results.querySelector("[aria-busy]")).toBeInTheDocument();
    expect(screen.queryByText("Усього в списку")).not.toBeInTheDocument();
    const sidebar = screen.getByRole("complementary", { name: "Огляд бажань" });
    expect(within(sidebar).queryByText(BEST_OFFERS_TITLE)).not.toBeInTheDocument();
  });

  it("drops the search-scoped summary and best offers but keeps the sidebar while a search finds nothing", async () => {
    respondToWishlist = () =>
      Promise.resolve(jsonResponse({ ...wishlistOf([]), totalBooksCount: 2 }));

    renderWishlist("?q=zzz");

    expect(
      await screen.findByRole("heading", { name: CONTENT_STATE.search.title }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Усього в списку")).not.toBeInTheDocument();
    const sidebar = screen.getByRole("complementary", { name: "Огляд бажань" });
    expect(within(sidebar).queryByText(BEST_OFFERS_TITLE)).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: COPY.searchLabel })).toHaveValue("zzz");
  });

  it("keeps the search-scoped summary and best offers while a search finds books", async () => {
    renderWishlist("?q=бажання");

    expect(await screen.findByText("Усього в списку")).toBeInTheDocument();
    const sidebar = screen.getByRole("complementary", { name: "Огляд бажань" });
    expect(within(sidebar).getByText(BEST_OFFERS_TITLE)).toBeInTheDocument();
  });

  it("invites the first purchase under a search when the wishlist itself is empty", async () => {
    respondToWishlist = () => Promise.resolve(jsonResponse(wishlistOf([])));

    renderWishlist("?q=dune");

    expect(await screen.findByText(messages.booksToBuy.empty.title)).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: CONTENT_STATE.search.title }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: COPY.searchLabel })).toHaveValue("dune");
    expect(screen.getAllByRole("button", { name: messages.booksToBuy.empty.cta })).toHaveLength(1);
  });

  it("keeps the rows and the search field when a background refresh fails", async () => {
    const { queryClient } = renderWishlist();
    await screen.findByRole("heading", { name: "Останнє бажання" });
    respondToWishlist = () => Promise.resolve(jsonResponse({ message: "boom" }, 500));

    await act(() => queryClient.invalidateQueries({ queryKey: wishlistKeys.root }));

    expect(await screen.findByText(COPY.refetchError)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Останнє бажання" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: COPY.searchLabel })).toBeInTheDocument();
  });

  it("requests the wishlist again from the refresh error banner", async () => {
    const { queryClient } = renderWishlist();
    await screen.findByRole("heading", { name: "Останнє бажання" });
    respondToWishlist = () => Promise.resolve(jsonResponse({ message: "boom" }, 500));
    await act(() => queryClient.invalidateQueries({ queryKey: wishlistKeys.root }));
    await screen.findByText(COPY.refetchError);

    const callsBeforeRetry = wishlistCallCount();
    await userEvent.click(screen.getByRole("button", { name: COPY.retry }));

    await waitFor(() => expect(wishlistCallCount()).toBeGreaterThan(callsBeforeRetry));
  });
});

describe("BooksToBuyView filter chip names", () => {
  const authorChip = (name: string) => LIBRARY_CHIPS.author.replace("{name}", name);

  async function activeChips() {
    return screen.findByRole("group", { name: FILTERS.activeLabel });
  }

  it("names the author from the wishlist book facets", async () => {
    respondToBookFacets = () =>
      Promise.resolve(
        jsonResponse({
          authors: [{ count: 2, id: CHIP_IDS.author, name: "Ліна Костенко" }],
          genres: [],
        }),
      );

    renderWishlist(`?author=${CHIP_IDS.author}`);

    expect(
      await within(await activeChips()).findByText(authorChip("Ліна Костенко")),
    ).toBeInTheDocument();
  });

  it("shows the author chip as loading while the book facets are on the way", async () => {
    respondToBookFacets = () => new Promise<Response>(() => undefined);

    renderWishlist(`?author=${CHIP_IDS.author}`);

    const chips = within(await activeChips());
    expect(chips.getByText(authorChip(messages.common.loading))).toBeInTheDocument();
    expect(screen.queryByText(new RegExp(CHIP_IDS.author))).not.toBeInTheDocument();
  });

  it("calls the author unavailable, never by its id, when the book facets fail", async () => {
    respondToBookFacets = () => Promise.resolve(jsonResponse({ message: "boom" }, 500));

    renderWishlist(`?author=${CHIP_IDS.author}`);

    const chips = within(await activeChips());
    expect(await chips.findByText(authorChip(FILTERS.unavailable.author))).toBeInTheDocument();
    expect(screen.queryByText(new RegExp(CHIP_IDS.author))).not.toBeInTheDocument();
  });

  it("calls a genre the catalog does not know unavailable, never by its key", async () => {
    renderWishlist("?genre=unknown_key");

    const chips = within(await activeChips());
    expect(await chips.findByText(FILTERS.unavailable.genre)).toBeInTheDocument();
    expect(screen.queryByText(/unknown_key/)).not.toBeInTheDocument();
  });

  it("calls a tag the tag lookup does not return unavailable", async () => {
    renderWishlist(`?tag=${CHIP_IDS.tag}`);

    const chips = within(await activeChips());
    expect(await chips.findByText(FILTERS.unavailable.tag)).toBeInTheDocument();
    expect(screen.queryByText(new RegExp(CHIP_IDS.tag))).not.toBeInTheDocument();
  });

  it("calls a publisher with no known name unavailable", async () => {
    renderWishlist(`?publisher=${CHIP_IDS.publisher}`);

    const chips = within(await activeChips());
    expect(
      chips.getByText(LIBRARY_CHIPS.publisher.replace("{name}", FILTERS.unavailable.publisher)),
    ).toBeInTheDocument();
    expect(screen.queryByText(new RegExp(CHIP_IDS.publisher))).not.toBeInTheDocument();
  });
});

describe("BooksToBuyView filter panel", () => {
  const PRICE_SECTION = messages.booksToBuy.filters.sections.price;
  const CURRENCY_LABEL = messages.booksToBuy.filters.currencyLabel;
  const UAH_CHIP_REMOVAL = FILTERS.removeFilter.replace(
    "{label}",
    LIBRARY_CHIPS.groupValue.replace("{group}", CURRENCY_LABEL).replace("{value}", "UAH"),
  );

  function priceBounds(panel: HTMLElement) {
    const priceSection = within(panel).getByRole("group", { name: PRICE_SECTION });
    const [from, to] = within(priceSection).getAllByRole("textbox");
    if (from === undefined || to === undefined) throw new Error("the price range has no inputs");
    return { from, to };
  }

  async function openPanel() {
    await userEvent.click(
      await screen.findByRole("button", { name: new RegExp(`^${FILTERS.trigger}`) }),
    );
    return screen.findByRole("dialog", { name: FILTERS.title });
  }

  it("opens the more section on an inverted year range, shows why and blocks Apply", async () => {
    renderWishlist("?yearMin=2020&yearMax=2000");

    const panel = within(await openPanel());

    expect(panel.getByText(FILTERS.rangeError)).toBeVisible();
    expect(panel.getByRole("button", { name: FILTERS.apply })).toBeDisabled();
  });

  it("opens the more section on an inverted pages range, shows why and blocks Apply", async () => {
    renderWishlist("?pagesMin=500&pagesMax=100");

    const panel = within(await openPanel());

    expect(panel.getByText(FILTERS.rangeError)).toBeVisible();
    expect(panel.getByRole("button", { name: FILTERS.apply })).toBeDisabled();
  });

  it("blocks Apply on an inverted price with exactly one currency", async () => {
    renderWishlist("?currency=UAH&priceMin=500&priceMax=100");

    const panel = within(await openPanel());

    expect(panel.getByText(FILTERS.rangeError)).toBeVisible();
    expect(panel.getByRole("button", { name: FILTERS.apply })).toBeDisabled();
  });

  it("leaves a locked price unchecked while two currencies are chosen", async () => {
    renderWishlist("?currency=UAH,USD&priceMin=500&priceMax=100");

    const dialog = await openPanel();
    const panel = within(dialog);

    expect(priceBounds(dialog).from).toBeDisabled();
    expect(panel.queryByText(FILTERS.rangeError)).not.toBeInTheDocument();
    expect(panel.getByRole("button", { name: FILTERS.apply })).toBeEnabled();
  });

  it("writes the typed price range to the URL on Apply", async () => {
    const onUrlUpdate = vi.fn<OnUrlUpdateFunction>();
    renderWishlist("?currency=UAH", onUrlUpdate);
    const dialog = await openPanel();

    await userEvent.type(priceBounds(dialog).from, "100");
    await userEvent.type(priceBounds(dialog).to, "500");
    await userEvent.click(within(dialog).getByRole("button", { name: FILTERS.apply }));

    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalledTimes(1));
    const url = onUrlUpdate.mock.lastCall?.[0].searchParams;
    expect(url?.get("priceMin")).toBe("100");
    expect(url?.get("priceMax")).toBe("500");
    expect(url?.get("currency")).toBe("UAH");
  });

  it("clears the price together with the removed currency chip in one URL update", async () => {
    const onUrlUpdate = vi.fn<OnUrlUpdateFunction>();
    renderWishlist("?currency=UAH&priceMin=500&priceMax=1000", onUrlUpdate);
    const chips = within(await screen.findByRole("group", { name: FILTERS.activeLabel }));

    await userEvent.click(await chips.findByRole("button", { name: UAH_CHIP_REMOVAL }));

    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalledTimes(1));
    const url = onUrlUpdate.mock.lastCall?.[0].searchParams;
    expect(url?.has("currency")).toBe(false);
    expect(url?.has("priceMin")).toBe(false);
    expect(url?.has("priceMax")).toBe(false);
  });

  it("drops the old range when the draft switches to another currency", async () => {
    const onUrlUpdate = vi.fn<OnUrlUpdateFunction>();
    renderWishlist("?currency=UAH&priceMin=500&priceMax=1000", onUrlUpdate);
    const dialog = await openPanel();
    const currencies = within(within(dialog).getByRole("toolbar", { name: CURRENCY_LABEL }));

    await userEvent.click(currencies.getByRole("button", { name: "UAH" }));
    await userEvent.click(currencies.getByRole("button", { name: "EUR" }));

    const { from, to } = priceBounds(dialog);
    expect(from).toHaveValue("");
    expect(to).toHaveValue("");
    expect(from).toBeEnabled();
    expect(to).toBeEnabled();
    expect(onUrlUpdate).not.toHaveBeenCalled();

    await userEvent.click(within(dialog).getByRole("button", { name: FILTERS.apply }));

    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalledTimes(1));
    const url = onUrlUpdate.mock.lastCall?.[0].searchParams;
    expect(url?.get("currency")).toBe("EUR");
    expect(url?.has("priceMin")).toBe(false);
    expect(url?.has("priceMax")).toBe(false);
  });
});

describe("BooksToBuyView collection controls", () => {
  it("lays the loading toolbar out from the real wishlist controls, without quick-filter chips", () => {
    respondToWishlist = () => new Promise<Response>(() => {});

    renderWishlist();

    const elements = screen.getAllByRole("generic");
    const slots = elements.flatMap((node) => node.getAttribute("data-toolbar-slot") ?? []);
    expect(slots).toEqual(["search", "sort", "filters", "view", "results"]);
  });

  it("measures an unfiltered wishlist against the wishlist total in the results line", async () => {
    respondToWishlist = () =>
      Promise.resolve(
        jsonResponse({
          ...wishlistOf([
            makeWishlistBook({ id: "alpha", title: "Альфа" }),
            makeWishlistBook({ id: "beta", title: "Бета" }),
          ]),
          totalBooksCount: 3,
        }),
      );

    renderWishlist();

    expect(
      await screen.findByText(translateResults("partial", { loaded: 2, total: 3 })),
    ).toBeInTheDocument();
  });

  it("counts only the books the filters keep in the results line", async () => {
    respondToWishlist = () =>
      Promise.resolve(jsonResponse({ ...wishlistOf([makeWishlistBook()]), totalBooksCount: 3 }));

    renderWishlist("?link=has_price");

    expect(await screen.findByText(translateResults("found", { count: 1 }))).toBeInTheDocument();
  });

  it("keeps the search in the field and out of the filter chips", async () => {
    renderWishlist("?q=dune&link=has_price");

    const chips = await screen.findByRole("group", { name: FILTERS.activeLabel });
    expect(within(chips).getByText(messages.booksToBuy.linkFilter.has_price)).toBeInTheDocument();
    expect(within(chips).queryByText(/dune/)).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: COPY.searchLabel })).toHaveValue("dune");
  });

  it("searches the wishlist from a single typed character", async () => {
    const searchedQueries = () =>
      fetchMock.mock.calls
        .map(([input]) => new URL(String(input), "http://localhost"))
        .filter((url) => url.pathname === "/api/books/wishlist")
        .map((url) => url.searchParams.get("q"));
    renderWishlist();
    const search = await screen.findByRole("textbox", { name: COPY.searchLabel });

    await userEvent.type(search, "x");

    await waitFor(() => expect(searchedQueries()).toContain("x"));
  });

  it("returns to the oldest-first order from the sort reset", async () => {
    const lastWishlistSort = () =>
      fetchMock.mock.calls
        .map(([input]) => new URL(String(input), "http://localhost"))
        .filter((url) => url.pathname === "/api/books/wishlist")
        .at(-1)
        ?.searchParams.get("sort");
    renderWishlist("?sort=price_asc");
    await screen.findByRole("heading", { name: "Останнє бажання" });
    expect(lastWishlistSort()).toBe("price_asc");

    await userEvent.click(screen.getByRole("button", { name: COLLECTION.sort.reset }));

    await waitFor(() => expect(lastWishlistSort()).toBe("added_asc"));
    expect(screen.getByRole("combobox", { name: COLLECTION.sort.label })).toHaveTextContent(
      messages.booksToBuy.sort.added_asc,
    );
    expect(screen.queryByRole("button", { name: COLLECTION.sort.reset })).not.toBeInTheDocument();
  });
});
