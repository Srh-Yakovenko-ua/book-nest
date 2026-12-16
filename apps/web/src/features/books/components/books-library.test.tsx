import "@testing-library/jest-dom/vitest";

import type { LibraryQuickCounts } from "@app/shared";
import type { ReactNode } from "react";

import { createTranslator } from "next-intl";
import { NuqsTestingAdapter, type OnUrlUpdateFunction } from "nuqs/adapters/testing";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import { makeBookView } from "./book-details.fixtures";
import { BooksLibrary } from "./books-library";

const { routerPush } = vi.hoisted(() => ({ routerPush: vi.fn() }));

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
  usePathname: () => "/books",
  useRouter: () => ({ push: routerPush, replace: vi.fn() }),
}));

const QUICK_AXES = ["status", "owner", "bookType", "isFavorite"] as const;

const library = messages.books.library;
const filterCopy = messages.common.filters;
const ownerOptions = messages.books.ownershipStatus.options;
const collectionResults = messages.common.collection.results;
const translateLibrary = createTranslator({ locale: "uk", messages, namespace: "books.library" });
const translateFilters = createTranslator({ locale: "uk", messages, namespace: "common.filters" });
const FILTER_TRIGGER = new RegExp(`^${filterCopy.trigger}`);
const INVERTED_YEAR_RANGE = "?yearMin=2020&yearMax=2000";
const SEARCH_BOOK = makeBookView({ id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", title: "Дюна" });

const fetchMock = vi.fn();

function booksPage() {
  return { items: [makeBookView()], page: 1, pagesCount: 1, pageSize: 24, totalCount: 1 };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function quickCounts(overrides: Partial<LibraryQuickCounts> = {}): LibraryQuickCounts {
  return {
    all: 7,
    borrowed: 1,
    favorites: 2,
    finished: 3,
    in_transit: 0,
    reading: 4,
    series: 5,
    solo: 2,
    want_to_buy: 0,
    want_to_read: 0,
    ...overrides,
  };
}

const OVERVIEW = {
  recentlyAdded: [],
  summary: {
    borrowed: 11,
    favorites: 12,
    finished: 13,
    inTransit: 14,
    reading: 15,
    series: 16,
    solo: 24,
    total: 40,
    wantToBuy: 17,
    wantToRead: 18,
  },
  topGenres: [],
  topTags: [],
};

function chip(name: string): HTMLElement {
  const match = screen
    .getAllByRole("radio")
    .find((radio) => radio.firstChild?.textContent === name);
  if (match === undefined) throw new Error(`No quick filter chip ${name}`);
  return match;
}

function listRequests(): URL[] {
  return fetchMock.mock.calls
    .map(([input]) => new URL(String(input), "http://localhost"))
    .filter((url) => url.pathname === "/api/books");
}

function mockApi(countsFor: (url: URL) => LibraryQuickCounts = () => quickCounts()) {
  fetchMock.mockImplementation((input: RequestInfo | URL) => {
    const url = new URL(String(input), "http://localhost");
    if (url.pathname === "/api/books/overview") return Promise.resolve(jsonResponse(OVERVIEW));
    if (url.pathname === "/api/books/quick-counts") {
      return Promise.resolve(jsonResponse(countsFor(url)));
    }
    if (url.pathname === "/api/books") {
      return Promise.resolve(jsonResponse(booksPage()));
    }
    return Promise.resolve(jsonResponse([]));
  });
}

function mockFailedFirstLoad(retryReply: () => Promise<Response>) {
  let listRequestCount = 0;
  fetchMock.mockImplementation((input: RequestInfo | URL) => {
    const url = new URL(String(input), "http://localhost");
    if (url.pathname === "/api/books/overview") return Promise.resolve(jsonResponse(OVERVIEW));
    if (url.pathname === "/api/books/quick-counts") {
      return Promise.resolve(jsonResponse(quickCounts()));
    }
    if (url.pathname === "/api/books") {
      listRequestCount += 1;
      if (listRequestCount === 1) return Promise.resolve(jsonResponse({ message: "boom" }, 500));
      return retryReply();
    }
    return Promise.resolve(jsonResponse([]));
  });
}

function mockHeldSearch(): () => void {
  let answerSearch = () => {};
  const searchAnswered = new Promise<void>((resolve) => {
    answerSearch = () => resolve();
  });
  fetchMock.mockImplementation((input: RequestInfo | URL) => {
    const url = new URL(String(input), "http://localhost");
    if (url.pathname === "/api/books/overview") return Promise.resolve(jsonResponse(OVERVIEW));
    if (url.pathname === "/api/books/quick-counts") {
      return Promise.resolve(jsonResponse(quickCounts()));
    }
    if (url.pathname === "/api/books" && url.searchParams.has("q")) {
      return searchAnswered.then(() =>
        jsonResponse({ items: [SEARCH_BOOK], page: 1, pagesCount: 1, pageSize: 24, totalCount: 1 }),
      );
    }
    if (url.pathname === "/api/books") return Promise.resolve(jsonResponse(booksPage()));
    return Promise.resolve(jsonResponse([]));
  });
  return answerSearch;
}

function mockLibraryTotals({
  all,
  my,
  presenceStatus = 200,
}: {
  all: number;
  my: number;
  presenceStatus?: number;
}) {
  fetchMock.mockImplementation((input: RequestInfo | URL) => {
    const url = new URL(String(input), "http://localhost");
    if (url.pathname === "/api/books/overview" && url.searchParams.has("owner")) {
      return Promise.resolve(jsonResponse(overviewWithTotal(my)));
    }
    if (url.pathname === "/api/books/overview") {
      if (presenceStatus !== 200) {
        return Promise.resolve(jsonResponse({ message: "boom" }, presenceStatus));
      }
      return Promise.resolve(jsonResponse(overviewWithTotal(all)));
    }
    if (url.pathname === "/api/books/quick-counts") {
      return Promise.resolve(jsonResponse(quickCounts({ all: 0 })));
    }
    if (url.pathname === "/api/books") {
      return Promise.resolve(
        jsonResponse({ items: [], page: 1, pagesCount: 0, pageSize: 24, totalCount: 0 }),
      );
    }
    return Promise.resolve(jsonResponse([]));
  });
}

async function openFilterSheet(): Promise<HTMLElement> {
  await userEvent.click(await screen.findByRole("button", { name: FILTER_TRIGGER }));
  return screen.findByRole("dialog", { name: filterCopy.title });
}

function overviewWithTotal(total: number) {
  return {
    ...OVERVIEW,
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
  };
}

function pushedUrl(): URL {
  const [href] = routerPush.mock.lastCall ?? [];
  if (typeof href !== "string") throw new Error("nothing was pushed");
  return new URL(href, "http://localhost");
}

function quickCountRequests(): URL[] {
  return fetchMock.mock.calls
    .map(([input]) => new URL(String(input), "http://localhost"))
    .filter((url) => url.pathname === "/api/books/quick-counts");
}

function regionBusyState(element: HTMLElement) {
  return element.closest("[aria-busy]")?.getAttribute("aria-busy");
}

function removeFilterName(label: string): string {
  return filterCopy.removeFilter.replace("{label}", label);
}

function renderLibrary(scope: "all" | "my", searchParams = "", onUrlUpdate?: OnUrlUpdateFunction) {
  return renderWithProviders(
    <NuqsTestingAdapter hasMemory onUrlUpdate={onUrlUpdate} searchParams={searchParams}>
      <BooksLibrary scope={scope} />
    </NuqsTestingAdapter>,
  );
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("BooksLibrary quick filter counts", () => {
  it("shows the chip counts from quick-counts and keeps the summary cards on the overview", async () => {
    mockApi();
    renderLibrary("all");

    await waitFor(() => expect(within(chip("Усі")).getByText("7")).toBeInTheDocument());
    expect(within(chip("Читаю")).getByText("4")).toBeInTheDocument();
    expect(within(chip("У списку бажань")).getByText("0")).toBeInTheDocument();
    expect(chip("У списку бажань")).toBeEnabled();
    expect(screen.getAllByText("40").length).toBeGreaterThan(0);
    expect(screen.getAllByText("15").length).toBeGreaterThan(0);
    expect(quickCountRequests()[0]?.searchParams.get("scope")).toBe("all");
  });

  it("renders chips without numbers until the first counts arrive", async () => {
    mockApi();
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = new URL(String(input), "http://localhost");
      if (url.pathname === "/api/books/quick-counts") return new Promise<Response>(() => {});
      if (url.pathname === "/api/books/overview") return Promise.resolve(jsonResponse(OVERVIEW));
      if (url.pathname === "/api/books") return Promise.resolve(jsonResponse(booksPage()));
      return Promise.resolve(jsonResponse([]));
    });
    renderLibrary("all");

    await waitFor(() => expect(quickCountRequests()).not.toHaveLength(0));
    await screen.findByRole("heading", { name: makeBookView().title });
    expect(chip("Усі")).toHaveTextContent(/^Усі$/);
    expect(chip("Читаю")).toHaveTextContent(/^Читаю$/);
  });

  it("sends the search to quick-counts and shows the counts it returns", async () => {
    mockApi((url) =>
      url.searchParams.get("q") === "дюна" ? quickCounts({ all: 2, reading: 1 }) : quickCounts(),
    );
    renderLibrary("all");
    await waitFor(() => expect(within(chip("Усі")).getByText("7")).toBeInTheDocument());

    await userEvent.type(screen.getByRole("textbox", { name: "Пошук книг" }), "дюна");

    await waitFor(() => expect(within(chip("Усі")).getByText("2")).toBeInTheDocument());
    expect(within(chip("Читаю")).getByText("1")).toBeInTheDocument();
    expect(quickCountRequests().at(-1)?.searchParams.get("q")).toBe("дюна");
  });

  it("never sends the selected quick filter to quick-counts", async () => {
    mockApi();
    renderLibrary("all", "?genre=fantasy");
    await waitFor(() => expect(within(chip("Усі")).getByText("7")).toBeInTheDocument());

    for (const name of ["Читаю", "Улюблені", "Позичені", "Частина серії"]) {
      await userEvent.click(chip(name));
      await waitFor(() => expect(chip(name)).toHaveAttribute("data-state", "on"));
    }

    const requests = quickCountRequests();
    expect(requests.length).toBeGreaterThan(0);
    for (const url of requests) {
      for (const axis of QUICK_AXES) expect(url.searchParams.has(axis)).toBe(false);
      expect(url.searchParams.getAll("genre")).toEqual(["fantasy"]);
    }
  });

  it("asks my-library counts for the physical library scope", async () => {
    mockApi();
    renderLibrary("my");

    await waitFor(() => expect(quickCountRequests()).not.toHaveLength(0));
    const [request] = quickCountRequests();
    expect(request?.searchParams.get("scope")).toBe("my");
    expect(request?.searchParams.has("owner")).toBe(false);
  });
});

describe("BooksLibrary summary error", () => {
  it("shows the summary error card instead of zero counts when the overview fails to load", async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = new URL(String(input), "http://localhost");
      if (url.pathname === "/api/books/overview") {
        return Promise.resolve(jsonResponse({ message: "boom" }, 500));
      }
      if (url.pathname === "/api/books/quick-counts") {
        return Promise.resolve(jsonResponse(quickCounts()));
      }
      if (url.pathname === "/api/books") return Promise.resolve(jsonResponse(booksPage()));
      return Promise.resolve(jsonResponse([]));
    });
    renderLibrary("all");

    const { summary } = library;
    const { summaryError } = messages.common;
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(summaryError.title);
    expect(within(alert).getByRole("button", { name: summaryError.retry })).toBeInTheDocument();
    expect(screen.queryByText(summary.total)).not.toBeInTheDocument();
  });
});

