import "@testing-library/jest-dom/vitest";

import type { LibraryQuickCounts } from "@app/shared";
import type { ReactNode } from "react";

import { createTranslator } from "next-intl";
import { NuqsTestingAdapter, type OnUrlUpdateFunction } from "nuqs/adapters/testing";
import { act } from "react";
import { Toaster } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { registerAuthBridge } from "@/lib/auth-bridge";
import { clearRecoveryFeedback } from "@/lib/recovery-feedback";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import { bookKeys } from "../api/book-keys";
import { makeBookDetailsView, makeBookView } from "./book-details.fixtures";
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
const selectionMode = messages.common.bulkSelection.mode;
const filterCopy = messages.common.filters;
const ownerOptions = messages.books.ownershipStatus.options;
const collectionResults = messages.common.collection.results;
const translateLibrary = createTranslator({ locale: "uk", messages, namespace: "books.library" });
const translateFilters = createTranslator({ locale: "uk", messages, namespace: "common.filters" });
const translateSelection = createTranslator({
  locale: "uk",
  messages,
  namespace: "common.bulkSelection.mode",
});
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

function mockFailedListAndOverview() {
  const requestCounts = { list: 0, overview: 0 };
  fetchMock.mockImplementation((input: RequestInfo | URL) => {
    const url = new URL(String(input), "http://localhost");
    if (url.pathname === "/api/books/overview") {
      requestCounts.overview += 1;
      if (requestCounts.overview > 1) return Promise.resolve(jsonResponse(OVERVIEW));
      return Promise.resolve(jsonResponse({ message: "boom" }, 500));
    }
    if (url.pathname === "/api/books/quick-counts") {
      return Promise.resolve(jsonResponse(quickCounts()));
    }
    if (url.pathname === "/api/books") {
      requestCounts.list += 1;
      if (requestCounts.list > 1) return Promise.resolve(jsonResponse(booksPage()));
      return Promise.resolve(jsonResponse({ message: "boom" }, 500));
    }
    return Promise.resolve(jsonResponse([]));
  });
  return requestCounts;
}

