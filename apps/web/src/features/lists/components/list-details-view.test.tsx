import "@testing-library/jest-dom/vitest";

import type { CustomListDetail, ListBookView } from "@app/shared";
import type { OnUrlUpdateFunction, UrlUpdateEvent } from "nuqs/adapters/testing";
import type { ReactNode } from "react";

import { createTranslator } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { toast, Toaster } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { registerAuthBridge } from "@/lib/auth-bridge";
import { clearRecoveryFeedback } from "@/lib/recovery-feedback";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import { listKeys } from "../api/list-keys";
import { useListHeadingFocusStore } from "../model/list-heading-focus-store";
import {
  makeCustomListDetail,
  makeListBookView,
  makeListOverviewView,
  makeRelatedListView,
} from "../model/lists.fixtures";
import { ListDetailsView } from "./list-details-view";
import { ListSelectionProvider } from "./list-selection-provider";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

const FILTER_COPY = messages.common.filters;
const translateFilters = createTranslator({ locale: "uk", messages, namespace: "common.filters" });
const SEARCH_CLEAR = messages.common.collection.search.clear;
const QUICK_COPY = messages.lists.details.quickFilters;
const SEARCH_LABEL = messages.lists.details.toolbar.searchLabel;
const BULK_COPY = messages.books.library.bulk;
const RESULT_COPY = messages.common.bulkSelection.result;
const SELECTION_COPY = messages.common.bulkSelection.mode;

const fetchMock = vi.fn();

let respondToRemove: () => Response;
let respondToRemoval: (bookIds: string[]) => unknown;
let respondToReturn: () => Response;
let respondToOverview: () => Response;
let respondToRelated: () => Response;
let respondToMove: () => Response;
let respondToAddBooks: () => Response;
let libraryTotal: number;

type RenderQuickFilterListOptions = RenderViewOptions & {
  counts?: Partial<CustomListDetail["quickCounts"]>;
};

type RenderViewOptions = {
  hasMemory?: boolean;
  onUrlUpdate?: OnUrlUpdateFunction;
  overrides?: Partial<ViewProps>;
  searchParams?: Record<string, string>;
};

type ViewProps = Parameters<typeof ListDetailsView>[0];

async function chooseFromMore(label: string) {
  const bar = within(screen.getByRole("region", { name: SELECTION_COPY.region }));
  await userEvent.click(bar.getByRole("button", { name: SELECTION_COPY.more }));
  await userEvent.click(await screen.findByRole("menuitem", { name: label }));
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function lastSearchParams(events: UrlUpdateEvent[]): URLSearchParams {
  const last = events.at(-1);
  if (last === undefined) throw new Error("no url update was recorded");
  return last.searchParams;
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

function quickCounts(
  overrides: Partial<CustomListDetail["quickCounts"]> = {},
): CustomListDetail["quickCounts"] {
  return {
    all: 0,
    favorites: 0,
    finished: 0,
    in_queue: 0,
    not_started: 0,
    reading: 0,
    series: 0,
    ...overrides,
  };
}

function removeRequestBodies(): unknown[] {
  return fetchMock.mock.calls
    .filter(
      ([input, init]) =>
        String(input).endsWith("/api/lists/list-1/books/remove") && init?.method === "POST",
    )
    .map(([, init]) => JSON.parse(String(init?.body)));
}

function renderPopulatedList(options: RenderViewOptions = {}) {
  return renderView(
    [
      makeCustomListDetail({
        bookCount: 20,
        books: {
          items: [makeListBookView({ id: "b1", position: 1, title: "Перша" })],
          totalCount: 20,
        },
        quickCounts: quickCounts({ all: 20, finished: 4, not_started: 13, reading: 3 }),
      }),
    ],
    options,
  );
}

function renderQuickFilterList({ counts, ...options }: RenderQuickFilterListOptions = {}) {
  return renderView(
    [
      makeCustomListDetail({
        bookCount: 100,
        books: { items: [makeListBookView({ id: "b1", position: 1, title: "Перша" })] },
        quickCounts: quickCounts(
          counts ?? {
            all: 100,
            favorites: 9,
            finished: 28,
            in_queue: 7,
            not_started: 62,
            reading: 4,
            series: 5,
          },
        ),
      }),
    ],
    options,
  );
}

function renderTwoBookList(options: RenderViewOptions = {}) {
  return renderView(
    [
      makeCustomListDetail({
        bookCount: 2,
        books: {
          items: [
            makeListBookView({ id: "b1", position: 1, title: "Перша" }),
            makeListBookView({ id: "b2", position: 2, title: "Друга" }),
          ],
          totalCount: 2,
        },
        quickCounts: quickCounts({ all: 2, finished: 1, not_started: 1 }),
      }),
    ],
    options,
  );
}

function renderView(pages: CustomListDetail[], options: RenderViewOptions = {}) {
  const props: ViewProps = {
    id: "list-1",
    isFetching: false,
    isRefreshing: false,
    loadMoreState: "none",
    onLoadMore: vi.fn(),
    pages,
    ...options.overrides,
  };
  return renderWithProviders(
    <NuqsTestingAdapter
      hasMemory={options.hasMemory}
      onUrlUpdate={options.onUrlUpdate}
      searchParams={options.searchParams}
    >
      <ListSelectionProvider listId="list-1">
        <ListDetailsView {...props} />
      </ListSelectionProvider>
    </NuqsTestingAdapter>,
  );
}

function returnRequestBodies(): unknown[] {
  return fetchMock.mock.calls
    .filter(
      ([input, init]) =>
        String(input).endsWith("/api/lists/list-1/books/return") && init?.method === "POST",
    )
    .map(([, init]) => JSON.parse(String(init?.body)));
}

function sidebar() {
  return within(screen.getByRole("complementary", { name: "Більше про добірку" }));
}

function stubMobileViewport() {
  vi.stubGlobal("matchMedia", () => ({
    addEventListener: vi.fn(),
    matches: false,
    removeEventListener: vi.fn(),
  }));
}

function trackUrl() {
  const events: UrlUpdateEvent[] = [];
  const onUrlUpdate: OnUrlUpdateFunction = (event) => {
    events.push(event);
  };
  return { events, onUrlUpdate };
}

beforeEach(() => {
  respondToRemove = () => new Response(null, { status: 204 });
  respondToMove = () => new Response(null, { status: 204 });
  respondToOverview = () => jsonResponse(makeListOverviewView());
  respondToRelated = () => jsonResponse({ lists: [] });
  respondToAddBooks = () => jsonResponse({ added: 2, bookCount: 2 });
  respondToRemoval = removalReceipts;
  respondToReturn = () =>
    jsonResponse({ alreadyPresent: [], bookCount: 1, rejected: [], returned: [] });
  registerAuthBridge({
    getAccessToken: () => null,
    getGeneration: () => 0,
    getUserId: () => "99999999-9999-4999-8999-999999999999",
    refresh: () => Promise.reject(new Error("no refresh")),
  });
  libraryTotal = 3;
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? "GET").toUpperCase();
    if (url.includes("/api/genres")) return Promise.resolve(jsonResponse([]));
    if (url.includes("/facets")) return Promise.resolve(jsonResponse({ authors: [], genres: [] }));
    if (url.includes("/api/books/overview")) {
      return Promise.resolve(jsonResponse(libraryOverview(libraryTotal)));
    }
    if (url.includes("/overview")) return Promise.resolve(respondToOverview());
    if (url.includes("/related")) return Promise.resolve(respondToRelated());
    if (url.includes("/goal")) return Promise.resolve(new Response(null, { status: 204 }));
    if (url.includes("/position") && method === "PATCH") return Promise.resolve(respondToMove());
    if (url.endsWith("/api/lists/list-1/books/remove") && method === "POST") {
      const { bookIds } = z
        .object({ bookIds: z.array(z.string()) })
        .parse(JSON.parse(String(init?.body)));
      return Promise.resolve(jsonResponse(respondToRemoval(bookIds)));
    }
    if (url.endsWith("/api/lists/list-1/books/return") && method === "POST")
      return Promise.resolve(respondToReturn());
    if (url.endsWith("/api/lists/list-1/books") && method === "POST")
      return Promise.resolve(respondToAddBooks());
    if (url.includes("/api/lists") && method === "DELETE")
      return Promise.resolve(respondToRemove());
    return Promise.reject(new Error(`unexpected ${method} ${url}`));
  });
  vi.stubGlobal("fetch", fetchMock);
});