describe("BooksLibrary inverted range", () => {
  it("asks to fix an inverted year range instead of loading the list", async () => {
    mockApi();
    renderLibrary("all", INVERTED_YEAR_RANGE);

    const { invalidRange } = library;
    expect(await screen.findByRole("heading", { name: invalidRange.title })).toBeInTheDocument();
    expect(
      screen.getByText(invalidRange.description.replace("{ranges}", invalidRange.ranges.year)),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Скинути діапазон" })).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByText("40").length).toBeGreaterThan(0));
    expect(screen.queryByText(collectionResults.loading)).not.toBeInTheDocument();
    expect(listRequests()).toHaveLength(0);
  });

  it("drops the inverted year range from the url and loads the list after the reset", async () => {
    mockApi();
    const urlUpdates: URLSearchParams[] = [];
    renderLibrary("all", INVERTED_YEAR_RANGE, (event) => {
      urlUpdates.push(event.searchParams);
    });

    await userEvent.click(await screen.findByRole("button", { name: "Скинути діапазон" }));

    expect(await screen.findByRole("heading", { name: makeBookView().title })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: library.resultsTitle })).toHaveFocus();
    expect(urlUpdates.at(-1)?.has("yearMin")).toBe(false);
    expect(urlUpdates.at(-1)?.has("yearMax")).toBe(false);
    const [request] = listRequests();
    expect(request?.searchParams.has("yearMin")).toBe(false);
    expect(request?.searchParams.has("yearMax")).toBe(false);
  });
});