function mockHeldBaseAfterEmptySearch(): () => void {
  let answerBase = () => {};
  const baseAnswered = new Promise<void>((resolve) => {
    answerBase = () => resolve();
  });
  fetchMock.mockImplementation((input: RequestInfo | URL) => {
    const url = new URL(String(input), "http://localhost");
    if (url.pathname === "/api/books/overview") return new Promise<Response>(() => {});
    if (url.pathname === "/api/books/quick-counts") {
      return Promise.resolve(jsonResponse(quickCounts()));
    }
    if (url.pathname === "/api/books" && url.searchParams.has("q")) {
      return Promise.resolve(
        jsonResponse({ items: [], page: 1, pagesCount: 0, pageSize: 24, totalCount: 0 }),
      );
    }
    if (url.pathname === "/api/books") return baseAnswered.then(() => jsonResponse(booksPage()));
    return Promise.resolve(jsonResponse([]));
  });
  return answerBase;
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

function resultsRegion(): HTMLElement {
  const region = screen.getByRole("heading", { name: library.resultsTitle }).parentElement;
  if (region === null) throw new Error("expected the results region");
  return region;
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

  it("measures the finished share against every book in the scope", async () => {
    mockApi();
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = new URL(String(input), "http://localhost");
      if (url.pathname === "/api/books/quick-counts") {
        return Promise.resolve(jsonResponse(quickCounts()));
      }
      if (url.pathname === "/api/books/overview") {
        const summary = { ...OVERVIEW.summary, borrowed: 1, finished: 3, inTransit: 1, total: 8 };
        return Promise.resolve(jsonResponse({ ...OVERVIEW, summary }));
      }
      if (url.pathname === "/api/books") return Promise.resolve(jsonResponse(booksPage()));
      return Promise.resolve(jsonResponse([]));
    });
    renderLibrary("all");

    expect(await screen.findAllByText("Частка завершених книг: 38%")).not.toHaveLength(0);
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

  it("keeps the last overview values with one refresh notice when the overview refetch fails", async () => {
    let overviewStatus = 200;
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = new URL(String(input), "http://localhost");
      if (url.pathname === "/api/books/overview") {
        return Promise.resolve(
          overviewStatus === 200
            ? jsonResponse(OVERVIEW)
            : jsonResponse({ message: "boom" }, overviewStatus),
        );
      }
      if (url.pathname === "/api/books/quick-counts") {
        return Promise.resolve(jsonResponse(quickCounts()));
      }
      if (url.pathname === "/api/books") return Promise.resolve(jsonResponse(booksPage()));
      return Promise.resolve(jsonResponse([]));
    });
    const { queryClient } = renderLibrary("all");
    await waitFor(() => expect(screen.getAllByText("40").length).toBeGreaterThan(0));

    overviewStatus = 500;
    await act(() =>
      queryClient.invalidateQueries({ queryKey: bookKeys.overview("all", undefined) }),
    );

    expect(await screen.findByText(messages.common.refetchError)).toBeInTheDocument();
    expect(screen.getAllByText(messages.common.refetchError)).toHaveLength(1);
    expect(screen.getAllByText("40").length).toBeGreaterThan(0);
    expect(screen.queryByText(messages.common.summaryError.title)).not.toBeInTheDocument();
  });

  it("reads the quick filter counts again together with the list after a failed refresh", async () => {
    let isFailing = false;
    let total = 2;
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const { pathname } = new URL(String(input), "http://localhost");
      const isListPart = pathname === "/api/books" || pathname === "/api/books/quick-counts";
      if (isListPart && isFailing) {
        return Promise.resolve(jsonResponse({ message: "boom" }, 400));
      }
      if (pathname === "/api/books/overview") return Promise.resolve(jsonResponse(OVERVIEW));
      if (pathname === "/api/books/quick-counts") {
        return Promise.resolve(jsonResponse(quickCounts({ all: total })));
      }
      if (pathname === "/api/books") return Promise.resolve(jsonResponse(booksPage()));
      return Promise.resolve(jsonResponse([]));
    });
    const { queryClient } = renderLibrary("all");
    const allChip = () =>
      screen.getByRole("radio", { name: new RegExp(`^${library.quickFilters.all}`) });
    await waitFor(() => expect(allChip()).toHaveTextContent(/2$/));

    isFailing = true;
    await act(() => queryClient.invalidateQueries());
    await screen.findByText(messages.common.refetchError);
    isFailing = false;
    total = 1;
    await userEvent.click(screen.getByRole("button", { name: messages.common.retry }));

    await waitFor(() => expect(allChip()).toHaveTextContent(/1$/));
    expect(screen.queryByText(messages.common.refetchError)).not.toBeInTheDocument();
  });

  it("shows one library error and retries the list and the overview when both fail to load", async () => {
    const requestCounts = mockFailedListAndOverview();
    renderLibrary("all");

    await screen.findByRole("heading", { name: library.error.title });
    await waitFor(() =>
      expect(
        screen.queryByRole("complementary", { name: library.sidebar.title }),
      ).not.toBeInTheDocument(),
    );
    const [alert, ...otherAlerts] = screen.getAllByRole("alert");
    if (alert === undefined) throw new Error("expected the library error");
    expect(otherAlerts).toHaveLength(0);
    expect(within(alert).getByRole("heading", { name: library.error.title })).toBeInTheDocument();
    expect(screen.queryByText(messages.common.summaryError.title)).not.toBeInTheDocument();

    await userEvent.click(within(alert).getByRole("button", { name: library.error.retry }));

    expect(await screen.findByRole("heading", { name: makeBookView().title })).toBeInTheDocument();
    expect(requestCounts).toEqual({ list: 2, overview: 2 });
    expect(screen.getAllByText("40").length).toBeGreaterThan(0);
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

describe("BooksLibrary first load error", () => {
  it("hides the toolbar and keeps the error and retry first when nothing narrows the list", async () => {
    mockFailedFirstLoad(() => new Promise<Response>(() => {}));
    renderLibrary("all");

    const alert = await screen.findByRole("alert");

    expect(within(alert).getByRole("button", { name: library.error.retry })).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: library.search.label })).not.toBeInTheDocument();
  });

  it("keeps the search usable next to the error when a search is applied", async () => {
    mockFailedFirstLoad(() => new Promise<Response>(() => {}));
    renderLibrary("all", "?q=дюна");

    const alert = await screen.findByRole("alert");

    expect(within(alert).getByRole("heading", { name: library.error.title })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: library.search.label })).toHaveValue("дюна");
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
    expect(screen.getAllByRole("button", { name: library.addBook })).toHaveLength(1);
    expect(
      screen.queryByRole("button", { name: messages.books.firstBook.cta }),
    ).not.toBeInTheDocument();
  });

  it("shows the loading skeleton, not the first-use empty state, after clearing a search whose base is not loaded yet", async () => {
    const answerBase = mockHeldBaseAfterEmptySearch();
    renderLibrary("all", "?q=zzz");
    await screen.findByRole("heading", { name: library.noSearchResults.title });

    await userEvent.clear(screen.getByRole("textbox", { name: library.search.label }));

    await waitFor(() => expect(listRequests().at(-1)?.searchParams.has("q")).toBe(false));
    expect(await screen.findByText(collectionResults.updating)).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: library.empty.all.title }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: library.noSearchResults.title }),
    ).not.toBeInTheDocument();
    expect(resultsRegion().querySelector('[data-slot="skeleton"]')).not.toBeNull();

    answerBase();

    expect(await screen.findByRole("heading", { name: makeBookView().title })).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: library.empty.all.title }),
    ).not.toBeInTheDocument();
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