function removalReceipts(bookIds: string[]) {
  return {
    bookCount: 0,
    removed: bookIds.length,
    removedItems: bookIds.map((bookId, index) => ({
      bookId,
      position: index + 1,
      returnToken: `return-${bookId}`,
    })),
    unchanged: [],
  };
}

afterEach(() => {
  clearRecoveryFeedback();
  toast.dismiss();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("ListDetailsView", () => {
  it("renders the list header and each book with its position", () => {
    renderView([
      makeCustomListDetail({
        books: {
          items: [
            makeListBookView({ id: "b1", position: 1, title: "Перша" }),
            makeListBookView({ id: "b2", position: 2, title: "Друга" }),
          ],
        },
        name: "Мій список",
      }),
    ]);

    expect(screen.getByRole("heading", { level: 1, name: "Мій список" })).toBeInTheDocument();
    expect(screen.getByText("#1")).toBeInTheDocument();
    expect(screen.getByText("#2")).toBeInTheDocument();
  });

  it("shows the empty state when the list has no books", () => {
    renderView([makeCustomListDetail({ books: { items: [] }, name: "Порожній список" })]);

    expect(screen.getByText("У цьому списку ще немає книг")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Повернутися до списків" })).toBeInTheDocument();
  });

  it("shows the lists art in the empty state of a list with no books", () => {
    renderView([makeCustomListDetail({ books: { items: [] }, name: "Порожній список" })]);

    expect(screen.getByRole("presentation")).toHaveAttribute(
      "src",
      expect.stringContaining("empty-lists.png"),
    );
  });

  it("offers add books once, from the empty state alone, on an account with books", async () => {
    renderView([makeCustomListDetail({ books: { items: [] }, name: "Порожній список" })]);

    expect(await screen.findByText(messages.lists.details.empty.description)).toBeInTheDocument();
    expect(
      screen.getAllByRole("button", { name: messages.lists.details.empty.addBooks }),
    ).toHaveLength(1);
  });

  it("offers the first book on an empty list when the account has no books", async () => {
    libraryTotal = 0;
    renderView([makeCustomListDetail({ books: { items: [] }, name: "Порожній список" })]);

    const links = await screen.findAllByRole("link", {
      name: messages.lists.details.empty.noBooks.cta,
    });

    expect(links.map((link) => link.getAttribute("href"))).toContain("/books/new");
    expect(screen.getByText(messages.lists.details.empty.noBooks.description)).toBeInTheDocument();
  });

  it("offers the first book once, from the empty state alone, when the account has no books", async () => {
    libraryTotal = 0;
    renderView([makeCustomListDetail({ books: { items: [] }, name: "Порожній список" })]);

    await screen.findByText(messages.lists.details.empty.noBooks.description);

    expect(
      screen.getAllByRole("link", { name: messages.lists.details.empty.noBooks.cta }),
    ).toHaveLength(1);
  });

  it("removes a single book by id and offers a return naming its title", async () => {
    renderWithProviders(<Toaster />);
    renderView([
      makeCustomListDetail({
        books: { items: [makeListBookView({ id: "b1", position: 1, title: "Перша" })] },
      }),
    ]);

    await userEvent.click(screen.getByRole("button", { name: "Дії з книгою: Перша" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Прибрати зі списку" }));

    expect(await screen.findByText("Книгу прибрано зі списку")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Повернути книгу «Перша» до списку" }),
    ).toHaveTextContent("Повернути");
    expect(removeRequestBodies()).toEqual([{ bookIds: ["b1"] }]);
  });

  it("renders quick filter counts from quickCounts instead of the loaded books", () => {
    renderQuickFilterList();

    expect(screen.getByRole("radio", { name: "Усі 100" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Не розпочаті 62" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Читаю 4" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Завершені 28" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Улюблені 9" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "У черзі 7" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Частина серії 5" })).toBeInTheDocument();
  });

  it("keeps every empty quick filter enabled and showing its zero", () => {
    renderQuickFilterList({ counts: { all: 12, finished: 3 } });

    expect(screen.getByRole("radio", { name: "Усі 12" })).toBeEnabled();
    expect(screen.getByRole("radio", { name: "Завершені 3" })).toBeEnabled();
    expect(screen.getByRole("radio", { name: "Улюблені 0" })).toBeEnabled();
    expect(screen.getByRole("radio", { name: "У черзі 0" })).toBeEnabled();
    expect(screen.getByRole("radio", { name: "Частина серії 0" })).toBeEnabled();
  });

  it("selects a quick filter that counts nothing", async () => {
    const { events, onUrlUpdate } = trackUrl();
    renderQuickFilterList({ counts: { all: 12 }, onUrlUpdate });

    const inQueue = screen.getByRole("radio", { name: "У черзі 0" });
    await userEvent.click(inQueue);

    expect(lastSearchParams(events).get("inQueue")).toBe("true");
    expect(inQueue).toHaveAttribute("aria-checked", "true");
  });

  it("selects a quick filter and clears the explicit statuses", async () => {
    const { events, onUrlUpdate } = trackUrl();
    renderQuickFilterList({ onUrlUpdate, searchParams: { status: "reading" } });

    const finished = screen.getByRole("radio", { name: "Завершені 28" });
    expect(finished).toHaveAttribute("aria-checked", "false");

    await userEvent.click(finished);

    const params = lastSearchParams(events);
    expect(params.get("tab")).toBe("finished");
    expect(params.getAll("status")).toEqual([]);
  });

  it("swaps one quick filter axis for another instead of stacking them", async () => {
    const { events, onUrlUpdate } = trackUrl();
    renderQuickFilterList({ hasMemory: true, onUrlUpdate, searchParams: { tab: "reading" } });

    await userEvent.click(screen.getByRole("radio", { name: "Улюблені 9" }));
    expect(lastSearchParams(events).get("isFavorite")).toBe("true");
    expect(lastSearchParams(events).get("tab")).toBeNull();

    await userEvent.click(screen.getByRole("radio", { name: "У черзі 7" }));
    expect(lastSearchParams(events).get("inQueue")).toBe("true");
    expect(lastSearchParams(events).get("isFavorite")).toBeNull();

    await userEvent.click(screen.getByRole("radio", { name: "Частина серії 5" }));
    expect(lastSearchParams(events).get("bookType")).toBe("series_part");
    expect(lastSearchParams(events).get("inQueue")).toBeNull();

    await userEvent.click(screen.getByRole("radio", { name: "Усі 100" }));
    expect(lastSearchParams(events).get("bookType")).toBeNull();
  });

  it("highlights the reading chip for the statuses the filters sheet writes", () => {
    renderQuickFilterList({ searchParams: { status: "reading,rereading" } });

    expect(screen.getByRole("radio", { name: "Читаю 4" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("radio", { name: "Усі 100" })).toHaveAttribute("aria-checked", "false");
  });

  it("returns the quick filter to all when explicit statuses are applied", async () => {
    const { events, onUrlUpdate } = trackUrl();
    renderQuickFilterList({ onUrlUpdate, searchParams: { tab: "reading" } });

    await userEvent.click(screen.getByRole("button", { name: FILTER_COPY.trigger }));
    await userEvent.click(screen.getByRole("button", { name: "Завершено" }));
    await userEvent.click(screen.getByRole("button", { name: FILTER_COPY.apply }));

    const params = lastSearchParams(events);
    expect(params.getAll("status")).toEqual(["finished"]);
    expect(params.get("tab")).toBeNull();
  });

  it("leaves the field of the active quick preset out of the filters count", () => {
    renderQuickFilterList({ searchParams: { genre: "fantasy", isFavorite: "true" } });

    expect(
      screen.getByRole("button", { name: translateFilters("triggerCount", { count: 1 }) }),
    ).toBeInTheDocument();
  });

  it("counts favorites and the queue once no quick preset matches them", () => {
    renderQuickFilterList({
      searchParams: { genre: "fantasy", inQueue: "true", isFavorite: "true" },
    });

    expect(
      screen.getByRole("button", { name: translateFilters("triggerCount", { count: 3 }) }),
    ).toBeInTheDocument();
  });

  it("names the no-ownership option for a list instead of as unspecified", async () => {
    renderQuickFilterList();

    await userEvent.click(screen.getByRole("button", { name: FILTER_COPY.trigger }));
    const sheet = await screen.findByRole("dialog", { name: FILTER_COPY.title });

    expect(
      within(sheet).getByRole("button", { name: messages.lists.details.filters.ownership.none }),
    ).toBeInTheDocument();
    expect(
      within(sheet).queryByRole("button", { name: messages.books.ownershipStatus.options.none }),
    ).not.toBeInTheDocument();
  });

  it("offers a filter reset instead of a search reset when filters emptied the page", () => {
    renderView(
      [
        makeCustomListDetail({
          bookCount: 12,
          books: { items: [], totalCount: 0 },
          quickCounts: quickCounts({ all: 12, finished: 3, not_started: 8, reading: 1 }),
        }),
      ],
      { searchParams: { genre: "fantasy", q: "толкін" } },
    );

    const activeFilters = within(screen.getByRole("group", { name: FILTER_COPY.activeLabel }));
    expect(activeFilters.getAllByRole("button", { name: FILTER_COPY.clearAll })).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: FILTER_COPY.clearAll })).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: SEARCH_CLEAR })).toHaveLength(1);
  });

  it("offers a search reset when only the search emptied the page", () => {
    renderView(
      [
        makeCustomListDetail({
          bookCount: 12,
          books: { items: [], totalCount: 0 },
          quickCounts: quickCounts({ all: 12, finished: 3, not_started: 8, reading: 1 }),
        }),
      ],
      { searchParams: { q: "толкін" } },
    );

    expect(screen.getAllByRole("button", { name: SEARCH_CLEAR })).toHaveLength(2);
    expect(screen.queryByRole("button", { name: FILTER_COPY.clearAll })).not.toBeInTheDocument();
  });

  it("names the search field after the books it searches", () => {
    renderPopulatedList();

    expect(screen.getByRole("textbox", { name: SEARCH_LABEL })).toBeInTheDocument();
  });

  it("resets quick status, search and filters at once and keeps sort and view", async () => {
    const { events, onUrlUpdate } = trackUrl();
    renderQuickFilterList({
      hasMemory: true,
      onUrlUpdate,
      searchParams: {
        genre: "fantasy",
        q: "толкін",
        sort: "title_asc",
        tab: "reading",
        view: "list",
      },
    });

    const activeFilters = within(screen.getByRole("group", { name: FILTER_COPY.activeLabel }));
    await userEvent.click(activeFilters.getByRole("button", { name: FILTER_COPY.clearAll }));

    expect(events.map((event) => Object.fromEntries(event.searchParams))).toEqual([
      { sort: "title_asc", view: "list" },
    ]);
    expect(screen.getByRole("radio", { name: `${QUICK_COPY.all} 100` })).toBeChecked();
    expect(screen.getByRole("textbox", { name: SEARCH_LABEL })).toHaveValue("");
  });

  it("returns an emptied quick status to all and keeps sort and view", async () => {
    const { events, onUrlUpdate } = trackUrl();
    renderView(
      [
        makeCustomListDetail({
          bookCount: 12,
          books: { items: [], totalCount: 0 },
          quickCounts: quickCounts({ all: 12, finished: 3, not_started: 9 }),
        }),
      ],
      {
        hasMemory: true,
        onUrlUpdate,
        searchParams: { sort: "title_asc", tab: "reading", view: "list" },
      },
    );

    await userEvent.click(screen.getByRole("button", { name: FILTER_COPY.clearAll }));

    expect(events.map((event) => Object.fromEntries(event.searchParams))).toEqual([
      { sort: "title_asc", view: "list" },
    ]);
    expect(screen.getByRole("radio", { name: `${QUICK_COPY.all} 12` })).toBeChecked();
  });

  it("clears a search inside a quick status from the results line", async () => {
    const { events, onUrlUpdate } = trackUrl();
    renderQuickFilterList({
      hasMemory: true,
      onUrlUpdate,
      searchParams: { q: "толкін", tab: "reading" },
    });

    await userEvent.click(screen.getByRole("button", { name: FILTER_COPY.clearAll }));

    expect(events.map((event) => Object.fromEntries(event.searchParams))).toEqual([{}]);
    expect(screen.getByRole("radio", { name: `${QUICK_COPY.all} 100` })).toBeChecked();
  });
});

describe("ListDetailsView statistics cards", () => {
  it("renders the four cards from the overview", async () => {
    renderPopulatedList();

    expect(await screen.findByText("Усього книг")).toBeInTheDocument();
    expect(screen.getByText("У черзі читання")).toBeInTheDocument();
    expect(screen.getByText("Є у власності")).toBeInTheDocument();

    expect(screen.getByText("Від 8 різних авторів")).toBeInTheDocument();
    expect(screen.getByText("20% усієї добірки")).toBeInTheDocument();
    expect(screen.getByText("17 книг ще не додано до черги")).toBeInTheDocument();
    expect(screen.getByText("8 книг ще не у власності")).toBeInTheDocument();
  });

  it("switches to the empty captions when nothing is finished, queued or owned", async () => {
    respondToOverview = () =>
      jsonResponse(makeListOverviewView({ finishedCount: 0, inQueueCount: 0, ownedCount: 0 }));
    renderPopulatedList();

    expect(await screen.findByText("Ще жодної завершеної книги")).toBeInTheDocument();
    expect(screen.getByText("Жодної книги ще не заплановано")).toBeInTheDocument();
    expect(screen.getByText("Жодної книги ще немає у власності")).toBeInTheDocument();
  });

  it("switches to the full captions when the whole list is queued and owned", async () => {
    respondToOverview = () =>
      jsonResponse(makeListOverviewView({ inQueueCount: 20, ownedCount: 20 }));
    renderPopulatedList();

    expect(await screen.findByText("Уся добірка вже запланована")).toBeInTheDocument();
    expect(screen.getByText("Уся добірка у власності")).toBeInTheDocument();
  });

  it("renders no cards at all when the overview counts no books", async () => {
    respondToOverview = () =>
      jsonResponse(
        makeListOverviewView({
          distinctAuthorsCount: 0,
          finishedCount: 0,
          genresCount: 0,
          inQueueCount: 0,
          ownedCount: 0,
          pagesKnownCount: 0,
          seriesCount: 0,
          soloCount: 0,
          topGenres: [],
          totalBooks: 0,
          totalPages: 0,
        }),
      );
    const { queryClient } = renderPopulatedList();

    await waitFor(() =>
      expect(queryClient.getQueryData(listKeys.overview("list-1"))).toBeDefined(),
    );

    expect(screen.queryByText("Усього книг")).not.toBeInTheDocument();
    expect(screen.queryByText("У черзі читання")).not.toBeInTheDocument();
    expect(screen.queryByText("Є у власності")).not.toBeInTheDocument();
    expect(screen.queryByText("Ще жодної завершеної книги")).not.toBeInTheDocument();
  });
});

describe("ListDetailsView mobile overview", () => {
  it("condenses the statistics into compact tiles next to the overview trigger", async () => {
    renderPopulatedList();

    expect(await screen.findByText("Книг")).toBeInTheDocument();
    expect(screen.getByText("Є вдома")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Огляд добірки" })).toBeInTheDocument();
  });

  it("moves the sidebar blocks into the overview panel", async () => {
    stubMobileViewport();
    respondToRelated = () =>
      jsonResponse({
        lists: [makeRelatedListView({ id: "33333333-3333-4333-8333-333333333331", name: "Осінь" })],
      });
    renderPopulatedList();

    await userEvent.click(await screen.findByRole("button", { name: "Огляд добірки" }));

    const panel = within(await screen.findByRole("dialog", { name: "Огляд добірки" }));

    expect(panel.getByText("Детальна статистика")).toBeInTheDocument();
    expect(panel.getByText("Про добірку")).toBeInTheDocument();

    await userEvent.click(panel.getByRole("radio", { name: "Схожі 1" }));

    expect(panel.getByRole("link", { name: /Осінь/ })).toBeInTheDocument();
  });
});

describe("ListDetailsView sidebar", () => {
  it("hides the currently reading block when nothing is being read", async () => {
    const { queryClient } = renderPopulatedList();

    await waitFor(() =>
      expect(queryClient.getQueryData(listKeys.overview("list-1"))).toBeDefined(),
    );

    expect(screen.queryByText("Зараз читаються")).not.toBeInTheDocument();
  });

  it("shows the reading position, a labelled progress bar and the other readers count", async () => {
    respondToOverview = () =>
      jsonResponse(
        makeListOverviewView({
          currentlyReading: {
            book: makeListBookView({
              id: "b9",
              pagesCount: 320,
              readingProgress: {
                abandonedAt: null,
                currentPage: 128,
                finishedAt: null,
                impression: null,
                lastProgressUpdateAt: null,
                note: null,
                pausedAt: null,
                rating: null,
                startedAt: "2026-02-01",
              },
              title: "Час убивць",
            }),
            othersCount: 2,
          },
        }),
      );
    renderPopulatedList();

    expect(await sidebar().findByText("Час убивць")).toBeInTheDocument();
    expect(sidebar().getByText("стор. 128 з 320 · 40%")).toBeInTheDocument();
    expect(sidebar().getByRole("progressbar")).toHaveAttribute("aria-valuenow", "40");
    expect(sidebar().getByText("Ще 2 книги читаються")).toBeInTheDocument();
  });

  it("omits the percent and the other readers count when the page total is unknown", async () => {
    respondToOverview = () =>
      jsonResponse(
        makeListOverviewView({
          currentlyReading: {
            book: makeListBookView({
              id: "b9",
              pagesCount: null,
              readingProgress: {
                abandonedAt: null,
                currentPage: 128,
                finishedAt: null,
                impression: null,
                lastProgressUpdateAt: null,
                note: null,
                pausedAt: null,
                rating: null,
                startedAt: "2026-02-01",
              },
              title: "Час убивць",
            }),
            othersCount: 0,
          },
        }),
      );
    renderPopulatedList();

    expect(await sidebar().findByText("стор. 128")).toBeInTheDocument();
    expect(sidebar().queryByText(/40%/)).not.toBeInTheDocument();
    expect(sidebar().queryByRole("progressbar")).not.toBeInTheDocument();
    expect(sidebar().queryByText(/Ще \d+ книг/)).not.toBeInTheDocument();
  });

  it("clarifies the page total only while some books have no page count", async () => {
    respondToOverview = () => jsonResponse(makeListOverviewView({ pagesKnownCount: 17 }));
    renderPopulatedList();

    expect(await sidebar().findByText("7 840 сторінок")).toBeInTheDocument();
    expect(sidebar().getByText("Для 17 із 20 книг")).toBeInTheDocument();
    expect(sidebar().getByText("6 жанрів")).toBeInTheDocument();
    expect(sidebar().getByText("2 серії · 18 окремих книг")).toBeInTheDocument();
  });

  it("drops the page clarification once every book has a page count", async () => {
    renderPopulatedList();

    expect(await sidebar().findByText("7 840 сторінок")).toBeInTheDocument();
    expect(sidebar().queryByText(/Для \d+ із/)).not.toBeInTheDocument();
  });

  it("hides the related lists block when nothing is shared", async () => {
    const { queryClient } = renderPopulatedList();

    await waitFor(() => expect(queryClient.getQueryData(listKeys.related("list-1"))).toBeDefined());

    expect(screen.queryByText("Спільні книги з іншими списками")).not.toBeInTheDocument();
  });

  it("expands the related lists inside the block instead of navigating away", async () => {
    respondToRelated = () =>
      jsonResponse({
        lists: [
          makeRelatedListView({ id: "33333333-3333-4333-8333-333333333331", name: "Осінь" }),
          makeRelatedListView({ id: "33333333-3333-4333-8333-333333333332", name: "Зима" }),
          makeRelatedListView({ id: "33333333-3333-4333-8333-333333333333", name: "Весна" }),
          makeRelatedListView({
            bookCount: 8,
            id: "33333333-3333-4333-8333-333333333334",
            name: "Літо",
            sharedCount: 6,
          }),
        ],
      });
    renderPopulatedList();

    expect(await sidebar().findByRole("link", { name: /Осінь/ })).toBeInTheDocument();
    expect(sidebar().queryByRole("link", { name: /Літо/ })).not.toBeInTheDocument();

    await userEvent.click(sidebar().getByRole("button", { name: "Показати всі (4)" }));

    const summerRow = sidebar().getByRole("link", { name: /Літо/ });
    expect(summerRow).toHaveAttribute("href", "/lists/33333333-3333-4333-8333-333333333334");
    expect(summerRow).toHaveTextContent("6 спільних книг з 8");
    expect(sidebar().getByRole("button", { name: "Згорнути" })).toBeInTheDocument();
  });
});

describe("ListDetailsView manual order", () => {
  async function openBookMenu(title: string) {
    await userEvent.click(screen.getByRole("button", { name: `Дії з книгою: ${title}` }));
  }

  function moveItems() {
    return {
      down: screen.getByRole("menuitem", { name: /^Перемістити нижче/ }),
      up: screen.getByRole("menuitem", { name: /^Перемістити вище/ }),
    };
  }

  it("keeps the handle and the move actions available under the default sort", async () => {
    renderTwoBookList();

    expect(
      screen.getByRole("button", { name: /^Змінити порядок книги «Друга»/u }),
    ).toBeInTheDocument();

    await openBookMenu("Друга");

    expect(moveItems().up).not.toHaveAttribute("aria-disabled", "true");
    expect(moveItems().down).toHaveAttribute("aria-disabled", "true");
    expect(moveItems().down).toHaveTextContent("Це останній елемент");
  });

  it("hides the move actions while a search is active", async () => {
    renderTwoBookList({ searchParams: { q: "толкін" } });

    expect(
      screen.queryByRole("button", { name: /^Змінити порядок книги «Друга»/u }),
    ).not.toBeInTheDocument();

    await openBookMenu("Друга");

    expect(await screen.findByRole("menuitem", { name: "Прибрати зі списку" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: /^Перемістити/ })).not.toBeInTheDocument();
  });

  it("hides the move actions while a filter is active", async () => {
    renderTwoBookList({ searchParams: { genre: "fantasy" } });

    expect(
      screen.queryByRole("button", { name: /^Змінити порядок книги «Друга»/u }),
    ).not.toBeInTheDocument();

    await openBookMenu("Друга");

    expect(await screen.findByRole("menuitem", { name: "Прибрати зі списку" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: /^Перемістити/ })).not.toBeInTheDocument();
  });

  it("hides the move actions under any sort other than the position", async () => {
    renderTwoBookList({ searchParams: { sort: "title_asc" } });

    expect(
      screen.queryByRole("button", { name: /^Змінити порядок книги «Друга»/u }),
    ).not.toBeInTheDocument();

    await openBookMenu("Друга");

    expect(await screen.findByRole("menuitem", { name: "Прибрати зі списку" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: /^Перемістити/ })).not.toBeInTheDocument();
  });

  it("announces the new position after a move", async () => {
    renderTwoBookList();

    await openBookMenu("Друга");
    await userEvent.click(screen.getByRole("menuitem", { name: "Перемістити вище" }));

    expect(
      await screen.findByText("Книгу «Друга» переміщено на позицію 1 з 2"),
    ).toBeInTheDocument();
  });
});

describe("ListDetailsView bulk selection", () => {
  async function enterSelection() {
    await userEvent.click(screen.getByRole("button", { name: "Вибрати" }));
  }

  it("turns the selection toggle into Done and shows no bar until a book is picked", async () => {
    renderTwoBookList();

    await enterSelection();

    expect(screen.getByRole("button", { name: SELECTION_COPY.done })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: SELECTION_COPY.enter })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: SELECTION_COPY.region })).not.toBeInTheDocument();
  });

  it("selects only the loaded books of a longer list", async () => {
    renderView([
      makeCustomListDetail({
        bookCount: 20,
        books: {
          items: [
            makeListBookView({ id: "b1", position: 1, title: "Перша" }),
            makeListBookView({ id: "b2", position: 2, title: "Друга" }),
          ],
          totalCount: 20,
        },
        quickCounts: quickCounts({ all: 20, not_started: 20 }),
      }),
    ]);

    await enterSelection();
    await userEvent.click(screen.getByRole("checkbox", { name: "Вибрати книгу: Перша" }));

    expect(screen.getByText("Вибрано книг: 1")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("checkbox", { name: "Вибрати всі завантажені (2)" }));

    expect(screen.getByText("Вибрано книг: 2")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Зняти вибір із завантажених (2)" })).toBeChecked();
  });

  it("keeps the selected book when the filter no longer shows it", async () => {
    const book = {
      first: makeListBookView({ id: "b1", position: 1, title: "Перша" }),
      second: makeListBookView({ id: "b2", position: 2, title: "Друга" }),
    };
    const listOf = (items: ListBookView[]) => (
      <NuqsTestingAdapter hasMemory>
        <ListSelectionProvider listId="list-1">
          <ListDetailsView
            id="list-1"
            isFetching={false}
            isRefreshing={false}
            loadMoreState="none"
            onLoadMore={vi.fn()}
            pages={[
              makeCustomListDetail({
                bookCount: 2,
                books: { items, totalCount: items.length },
                quickCounts: quickCounts({ all: 2, finished: 1, not_started: 1 }),
              }),
            ]}
          />
        </ListSelectionProvider>
      </NuqsTestingAdapter>
    );
    const view = renderWithProviders(listOf([book.first, book.second]));
    await enterSelection();
    await userEvent.click(screen.getByRole("checkbox", { name: "Вибрати книгу: Перша" }));

    await userEvent.click(screen.getByRole("radio", { name: "Завершені 1" }));
    view.rerender(listOf([book.second]));

    expect(await screen.findByText("Поза завантаженими: 1")).toBeInTheDocument();
    expect(screen.getByText("Вибрано книг: 1")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Вибрати книгу: Друга" })).not.toBeChecked();
  });

  it("keeps the failed book selected after a partial favorite and retries only it for the same list", async () => {
    const bookIds = {
      changed: "aaaaaaaa-aaaa-4aaa-8aaa-000000000001",
      failed: "aaaaaaaa-aaaa-4aaa-8aaa-000000000002",
    };
    const favoriteBodies: unknown[] = [];
    const favoriteAnswers = [
      {
        affected: 1,
        items: [
          { bookId: bookIds.changed, outcome: "succeeded" },
          { bookId: bookIds.failed, outcome: "failed" },
        ],
      },
      { affected: 1, items: [{ bookId: bookIds.failed, outcome: "succeeded" }] },
    ];
    const answerOthers = fetchMock.getMockImplementation();
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      if (!String(input).endsWith("/api/books/bulk/favorite")) return answerOthers?.(input, init);
      favoriteBodies.push(JSON.parse(String(init?.body)));
      return Promise.resolve(jsonResponse(favoriteAnswers.shift()));
    });
    renderWithProviders(<Toaster />);
    renderView([
      makeCustomListDetail({
        bookCount: 2,
        books: {
          items: [
            makeListBookView({ id: bookIds.changed, position: 1, title: "Перша" }),
            makeListBookView({ id: bookIds.failed, position: 2, title: "Друга" }),
          ],
          totalCount: 2,
        },
        quickCounts: quickCounts({ all: 2, not_started: 2 }),
      }),
    ]);

    await enterSelection();
    await userEvent.click(screen.getByRole("checkbox", { name: "Вибрати книгу: Перша" }));
    await userEvent.click(screen.getByRole("checkbox", { name: "Вибрати книгу: Друга" }));
    await chooseFromMore(BULK_COPY.addFavorite);

    expect(await screen.findByText("Змінено: 1 · Помилки: 1")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Вибрати книгу: Перша" })).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Вибрати книгу: Друга" })).toBeChecked();

    await userEvent.click(screen.getByRole("button", { name: RESULT_COPY.review }));
    await userEvent.click(await screen.findByRole("button", { name: "Повторити невдалі (1)" }));

    await waitFor(() =>
      expect(favoriteBodies).toEqual([
        {
          bookIds: [bookIds.changed, bookIds.failed],
          isFavorite: true,
          sourceListId: "list-1",
        },
        { bookIds: [bookIds.failed], isFavorite: true, sourceListId: "list-1" },
      ]),
    );
    await waitFor(() =>
      expect(screen.queryByRole("region", { name: SELECTION_COPY.region })).not.toBeInTheDocument(),
    );
  });

  it("keeps the selection when the picked book is still being moved", async () => {
    const answerOthers = fetchMock.getMockImplementation();
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) =>
      String(input).includes("/position")
        ? new Promise(() => undefined)
        : answerOthers?.(input, init),
    );
    renderWithProviders(<Toaster />);
    renderTwoBookList();
    await userEvent.click(screen.getByRole("button", { name: "Дії з книгою: Друга" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Перемістити вище" }));

    await enterSelection();
    await userEvent.click(screen.getByRole("checkbox", { name: "Вибрати книгу: Друга" }));
    await chooseFromMore(BULK_COPY.removeFromList);

    expect(await screen.findByText(RESULT_COPY.busy)).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Вибрати книгу: Друга" })).toBeChecked();
    expect(removeRequestBodies()).toEqual([]);
  });

  it("reports a failed return after the bulk remove has closed the selection bar", async () => {
    respondToReturn = () => jsonResponse({ message: "boom" }, 500);
    renderWithProviders(<Toaster />);
    renderTwoBookList({ hasMemory: true });

    await enterSelection();
    await userEvent.click(screen.getByRole("checkbox", { name: "Вибрати книгу: Перша" }));
    await userEvent.click(screen.getByRole("checkbox", { name: "Вибрати книгу: Друга" }));
    await chooseFromMore(BULK_COPY.removeFromList);

    expect(await screen.findByText("2 книги прибрано зі списку")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole("region", { name: SELECTION_COPY.region })).not.toBeInTheDocument(),
    );

    await userEvent.click(screen.getByRole("button", { name: "Повернути 2 книги до списку" }));

    expect(await screen.findByText(messages.common.outcome.unknownTitle)).toBeInTheDocument();
  });
});