describe("BooksLibrary advanced filters", () => {
  it("leaves a status that matches a quick preset out of the trigger count", async () => {
    mockApi();
    renderLibrary("all", "?status=finished&format=paper");

    expect(
      await screen.findByRole("button", { name: translateFilters("triggerCount", { count: 1 }) }),
    ).toBeInTheDocument();
  });

  it("counts the status on the trigger once no quick preset matches it", async () => {
    mockApi();
    renderLibrary("all", "?status=finished,want_to_read&format=paper");

    expect(
      await screen.findByRole("button", { name: translateFilters("triggerCount", { count: 2 }) }),
    ).toBeInTheDocument();
  });

  it("closes an unchanged Apply without a URL update or a list reload", async () => {
    mockApi();
    const urlUpdates: URLSearchParams[] = [];
    renderLibrary("all", "?format=paper", (event) => {
      urlUpdates.push(event.searchParams);
    });

    expect(await screen.findByRole("heading", { name: makeBookView().title })).toBeInTheDocument();
    const listRequestsBefore = listRequests().length;
    const sheet = await openFilterSheet();
    await userEvent.click(within(sheet).getByRole("button", { name: filterCopy.apply }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(urlUpdates).toHaveLength(0);
    expect(listRequests()).toHaveLength(listRequestsBefore);
  });

  it("commits a changed draft in one URL update and reloads the list from the first page", async () => {
    mockApi();
    const urlUpdates: URLSearchParams[] = [];
    renderLibrary("all", "", (event) => {
      urlUpdates.push(event.searchParams);
    });

    expect(await screen.findByRole("heading", { name: makeBookView().title })).toBeInTheDocument();
    const sheet = await openFilterSheet();
    await userEvent.click(
      within(sheet).getByRole("button", { name: messages.books.format.options.paper }),
    );
    await userEvent.click(within(sheet).getByRole("button", { name: filterCopy.apply }));

    await waitFor(() =>
      expect(listRequests().at(-1)?.searchParams.getAll("format")).toEqual(["paper"]),
    );
    expect(listRequests().at(-1)?.searchParams.get("pageNumber")).toBe("1");
    expect(urlUpdates).toHaveLength(1);
    expect(urlUpdates[0]?.getAll("format")).toEqual(["paper"]);
  });

  it("disables Apply and names the reason while the typed page range is inverted", async () => {
    mockApi();
    renderLibrary("all");

    const sheet = await openFilterSheet();
    const apply = within(sheet).getByRole("button", { name: filterCopy.apply });
    expect(apply).toBeEnabled();

    const pagesFrom = within(sheet).getByRole("textbox", { name: library.filters.range.pagesMin });
    await userEvent.type(pagesFrom, "500");
    await userEvent.type(
      within(sheet).getByRole("textbox", { name: library.filters.range.pagesMax }),
      "100",
    );

    expect(apply).toBeDisabled();
    expect(pagesFrom).toHaveAccessibleDescription(filterCopy.rangeError);
  });
});

describe("BooksLibrary refreshing results", () => {
  it("dims only the previous books and swaps the count for the updating status while a search loads", async () => {
    const settledCounter = translateLibrary("results.total", { count: 1 });
    const previousTitle = makeBookView().title;
    mockHeldSearch();
    renderLibrary("all");
    expect(await screen.findByRole("heading", { name: previousTitle })).toBeInTheDocument();
    expect(screen.getByText(settledCounter)).toBeInTheDocument();

    await userEvent.type(screen.getByRole("textbox", { name: library.search.label }), "дюна");

    await waitFor(() =>
      expect(regionBusyState(screen.getByRole("heading", { name: previousTitle }))).toBe("true"),
    );
    const status = screen.getByText(collectionResults.updating);
    expect(status.closest('[aria-busy="true"]')).toBeNull();
    expect(screen.queryByText(settledCounter)).not.toBeInTheDocument();
    const search = screen.getByRole("textbox", { name: library.search.label });
    expect(search.closest('[aria-busy="true"]')).toBeNull();
  });

  it("shows the found books undimmed once the search answers", async () => {
    const answerSearch = mockHeldSearch();
    renderLibrary("all");
    expect(await screen.findByRole("heading", { name: makeBookView().title })).toBeInTheDocument();

    await userEvent.type(screen.getByRole("textbox", { name: library.search.label }), "дюна");
    await waitFor(() => expect(listRequests().at(-1)?.searchParams.get("q")).toBe("дюна"));
    answerSearch();

    const found = await screen.findByRole("heading", { name: SEARCH_BOOK.title });
    expect(regionBusyState(found)).toBe("false");
    expect(screen.queryByRole("heading", { name: makeBookView().title })).not.toBeInTheDocument();
  });
});

describe("BooksLibrary first load retry focus", () => {
  it("moves focus to the new retry button when the retry fails again", async () => {
    let failRetry = () => {};
    const retryFailure = new Promise<Response>((resolve) => {
      failRetry = () => resolve(jsonResponse({ message: "boom" }, 500));
    });
    mockFailedFirstLoad(() => retryFailure);
    renderLibrary("all");
    (await screen.findByRole("button", { name: library.error.retry })).focus();

    await userEvent.keyboard("{Enter}");
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: library.error.retry })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("heading", { name: library.resultsTitle })).toHaveFocus();
    failRetry();

    expect(await screen.findByRole("button", { name: library.error.retry })).toHaveFocus();
  });

  it("keeps focus on the results heading when the retry loads the books", async () => {
    mockFailedFirstLoad(() => Promise.resolve(jsonResponse(booksPage())));
    renderLibrary("all");
    (await screen.findByRole("button", { name: library.error.retry })).focus();

    await userEvent.keyboard("{Enter}");

    expect(await screen.findByRole("heading", { name: makeBookView().title })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: library.resultsTitle })).toHaveFocus();
  });
});