describe("BooksLibrary selection bar dialogs", () => {
  const { bulk, listDialog, tagsDialog } = library;
  const pickedBook = makeBookView();
  const keptBook = makeBookView({
    id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    title: "Меч призначення",
  });
  const wantedBook = makeBookView({
    id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
    readingProgress: {
      abandonedAt: null,
      currentPage: null,
      finishedAt: null,
      impression: null,
      lastProgressUpdateAt: null,
      note: null,
      pausedAt: null,
      rating: null,
      startedAt: null,
    },
    readingStatus: "want_to_read",
    title: "Кров ельфів",
  });
  const pickedCheckboxName = translateLibrary("bulk.selectBook", { title: pickedBook.title });
  const emptySearchPage = { items: [], page: 1, pagesCount: 0, pageSize: 50, totalCount: 0 };
  const emptyQueue = { count: 0, items: [], totalCount: 0, totalPagesCount: 0 };
  let listedBooks = [pickedBook, keptBook];
  let respondToBulkDelete: () => Promise<Response>;
  let respondToBulkQueue: () => Promise<Response>;

  beforeEach(() => {
    listedBooks = [pickedBook, keptBook];
    respondToBulkDelete = () => {
      listedBooks = [keptBook];
      return Promise.resolve(
        jsonResponse({
          affected: 1,
          items: [
            {
              bookId: pickedBook.id,
              deletedAt: "2026-12-19T10:00:00.000Z",
              purgeAt: "2027-01-18T10:00:00.000Z",
              status: "deleted",
            },
            { bookId: keptBook.id, reasons: ["active_loan"], status: "blocked" },
          ],
        }),
      );
    };
    respondToBulkQueue = () =>
      Promise.resolve(jsonResponse({ message: "unexpected bulk queue" }, 500));
  });

  function heldFailure() {
    let release: () => void = () => undefined;
    const settled = new Promise<void>((resolve) => {
      release = () => resolve();
    });
    return {
      release: () => release(),
      reply: async () => {
        await settled;
        return jsonResponse({ message: "boom" }, 500);
      },
    };
  }

  function heartName(title: string): string {
    return translateLibrary("actions.favoriteName", { title });
  }

  function cardOf(title: string): HTMLElement {
    const card = screen
      .getAllByRole("article")
      .find(
        (article) => within(article).queryByRole("button", { name: heartName(title) }) !== null,
      );
    if (card === undefined) throw new Error(`No card for ${title}`);
    return card;
  }

  function mockSelectionApi() {
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), "http://localhost");
      if (url.pathname === "/api/books/bulk/delete-preview" && init?.method === "POST") {
        const { bookIds } = JSON.parse(String(init.body)) as { bookIds: string[] };
        return Promise.resolve(
          jsonResponse({ items: bookIds.map((bookId) => ({ bookId, status: "eligible" })) }),
        );
      }
      if (url.pathname === "/api/books/bulk/delete" && init?.method === "POST") {
        return respondToBulkDelete();
      }
      if (url.pathname.endsWith("/restore") && init?.method === "POST") {
        listedBooks = [pickedBook, keptBook];
        return Promise.resolve(jsonResponse(pickedBook));
      }
      if (url.pathname === "/api/books/bulk/reading-queue" && init?.method === "POST") {
        return respondToBulkQueue();
      }
      if (url.pathname === "/api/books") {
        const items = listedBooks;
        return Promise.resolve(
          jsonResponse({ items, page: 1, pagesCount: 1, pageSize: 24, totalCount: items.length }),
        );
      }
      if (url.pathname === "/api/books/overview") return Promise.resolve(jsonResponse(OVERVIEW));
      if (url.pathname === "/api/books/quick-counts") {
        return Promise.resolve(jsonResponse(quickCounts()));
      }
      if (url.pathname === `/api/books/${pickedBook.id}/lists`) {
        return Promise.resolve(jsonResponse({ lists: [] }));
      }
      if (url.pathname === "/api/lists" || url.pathname === "/api/tags") {
        return Promise.resolve(jsonResponse(emptySearchPage));
      }
      if (url.pathname === "/api/reading-queue") {
        return Promise.resolve(jsonResponse(emptyQueue));
      }
      const detailedBook = listedBooks.find((book) => url.pathname === `/api/books/${book.id}`);
      if (detailedBook !== undefined) {
        return Promise.resolve(jsonResponse(makeBookDetailsView(detailedBook)));
      }
      return Promise.resolve(jsonResponse([]));
    });
  }

  async function selectBooks(titles: readonly string[]) {
    const user = userEvent.setup();
    mockSelectionApi();
    renderLibrary("all");
    await user.click(await screen.findByRole("button", { name: selectionMode.enter }));
    for (const title of titles) {
      const name = translateLibrary("bulk.selectBook", { title });
      await user.click(await screen.findByRole("checkbox", { name }));
    }
    return { bar: selectionBar(), user };
  }

  function bulkQueueWrites() {
    return fetchMock.mock.calls.filter(([input]) =>
      String(input).includes("/api/books/bulk/reading-queue"),
    );
  }

  function selectionBar(): HTMLElement {
    return screen.getByRole("region", { name: selectionMode.region });
  }

  async function chooseFromMore({
    bar,
    label,
    user,
  }: {
    bar: HTMLElement;
    label: string;
    user: ReturnType<typeof userEvent.setup>;
  }) {
    await user.click(within(bar).getByRole("button", { name: selectionMode.more }));
    await user.click(await screen.findByRole("menuitem", { name: label }));
  }

  it("leaves the mode with Done and starts the next selection empty", async () => {
    const { user } = await selectBooks([pickedBook.title]);

    await user.click(screen.getByRole("button", { name: selectionMode.done }));

    expect(screen.queryByRole("region", { name: selectionMode.region })).not.toBeInTheDocument();
    expect(screen.queryByRole("checkbox", { name: pickedCheckboxName })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: selectionMode.enter }));

    expect(screen.getByRole("checkbox", { name: pickedCheckboxName })).not.toBeChecked();
    expect(screen.queryByRole("region", { name: selectionMode.region })).not.toBeInTheDocument();
  });

  it("clears the selection from the bar but stays in the mode", async () => {
    const { bar, user } = await selectBooks([pickedBook.title, keptBook.title]);

    await user.click(within(bar).getByRole("button", { name: selectionMode.clear }));

    expect(screen.queryByRole("region", { name: selectionMode.region })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: selectionMode.done })).toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", { name: translateSelection("selectAllLoaded", { count: 2 }) }),
    ).not.toBeChecked();
  });

  it("keeps every selected book when a search narrows the results and says how many are outside", async () => {
    const { user } = await selectBooks([pickedBook.title, keptBook.title]);
    listedBooks = [keptBook];

    await user.type(screen.getByRole("textbox", { name: library.search.label }), "меч");

    expect(
      await screen.findByText(translateSelection("outsideLoaded", { count: 1 })),
    ).toBeInTheDocument();
    expect(
      within(selectionBar()).getByText(translateSelection("selectedBooks", { count: 2 })),
    ).toBeInTheDocument();
  });

  it("returns focus to the bar's add-to-list button and keeps the selection when the list dialog is cancelled", async () => {
    const { bar, user } = await selectBooks([pickedBook.title]);
    const addToList = within(bar).getByRole("button", { name: bulk.addToList });

    await user.click(addToList);
    const dialog = await screen.findByRole("dialog", { name: listDialog.bulkTitle });
    await waitFor(() => expect(dialog).toHaveFocus());
    await user.click(
      await within(dialog).findByRole("button", { name: messages.common.form.cancel }),
    );

    await waitFor(() => expect(addToList).toHaveFocus());
    expect(screen.getByRole("checkbox", { name: pickedCheckboxName })).toBeChecked();
  });

  it("closes the list dialog on Escape without leaving selection mode, and leaves it on the next Escape", async () => {
    const { bar, user } = await selectBooks([pickedBook.title]);

    await user.click(within(bar).getByRole("button", { name: bulk.addToList }));
    const dialog = await screen.findByRole("dialog", { name: listDialog.bulkTitle });
    await waitFor(() => expect(dialog).toHaveFocus());
    await user.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByRole("checkbox", { name: pickedCheckboxName })).toBeChecked();

    await user.keyboard("{Escape}");

    await waitFor(() =>
      expect(screen.queryByRole("checkbox", { name: pickedCheckboxName })).not.toBeInTheDocument(),
    );
  });

  it("opens the tags dialog from the more menu once the menu has closed and returns focus to the more button on cancel", async () => {
    const { bar, user } = await selectBooks([pickedBook.title]);
    const more = within(bar).getByRole("button", { name: selectionMode.more });

    await chooseFromMore({ bar, label: bulk.addTags, user });
    const dialog = await screen.findByRole("dialog", { name: tagsDialog.title });
    await waitFor(() => expect(dialog).toHaveFocus());
    expect(within(dialog).getByRole("combobox")).not.toHaveFocus();
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: messages.common.form.cancel }));

    await waitFor(() => expect(more).toHaveFocus());
    expect(screen.getByRole("checkbox", { name: pickedCheckboxName })).toBeChecked();
  });

  it("keeps focus on the page once deleting the selected book takes the bar away", async () => {
    respondToBulkDelete = () => {
      listedBooks = [keptBook];
      return Promise.resolve(
        jsonResponse({
          affected: 1,
          items: [
            {
              bookId: pickedBook.id,
              deletedAt: "2026-12-19T10:00:00.000Z",
              purgeAt: "2027-01-18T10:00:00.000Z",
              status: "deleted",
            },
          ],
        }),
      );
    };
    const { bar, user } = await selectBooks([pickedBook.title]);

    await chooseFromMore({ bar, label: bulk.delete, user });
    const confirmation = await screen.findByRole("alertdialog");
    const confirm = within(confirmation).getByRole("button", { name: "Видалити 1 книгу" });
    await waitFor(() => expect(confirm).toBeEnabled());
    await user.click(confirm);

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(screen.queryByRole("region", { name: selectionMode.region })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: selectionMode.done })).toBeInTheDocument();
    await waitFor(() => expect(document.body).not.toHaveFocus());
  });

  it("locks the bar and the checkboxes while a bulk request runs and keeps the selection once it stays unconfirmed", async () => {
    const bulkQueue = heldFailure();
    respondToBulkQueue = bulkQueue.reply;
    const { bar, user } = await selectBooks([pickedBook.title, keptBook.title]);
    const addToQueue = within(bar).getByRole("button", { name: bulk.addToQueue });

    await user.click(addToQueue);

    await waitFor(() => expect(bar).toHaveAttribute("aria-busy", "true"));
    expect(addToQueue).toHaveAttribute("aria-disabled", "true");
    expect(addToQueue).toHaveFocus();
    expect(within(bar).getByRole("button", { name: selectionMode.more })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(within(bar).getByRole("button", { name: selectionMode.clear })).toBeDisabled();
    expect(screen.getByRole("button", { name: selectionMode.done })).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: pickedCheckboxName })).toBeDisabled();

    await user.click(addToQueue);
    expect(bulkQueueWrites()).toHaveLength(1);

    bulkQueue.release();

    await waitFor(() => expect(bar).toHaveAttribute("aria-busy", "false"));
    expect(addToQueue).not.toHaveAttribute("aria-disabled");
    expect(bulkQueueWrites()).toHaveLength(1);
    expect(
      within(bar).getByText(translateSelection("selectedBooks", { count: 2 })),
    ).toBeInTheDocument();
  });

  it("leaves focus where the user put it when a refetch drops the card whose dialog they cancelled earlier", async () => {
    const user = userEvent.setup();
    mockSelectionApi();
    const { queryClient } = renderLibrary("all");
    await screen.findByRole("button", { name: heartName(pickedBook.title) });
    const pickedMenu = within(cardOf(pickedBook.title)).getByRole("button", { name: library.menu });
    const keptMenu = within(cardOf(keptBook.title)).getByRole("button", { name: library.menu });

    await user.click(pickedMenu);
    await user.click(await screen.findByRole("menuitem", { name: library.actions.addToList }));
    const dialog = await screen.findByRole("dialog", { name: listDialog.title });
    await waitFor(() => expect(dialog).toHaveFocus());
    await user.click(
      await within(dialog).findByRole("button", { name: messages.common.form.cancel }),
    );
    await waitFor(() => expect(pickedMenu).toHaveFocus());

    await user.click(document.body);
    listedBooks = [keptBook];
    await act(() => queryClient.invalidateQueries({ queryKey: bookKeys.lists }));

    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: heartName(pickedBook.title) }),
      ).not.toBeInTheDocument(),
    );
    expect(keptMenu).not.toHaveFocus();
    expect(document.body).toHaveFocus();
  });

  it("returns focus to the card's menu button when the start-reading dialog from that menu is cancelled", async () => {
    listedBooks = [wantedBook, keptBook];
    const user = userEvent.setup();
    mockSelectionApi();
    renderLibrary("all");
    await screen.findByRole("button", { name: heartName(wantedBook.title) });
    const wantedMenu = within(cardOf(wantedBook.title)).getByRole("button", { name: library.menu });

    await user.click(wantedMenu);
    await user.click(
      await screen.findByRole("menuitem", { name: messages.books.details.reading.intents.start }),
    );
    await user.click(await screen.findByRole("button", { name: messages.books.actions.cancel }));

    await waitFor(() => expect(wantedMenu).toHaveFocus());
  });

  describe("with a signed-in owner", () => {
    beforeEach(() => {
      registerAuthBridge({
        getAccessToken: () => null,
        getGeneration: () => 0,
        getUserId: () => "99999999-9999-4999-8999-999999999999",
        refresh: () => Promise.reject(new Error("no refresh")),
      });
    });

    afterEach(() => {
      clearRecoveryFeedback();
      registerAuthBridge({
        getAccessToken: () => null,
        getGeneration: () => 0,
        getUserId: () => null,
        refresh: () => Promise.reject(new Error("no refresh")),
      });
    });

    function restoreRequests() {
      return fetchMock.mock.calls
        .map(([input, init]: unknown[]) => ({
          method:
            typeof init === "object" && init !== null && "method" in init ? init.method : undefined,
          url: new URL(String(input), "http://localhost"),
        }))
        .filter(({ method, url }) => method === "POST" && url.pathname.endsWith("/restore"))
        .map(({ url }) => ({
          expectedDeletedAt: url.searchParams.get("expectedDeletedAt"),
          path: url.pathname,
        }));
    }

    async function deleteBothSelectedBooks() {
      const { bar, user } = await selectBooks([pickedBook.title, keptBook.title]);
      await chooseFromMore({ bar, label: bulk.delete, user });
      const confirmation = await screen.findByRole("alertdialog");
      const confirm = within(confirmation).getByRole("button", { name: "Видалити 2 книги" });
      await waitFor(() => expect(confirm).toBeEnabled());
      await user.click(confirm);
      await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    }

    it("restores only the book the bulk delete deleted, with its deletion time", async () => {
      renderWithProviders(<Toaster />);
      const { bar, user } = await selectBooks([pickedBook.title, keptBook.title]);

      await chooseFromMore({ bar, label: bulk.delete, user });
      const confirmation = await screen.findByRole("alertdialog");
      const confirm = within(confirmation).getByRole("button", { name: "Видалити 2 книги" });
      await waitFor(() => expect(confirm).toBeEnabled());
      await user.click(confirm);
      await user.click(await screen.findByRole("button", { name: "Відновити 1 книгу" }));

      await waitFor(() =>
        expect(restoreRequests()).toEqual([
          {
            expectedDeletedAt: "2026-12-19T10:00:00.000Z",
            path: `/api/books/${pickedBook.id}/restore`,
          },
        ]),
      );
    });

    it("keeps the book the server blocked selected after a bulk delete that removed the other one", async () => {
      const keptCheckboxName = translateLibrary("bulk.selectBook", { title: keptBook.title });

      await deleteBothSelectedBooks();

      expect(
        within(selectionBar()).getByText(translateSelection("selectedBooks", { count: 1 })),
      ).toBeInTheDocument();
      expect(screen.getByRole("checkbox", { name: keptCheckboxName })).toBeChecked();
    });

    it("keeps the selection and shows no toast when another account signs in before the bulk delete answers", async () => {
      respondToBulkDelete = () => {
        registerAuthBridge({
          getAccessToken: () => null,
          getGeneration: () => 0,
          getUserId: () => "88888888-8888-4888-8888-888888888888",
          refresh: () => Promise.reject(new Error("no refresh")),
        });
        clearRecoveryFeedback();
        return Promise.resolve(
          jsonResponse({
            affected: 2,
            items: [pickedBook, keptBook].map((book) => ({
              bookId: book.id,
              deletedAt: "2026-12-19T10:00:00.000Z",
              purgeAt: "2027-01-18T10:00:00.000Z",
              status: "deleted",
            })),
          }),
        );
      };
      renderWithProviders(<Toaster />);

      await deleteBothSelectedBooks();
      await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

      expect(
        within(selectionBar()).getByText(translateSelection("selectedBooks", { count: 2 })),
      ).toBeInTheDocument();
      expect(screen.queryByText("Видалено 2 книги")).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Відновити 2 книги" })).not.toBeInTheDocument();
    });
  });
});