describe("ListDetailsView return after removal", () => {
  const FIVE_TITLES = ["Перша", "Друга", "Третя", "Четверта", "П’ята"] as const;

  function renderListOf(titles: readonly string[]) {
    return renderView(
      [
        makeCustomListDetail({
          bookCount: titles.length,
          books: {
            items: titles.map((title, index) =>
              makeListBookView({ id: `b${index + 1}`, position: index + 1, title }),
            ),
            totalCount: titles.length,
          },
          quickCounts: quickCounts({ all: titles.length, not_started: titles.length }),
        }),
      ],
      { hasMemory: true },
    );
  }

  async function removeSecondBookAndReturn() {
    respondToRemoval = () => ({
      bookCount: 2,
      removed: 1,
      removedItems: [{ bookId: "b2", position: 2, returnToken: "return-b2" }],
      unchanged: [],
    });
    renderWithProviders(<Toaster />);
    renderListOf(FIVE_TITLES.slice(0, 3));
    await userEvent.click(screen.getByRole("button", { name: "Дії з книгою: Друга" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Прибрати зі списку" }));
    await userEvent.click(
      await screen.findByRole("button", { name: "Повернути книгу «Друга» до списку" }),
    );
  }

  function returnResult(overrides: Record<string, unknown>) {
    return jsonResponse({
      alreadyPresent: [],
      bookCount: 3,
      rejected: [],
      returned: [],
      ...overrides,
    });
  }

  async function removeSelected(titles: readonly string[]) {
    await userEvent.click(screen.getByRole("button", { name: "Вибрати" }));
    for (const title of titles) {
      await userEvent.click(screen.getByRole("checkbox", { name: `Вибрати книгу: ${title}` }));
    }
    await chooseFromMore(BULK_COPY.removeFromList);
  }

  it("returns exactly the removed items with their tokens", async () => {
    await removeSecondBookAndReturn();

    await waitFor(() =>
      expect(returnRequestBodies()).toEqual([
        { items: [{ bookId: "b2", returnToken: "return-b2" }] },
      ]),
    );
  });

  it("confirms the return without a position note when the book is back where it was", async () => {
    respondToReturn = () => returnResult({ returned: [{ bookId: "b2", position: 2 }] });

    await removeSecondBookAndReturn();

    expect(await screen.findByText("Книгу повернуто до списку")).toBeInTheDocument();
    expect(screen.queryByText(/Тепер вона на позиції/)).not.toBeInTheDocument();
  });

  it("names the new position when the list changed before the return", async () => {
    respondToReturn = () => returnResult({ returned: [{ bookId: "b2", position: 1 }] });

    await removeSecondBookAndReturn();

    expect(await screen.findByText("Книгу повернуто до списку")).toBeInTheDocument();
    expect(screen.getByText("Тепер вона на позиції 1, бо список змінився")).toBeInTheDocument();
  });

  it("keeps the return on offer while another write holds the book", async () => {
    respondToReturn = () => jsonResponse({ message: "locked" }, 423);
    await removeSecondBookAndReturn();
    expect(await screen.findByText(messages.common.outcome.busy)).toBeInTheDocument();

    respondToReturn = () => returnResult({ returned: [{ bookId: "b2", position: 2 }] });
    await userEvent.click(
      await screen.findByRole("button", { name: "Повернути книгу «Друга» до списку" }),
    );

    expect(await screen.findByText("Книгу повернуто до списку")).toBeInTheDocument();
  });

  it("says the book is already in the list when someone added it back meanwhile", async () => {
    respondToReturn = () => returnResult({ alreadyPresent: [{ bookId: "b2" }] });

    await removeSecondBookAndReturn();

    expect(await screen.findByText("Книга вже є у списку")).toBeInTheDocument();
  });

  it.each(["expired", "stale", "consumed"])(
    "says the book can no longer be returned when its token is %s",
    async (reason) => {
      respondToReturn = () => returnResult({ rejected: [{ bookId: "b2", reason }] });

      await removeSecondBookAndReturn();

      expect(await screen.findByText("Книгу вже не можна повернути")).toBeInTheDocument();
    },
  );

  it("reports an unknown outcome when the return answers 500", async () => {
    respondToReturn = () => jsonResponse({ message: "boom" }, 500);

    await removeSecondBookAndReturn();

    expect(await screen.findByText(messages.common.outcome.unknownTitle)).toBeInTheDocument();
  });

  it("reports a partial bulk removal and lets absent and unavailable books leave the selection", async () => {
    respondToRemoval = () => ({
      bookCount: 2,
      removed: 3,
      removedItems: ["b1", "b2", "b3"].map((bookId, index) => ({
        bookId,
        position: index + 1,
        returnToken: `return-${bookId}`,
      })),
      unchanged: [
        { bookId: "b4", reason: "already_absent" },
        { bookId: "b5", reason: "unavailable" },
      ],
    });
    renderWithProviders(<Toaster />);
    renderListOf(FIVE_TITLES);

    await removeSelected(FIVE_TITLES);

    expect(await screen.findByText("Прибрано 3 з 5 книг")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole("region", { name: SELECTION_COPY.region })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("button", { name: SELECTION_COPY.done })).toBeInTheDocument();
    for (const title of FIVE_TITLES) {
      expect(screen.getByRole("checkbox", { name: `Вибрати книгу: ${title}` })).not.toBeChecked();
    }
  });

  it("offers no return when the bulk removal removed nothing", async () => {
    respondToRemoval = (bookIds) => ({
      bookCount: 2,
      removed: 0,
      removedItems: [],
      unchanged: bookIds.map((bookId) => ({ bookId, reason: "already_absent" })),
    });
    renderWithProviders(<Toaster />);
    renderListOf(FIVE_TITLES.slice(0, 2));

    await removeSelected(FIVE_TITLES.slice(0, 2));

    expect(await screen.findByText("Жодної книги не прибрано")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Повернути/ })).not.toBeInTheDocument();
  });
});

describe("ListDetailsView focus after a single removal", () => {
  const books = {
    first: makeListBookView({ id: "b1", position: 1, title: "Перша" }),
    second: makeListBookView({ id: "b2", position: 2, title: "Друга" }),
  };

  function actionsOf(title: string) {
    return screen.getByRole("button", { name: `Дії з книгою: ${title}` });
  }

  function viewOf(items: ListBookView[]) {
    return (
      <NuqsTestingAdapter>
        <ListSelectionProvider listId="list-1">
          <ListDetailsView
            id="list-1"
            isFetching={false}
            isRefreshing={false}
            loadMoreState="none"
            onLoadMore={vi.fn()}
            pages={[makeCustomListDetail({ books: { items, totalCount: items.length } })]}
          />
        </ListSelectionProvider>
      </NuqsTestingAdapter>
    );
  }

  async function removeThroughMenu(title: string) {
    await userEvent.click(actionsOf(title));
    await userEvent.click(screen.getByRole("menuitem", { name: "Прибрати зі списку" }));
    await waitFor(() => expect(removeRequestBodies()).toHaveLength(1));
    await waitFor(() => expect(actionsOf(title)).toHaveFocus());
  }

  afterEach(() => {
    useListHeadingFocusStore.setState({ listId: null });
  });

  it("moves focus to the actions of the next book", async () => {
    const view = renderWithProviders(viewOf([books.first, books.second]));

    await removeThroughMenu("Перша");
    view.rerender(viewOf([books.second]));

    await waitFor(() => expect(actionsOf("Друга")).toHaveFocus());
    expect(useListHeadingFocusStore.getState().listId).toBeNull();
  });

  it("moves focus to the actions of the previous book when the last one is removed", async () => {
    const view = renderWithProviders(viewOf([books.first, books.second]));

    await removeThroughMenu("Друга");
    view.rerender(viewOf([books.first]));

    await waitFor(() => expect(actionsOf("Перша")).toHaveFocus());
  });

  it("asks for the list heading when the only book is removed", async () => {
    const view = renderWithProviders(viewOf([books.first]));

    await removeThroughMenu("Перша");
    view.rerender(viewOf([]));

    await waitFor(() => expect(useListHeadingFocusStore.getState().listId).toBe("list-1"));
  });
});