describe("BooksLibrary empty base", () => {
  it("opens the create form with the owned status from the empty my-library", async () => {
    mockLibraryTotals({ all: 0, my: 0 });
    renderLibrary("my");
    await screen.findByRole("heading", { name: library.empty.my.title });

    await userEvent.click(screen.getByRole("button", { name: library.empty.my.firstCta }));

    expect(routerPush).toHaveBeenCalledWith("/books/new?ownershipStatus=owned");
  });

  it("leaves one add-book action on the empty my-library", async () => {
    mockLibraryTotals({ all: 0, my: 0 });
    renderLibrary("my");
    await screen.findByRole("heading", { name: library.empty.my.title });

    expect(screen.getAllByRole("button", { name: library.empty.my.firstCta })).toHaveLength(1);
    expect(screen.queryByRole("button", { name: library.addBook })).not.toBeInTheDocument();
  });

  it("hides the summary cards on the empty my-library", async () => {
    mockLibraryTotals({ all: 0, my: 0 });
    renderLibrary("my");
    await screen.findByRole("heading", { name: library.empty.my.title });

    expect(screen.queryByText(library.summary.total)).not.toBeInTheDocument();
  });

  it("offers marking existing books as owned when the library has books", async () => {
    mockLibraryTotals({ all: 3, my: 0 });
    renderLibrary("my");

    await userEvent.click(await screen.findByRole("button", { name: library.empty.my.secondary }));

    expect(pushedUrl().pathname).toBe("/books");
    expect(pushedUrl().searchParams.get("owner")?.split(",")).toEqual([
      "none",
      "want_to_buy",
      "in_transit",
    ]);
  });

  it("drops the mark-as-owned path on an account without books", async () => {
    mockLibraryTotals({ all: 0, my: 0 });
    renderLibrary("my");
    await screen.findByRole("heading", { name: library.empty.my.title });

    expect(
      screen.queryByRole("button", { name: library.empty.my.secondary }),
    ).not.toBeInTheDocument();
  });

  it("invites the first owned book on an account without books", async () => {
    mockLibraryTotals({ all: 0, my: 0 });
    renderLibrary("my");
    await screen.findByRole("heading", { name: library.empty.my.title });

    expect(screen.getByText(library.empty.my.noBooksDescription)).toBeInTheDocument();
    expect(screen.queryByText(library.empty.my.description)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: library.empty.my.secondary }),
    ).not.toBeInTheDocument();
  });

  it("keeps the add-or-mark copy when the library has books but none owned", async () => {
    mockLibraryTotals({ all: 3, my: 0 });
    renderLibrary("my");
    await screen.findByRole("button", { name: library.empty.my.secondary });

    expect(screen.getByText(library.empty.my.description)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: library.empty.my.cta })).toBeInTheDocument();
    expect(screen.queryByText(library.empty.my.noBooksDescription)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: library.empty.my.firstCta }),
    ).not.toBeInTheDocument();
  });

  it("shows the library error with a retry when the presence check fails", async () => {
    mockLibraryTotals({ all: 0, my: 0, presenceStatus: 500 });
    renderLibrary("my");

    const alert = await screen.findByRole("alert");

    expect(within(alert).getByRole("heading", { name: library.error.title })).toBeInTheDocument();
    expect(within(alert).getByRole("button", { name: library.error.retry })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: library.empty.my.title })).not.toBeInTheDocument();
  });

  it("opens the plain create form from the empty all-books page", async () => {
    mockLibraryTotals({ all: 0, my: 0 });
    renderLibrary("all");

    await userEvent.click(
      await screen.findByRole("button", { name: messages.books.firstBook.cta }),
    );

    expect(routerPush).toHaveBeenCalledWith("/books/new");
  });

  it("hides the header add button on the empty all-books page", async () => {
    mockLibraryTotals({ all: 0, my: 0 });
    renderLibrary("all");
    await screen.findByRole("heading", { name: library.empty.all.title });

    expect(screen.queryByRole("button", { name: library.addBook })).not.toBeInTheDocument();
    expect(screen.queryByText(library.summary.total)).not.toBeInTheDocument();
  });

  it("keeps the search and the header add button when a search hits an empty base", async () => {
    mockLibraryTotals({ all: 0, my: 0 });
    renderLibrary("all", "?q=zzz");
    await screen.findByRole("heading", { name: library.empty.all.title });

    expect(screen.getByRole("textbox", { name: library.search.label })).toHaveValue("zzz");
    expect(screen.getByRole("button", { name: library.addBook })).toBeInTheDocument();
  });

  it("says nothing matched the search when the library has books", async () => {
    mockLibraryTotals({ all: 40, my: 40 });
    renderLibrary("all", "?q=zzz");

    expect(
      await screen.findByRole("heading", { name: library.noSearchResults.title }),
    ).toBeInTheDocument();
  });
});

describe("BooksLibrary my-library owner scope", () => {
  it("shows no chip and no filter count for a wishlist owner the scope ignores", async () => {
    mockApi();
    renderLibrary("my", "?owner=want_to_buy");

    expect(await screen.findByRole("button", { name: filterCopy.trigger })).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: filterCopy.activeLabel })).not.toBeInTheDocument();
  });

  it("chips only the owner values the scope allows", async () => {
    mockApi();
    renderLibrary("my", "?owner=want_to_buy,lent_to_someone");

    const chips = await screen.findByRole("group", { name: filterCopy.activeLabel });
    const lentChip = removeFilterName(ownerOptions.lent_to_someone);
    const wishlistChip = removeFilterName(ownerOptions.want_to_buy);

    expect(within(chips).getByRole("button", { name: lentChip })).toBeInTheDocument();
    expect(within(chips).queryByRole("button", { name: wishlistChip })).not.toBeInTheDocument();
  });

  it("asks the list only for the owner values the scope allows", async () => {
    mockApi();
    renderLibrary("my", "?owner=want_to_buy,lent_to_someone");

    await waitFor(() => expect(listRequests()).not.toHaveLength(0));
    expect(listRequests().at(-1)?.searchParams.getAll("owner")).toEqual(["lent_to_someone"]);
  });
});

describe("BooksLibrary clear all", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    vi.stubGlobal("jest", { advanceTimersByTime: (ms: number) => vi.advanceTimersByTime(ms) });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("drops a pending search draft and never commits it once everything is cleared", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    mockApi();
    renderLibrary("all", "?format=paper");
    const search = await screen.findByRole("textbox", { name: library.search.label });
    const chips = await screen.findByRole("group", { name: filterCopy.activeLabel });

    await user.type(search, "дюна");
    await user.click(within(chips).getByRole("button", { name: filterCopy.clearAll }));
    await act(() => vi.advanceTimersByTimeAsync(1000));

    await waitFor(() => expect(listRequests().at(-1)?.searchParams.getAll("format")).toEqual([]));
    expect(search).toHaveValue("");
    expect(listRequests().filter((url) => url.searchParams.has("q"))).toEqual([]);
  });
});
