import "@testing-library/jest-dom/vitest";

import type { DedicationsQuickCounts, GenreView } from "@app/shared";
import type { ReactNode } from "react";

import { createTranslator } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import {
  mockIntersectionObserver,
  renderWithProviders,
  screen,
  userEvent,
  waitFor,
  within,
} from "@/test-utils";

import { dedicationKeys } from "../api/dedication-keys";
import { makeDedicationBook, makeDedicationsSummary } from "../model/dedications.fixtures";
import { DedicationsView } from "./dedications-view";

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

type PageBody = {
  items: ReturnType<typeof makeDedicationBook>[];
  page?: number;
  pagesCount?: number;
  totalCount?: number;
};

let respondToList: (url: string) => Promise<Response> | Response;
let respondToQuickCounts: (url: URL) => Promise<Response>;
let respondToSummary: () => Response;
let respondToUpdate: () => Response;
let libraryBooks: ReturnType<typeof makeDedicationBook>[];
let respondToLibraryBooks: () => Promise<Response>;
let genreCatalog: GenreView[];

const copy = messages.dedications;

const COLLECTION = messages.common.collection;

const CONTENT_STATE = messages.common.contentState;

const FILTERS = messages.common.filters;

const translateResults = createTranslator({
  locale: "uk",
  messages,
  namespace: "dedications.results",
});

const translateFilters = createTranslator({ locale: "uk", messages, namespace: "common.filters" });

const translateToolbar = createTranslator({
  locale: "uk",
  messages,
  namespace: "dedications.toolbar",
});

const GENRES = {
  fantasy: {
    groupKey: "fiction",
    groupName: "Художня література",
    id: "genre-fantasy",
    isDefault: true,
    key: "fantasy",
    name: "Фентезі",
  },
  romance: {
    groupKey: "fiction",
    groupName: "Художня література",
    id: "genre-romance",
    isDefault: true,
    key: "romance",
    name: "Романтика",
  },
} as const satisfies Record<string, GenreView>;

function chip(name: string): HTMLElement {
  const match = screen
    .getAllByRole("radio")
    .find((radio) => radio.firstChild?.textContent === name);
  if (match === undefined) throw new Error(`No quick filter chip ${name}`);
  return match;
}

const viewport = mockIntersectionObserver();

function firstListUrl(): string {
  const url = listUrls()[0];
  if (url === undefined) throw new Error("no dedications list request was made");
  return url;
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

function listUrls(): string[] {
  return fetchMock.mock.calls
    .map(([url]) => String(url))
    .filter(
      (url) =>
        url.includes("/api/books/dedications") &&
        !url.includes("/summary") &&
        !url.includes("/quick-counts"),
    );
}

function pageResponse({ items, page = 1, pagesCount = 1, totalCount }: PageBody): Response {
  return jsonResponse({
    items,
    page,
    pagesCount,
    pageSize: 12,
    totalCount: totalCount ?? items.length,
  });
}

function quickCountRequests(): URL[] {
  return fetchMock.mock.calls
    .map(([input]) => new URL(String(input), "http://localhost"))
    .filter((url) => url.pathname === "/api/books/dedications/quick-counts");
}

function quickCounts(overrides: Partial<DedicationsQuickCounts> = {}): DedicationsQuickCounts {
  return { all: 9, favorites: 3, finished: 4, unfinished: 5, ...overrides };
}

function renderView(search = "") {
  return renderWithProviders(
    <NuqsTestingAdapter hasMemory searchParams={search}>
      <DedicationsView />
    </NuqsTestingAdapter>,
  );
}

function requestedPageNumber(url: string): number {
  return Number(new URL(url, "http://localhost").searchParams.get("pageNumber") ?? 1);
}

beforeEach(() => {
  respondToList = () => pageResponse({ items: [makeDedicationBook()] });
  respondToQuickCounts = () => Promise.resolve(jsonResponse(quickCounts()));
  respondToSummary = () => jsonResponse(makeDedicationsSummary());
  respondToUpdate = () => jsonResponse(makeDedicationBook());
  libraryBooks = [makeDedicationBook()];
  respondToLibraryBooks = () => Promise.resolve(pageResponse({ items: libraryBooks }));
  genreCatalog = [];

  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? "GET").toUpperCase();
    if (method === "PATCH") return Promise.resolve(respondToUpdate());
    if (url.includes("/api/books/dedications/summary")) return Promise.resolve(respondToSummary());
    if (url.includes("/api/books/dedications/quick-counts")) {
      return respondToQuickCounts(new URL(url, "http://localhost"));
    }
    if (url.includes("/api/books/dedications")) return Promise.resolve(respondToList(url));
    if (url.includes("/api/books/overview")) {
      return Promise.resolve(jsonResponse(libraryOverview(libraryBooks.length)));
    }
    if (url.includes("/api/books?")) return respondToLibraryBooks();
    if (url.includes("/api/genres")) return Promise.resolve(jsonResponse(genreCatalog));
    return Promise.reject(new Error(`unexpected ${method} ${url}`));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("DedicationsView", () => {
  it("renders the page heading and subtitle", async () => {
    renderView();

    expect(await screen.findByRole("heading", { level: 1, name: "Присвяти" })).toBeInTheDocument();
    expect(
      screen.getByText(
        "Авторські присвяти з книг, які ви додали до своєї бібліотеки. Маленькі слова, з яких починається велика історія.",
      ),
    ).toBeInTheDocument();
  });

  it("asks the server for the defaults on first load", async () => {
    renderView();

    await waitFor(() => expect(listUrls()).toHaveLength(1));

    const url = firstListUrl();
    expect(url).toContain("filter=all");
    expect(url).toContain("sort=newest");
    expect(url).toContain("pageNumber=1");
    expect(url).toContain("pageSize=12");
  });

  it("pushes the favorites filter from the URL to the server", async () => {
    renderView("?filter=favorites");

    await waitFor(() => expect(listUrls()).toHaveLength(1));
    expect(listUrls()[0]).toContain("filter=favorites");
  });

  it("pushes the search, genre and sort from the URL to the server", async () => {
    renderView("?search=%D0%BC%D1%80%D1%96%D1%8F&genre=romance&sort=author_asc");

    await waitFor(() => expect(listUrls()).toHaveLength(1));

    const url = firstListUrl();
    expect(url).toContain("genre=romance");
    expect(url).toContain("sort=author_asc");
    expect(decodeURIComponent(url)).toContain("q=мрія");
  });

  it("shows the empty state when the user has no dedications at all", async () => {
    respondToList = () => pageResponse({ items: [] });
    respondToSummary = () =>
      jsonResponse(
        makeDedicationsSummary({
          availableGenres: [],
          favoriteCount: 0,
          finishedCount: 0,
          topAuthor: null,
          topGenre: null,
          totalCount: 0,
          unfinishedCount: 0,
        }),
      );
    renderView();

    expect(await screen.findByText(copy.empty.title)).toBeInTheDocument();
    expect(
      screen.getAllByRole("presentation").map((image) => image.getAttribute("src")),
    ).toContainEqual(expect.stringContaining("empty-dedications.png"));
  });

  it("shows the no-results state when filters exclude everything", async () => {
    respondToList = () => pageResponse({ items: [], totalCount: 0 });
    renderView("?filter=favorites");

    expect(await screen.findByText(CONTENT_STATE.filters.title)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: CONTENT_STATE.resetFilters })).toBeInTheDocument();
  });

  it("offers to clear all criteria when a search and a filter exclude everything together", async () => {
    respondToList = () => pageResponse({ items: [], totalCount: 0 });
    renderView("?filter=favorites&search=mria");

    expect(await screen.findByText(copy.noResults.title)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: CONTENT_STATE.clearAllCriteria }));

    await waitFor(() => expect(listUrls().at(-1)).toContain("filter=all"));
    expect(listUrls().at(-1)).not.toContain("q=");
  });

  it("shows the error state when the list request fails", async () => {
    respondToList = () => jsonResponse({ message: "boom" }, 500);
    renderView();

    expect(await screen.findByText("Не вдалося завантажити присвяти")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Спробувати ще раз/ })).toBeInTheDocument();
  });

  it("keeps the search, sort and filters reachable when the first load fails with a filter applied", async () => {
    respondToList = () => jsonResponse({ message: "boom" }, 500);
    renderView("?filter=favorites");

    expect(await screen.findByText("Не вдалося завантажити присвяти")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: copy.toolbar.searchLabel })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: COLLECTION.sort.label })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: FILTERS.trigger })).toBeInTheDocument();
  });

  it("hides the toolbar and keeps the summary when the first load fails without criteria", async () => {
    respondToList = () => jsonResponse({ message: "boom" }, 500);
    renderView();

    expect(await screen.findByText("Не вдалося завантажити присвяти")).toBeInTheDocument();
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(
      screen.queryByRole("textbox", { name: copy.toolbar.searchLabel }),
    ).not.toBeInTheDocument();
    expect(await screen.findByText("Усього присвят")).toBeInTheDocument();
  });

  it("shows one collection error and retries both requests when the list and the summary fail", async () => {
    respondToList = () => jsonResponse({ message: "boom" }, 500);
    respondToSummary = () => jsonResponse({ message: "boom" }, 500);
    const { queryClient } = renderView();

    await waitFor(() =>
      expect(queryClient.getQueryState(dedicationKeys.summary)?.status).toBe("error"),
    );
    expect(await screen.findByText("Не вдалося завантажити присвяти")).toBeInTheDocument();
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.queryByText(messages.common.summaryError.title)).not.toBeInTheDocument();

    respondToList = () => pageResponse({ items: [makeDedicationBook()] });
    respondToSummary = () => jsonResponse(makeDedicationsSummary({ totalCount: 24 }));
    await userEvent.click(screen.getByRole("button", { name: copy.error.retry }));

    expect(await screen.findByText("Останнє бажання")).toBeInTheDocument();
    const totalCard = (await screen.findByText("Усього присвят")).closest(
      '[data-slot="stat-card"]',
    );
    if (!(totalCard instanceof HTMLElement)) throw new Error("total dedications card not found");
    expect(within(totalCard).getByText("24")).toBeInTheDocument();
  });

  it("renders the statistics from the summary, not from the current page", async () => {
    respondToSummary = () =>
      jsonResponse(makeDedicationsSummary({ favoriteCount: 5, totalCount: 24 }));
    renderView();

    const totalCard = (await screen.findByText("Усього присвят")).closest(
      '[data-slot="stat-card"]',
    );
    if (!(totalCard instanceof HTMLElement)) throw new Error("total dedications card not found");
    expect(within(totalCard).getByText("24")).toBeInTheDocument();
  });

  it("falls back to a dash when the summary has no top author or genre", async () => {
    respondToSummary = () =>
      jsonResponse(makeDedicationsSummary({ topAuthor: null, topGenre: null }));
    renderView();

    await screen.findByText("Топ жанр");
    expect(screen.getByText("Топ автор")).toBeInTheDocument();
    expect(screen.getAllByText("—")).toHaveLength(2);
  });

  it("keeps the footer quiet and asks for nothing more while a single page covers the results", async () => {
    renderView();

    await screen.findByText("Останнє бажання");
    expect(screen.queryByText(copy.allShown)).not.toBeInTheDocument();

    viewport.enterViewport();
    await waitFor(() => expect(listUrls()).toHaveLength(1));
  });

  it("shows how many dedications are visible out of the filtered total", async () => {
    respondToList = () =>
      pageResponse({ items: [makeDedicationBook()], pagesCount: 3, totalCount: 30 });
    renderView();

    expect(
      await screen.findByText(translateResults("partial", { loaded: 1, total: 30 })),
    ).toBeInTheDocument();
  });

  it("drops the all-shown label once the server reports several pages", async () => {
    respondToList = () =>
      pageResponse({ items: [makeDedicationBook()], pagesCount: 3, totalCount: 30 });
    renderView();

    await screen.findByText("Останнє бажання");
    expect(screen.queryByText("Усі присвяти показано")).not.toBeInTheDocument();
  });

  it("swaps the counter for the updating label while another quick filter loads", async () => {
    respondToList = (url) =>
      url.includes("filter=favorites")
        ? new Promise<Response>(() => undefined)
        : pageResponse({ items: [makeDedicationBook()], pagesCount: 3, totalCount: 30 });
    const settled = translateResults("partial", { loaded: 1, total: 30 });
    renderView();
    expect(await screen.findByText(settled)).toBeInTheDocument();

    await userEvent.click(chip("Улюблені"));
    await waitFor(() => expect(listUrls().at(-1)).toContain("filter=favorites"));

    expect(await screen.findByText(COLLECTION.results.updating)).toBeInTheDocument();
    expect(screen.queryByText(settled)).not.toBeInTheDocument();
  });

  it("requests the next page when the sentinel reaches the viewport", async () => {
    respondToList = (url) =>
      pageResponse({
        items: [makeDedicationBook()],
        page: requestedPageNumber(url),
        pagesCount: 2,
        totalCount: 30,
      });
    renderView();

    await screen.findByText("Останнє бажання");
    viewport.enterViewport();

    await waitFor(() => expect(listUrls().length).toBeGreaterThan(1));
    expect(listUrls().some((url) => url.includes("pageNumber=2"))).toBe(true);
    expect(await screen.findByText(copy.allShown)).toBeInTheDocument();
  });

  it("shows one summary error instead of zero counts when the summary request fails", async () => {
    respondToSummary = () => jsonResponse({ message: "boom" }, 500);
    renderView();

    expect(await screen.findByText("Останнє бажання")).toBeInTheDocument();
    expect(await screen.findByText(messages.common.summaryError.title)).toBeInTheDocument();
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(document.querySelectorAll('[data-slot="stat-card"]')).toHaveLength(0);
    expect(screen.queryByText("Усього присвят")).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: copy.toolbar.searchLabel })).toBeInTheDocument();
  });

  it("keeps the loaded summary and shows one refresh notice when a summary refetch fails", async () => {
    respondToSummary = () => jsonResponse(makeDedicationsSummary({ totalCount: 24 }));
    const { queryClient } = renderView();
    const totalCard = (await screen.findByText("Усього присвят")).closest(
      '[data-slot="stat-card"]',
    );
    if (!(totalCard instanceof HTMLElement)) throw new Error("total dedications card not found");
    expect(within(totalCard).getByText("24")).toBeInTheDocument();

    respondToSummary = () => jsonResponse({ message: "boom" }, 500);
    await act(() => queryClient.refetchQueries({ queryKey: dedicationKeys.summary }));

    expect(await screen.findByText(messages.common.refetchError)).toBeInTheDocument();
    expect(screen.getAllByText(messages.common.refetchError)).toHaveLength(1);
    expect(within(totalCard).getByText("24")).toBeInTheDocument();
    expect(screen.queryByText(messages.common.summaryError.title)).not.toBeInTheDocument();
  });

  it("still separates no-results from empty when the summary request fails", async () => {
    respondToSummary = () => jsonResponse({ message: "boom" }, 500);
    respondToList = () => pageResponse({ items: [], totalCount: 0 });
    renderView("?filter=favorites");

    expect(await screen.findByText(CONTENT_STATE.filters.title)).toBeInTheDocument();
    expect(screen.queryByText(copy.empty.title)).not.toBeInTheDocument();
  });

  it("still shows the empty state when the summary fails and no filter is active", async () => {
    respondToSummary = () => jsonResponse({ message: "boom" }, 500);
    respondToList = () => pageResponse({ items: [], totalCount: 0 });
    renderView();

    expect(await screen.findByText(copy.empty.title)).toBeInTheDocument();
    expect(screen.queryByText(copy.noResults.title)).not.toBeInTheDocument();
  });

  it("renders dedications as rows once the list view is chosen", async () => {
    renderView();

    await screen.findByText("Останнє бажання");
    await userEvent.click(screen.getByRole("radio", { name: "Список" }));

    expect(screen.getByText("Моїй мамі, яка навчила мене мріяти.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Останнє бажання" })).toHaveAttribute(
      "href",
      "/books/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    );
  });

  it("moves focus into the reading modal when it opens", async () => {
    renderView();

    await userEvent.click(await screen.findByRole("button", { name: /Читати присвяту/ }));

    const dialog = await screen.findByRole("dialog");
    await waitFor(() => expect(dialog).toHaveFocus());
  });

  it("returns focus to the card trigger once the modal closes", async () => {
    renderView();

    const trigger = await screen.findByRole("button", { name: /Читати присвяту/ });
    await userEvent.click(trigger);
    await screen.findByRole("dialog");

    await userEvent.keyboard("{Escape}");

    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it("names the modal favorite button with its visible label", async () => {
    renderView();

    await userEvent.click(await screen.findByRole("button", { name: /Читати присвяту/ }));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("button", { name: "Додати в улюблені" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("keeps the reading modal mounted when the book leaves the filtered list", async () => {
    const favorite = makeDedicationBook({ isFavoriteDedication: true });
    let listCalls = 0;
    respondToList = () => {
      listCalls += 1;
      return listCalls === 1
        ? pageResponse({ items: [favorite] })
        : pageResponse({ items: [], totalCount: 0 });
    };
    respondToUpdate = () =>
      jsonResponse(makeDedicationBook({ id: favorite.id, isFavoriteDedication: false }));
    renderView("?filter=favorites");

    await userEvent.click(await screen.findByRole("button", { name: /Читати присвяту/ }));
    const dialog = await screen.findByRole("dialog");

    await userEvent.click(within(dialog).getByRole("button", { name: "Прибрати з улюблених" }));

    await waitFor(() => expect(listCalls).toBeGreaterThan(1));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(within(screen.getByRole("dialog")).getByText("Останнє бажання")).toBeInTheDocument();
  });

  it("offers to favorite again once the unfavorited book leaves the favorites list", async () => {
    const favorite = makeDedicationBook({ isFavoriteDedication: true });
    let listCalls = 0;
    respondToList = () => {
      listCalls += 1;
      return listCalls === 1
        ? pageResponse({ items: [favorite] })
        : pageResponse({ items: [], totalCount: 0 });
    };
    respondToUpdate = () =>
      jsonResponse(makeDedicationBook({ id: favorite.id, isFavoriteDedication: false }));
    renderView("?filter=favorites");

    await userEvent.click(await screen.findByRole("button", { name: /Читати присвяту/ }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Прибрати з улюблених" }));

    expect(
      await within(screen.getByRole("dialog")).findByRole("button", { name: "Додати в улюблені" }),
    ).toHaveAttribute("aria-pressed", "false");
    expect(listCalls).toBeGreaterThan(1);
  });
});

describe("DedicationsView quick filter counts", () => {
  it("shows the chip counts from quick-counts and keeps the summary cards on the summary", async () => {
    respondToSummary = () =>
      jsonResponse(makeDedicationsSummary({ favoriteCount: 11, totalCount: 24 }));
    renderView();

    await waitFor(() => expect(within(chip("Усі")).getByText("9")).toBeInTheDocument());
    expect(within(chip("Улюблені")).getByText("3")).toBeInTheDocument();
    expect(within(chip("Із прочитаних книг")).getByText("4")).toBeInTheDocument();
    expect(within(chip("Із непрочитаних книг")).getByText("5")).toBeInTheDocument();

    const totalCard = screen.getByText("Усього присвят").closest('[data-slot="stat-card"]');
    if (!(totalCard instanceof HTMLElement)) throw new Error("total dedications card not found");
    expect(within(totalCard).getByText("24")).toBeInTheDocument();
    expect(within(chip("Усі")).queryByText("24")).not.toBeInTheDocument();
  });

  it("renders chips without numbers until the first counts arrive", async () => {
    respondToQuickCounts = () => new Promise<Response>(() => {});
    renderView();

    await screen.findByText("Останнє бажання");
    await waitFor(() => expect(quickCountRequests()).not.toHaveLength(0));
    expect(chip("Усі")).toHaveTextContent(/^Усі$/);
    expect(chip("Улюблені")).toHaveTextContent(/^Улюблені$/);
  });

  it("keeps a chip at zero enabled and shows the zero", async () => {
    respondToQuickCounts = () => Promise.resolve(jsonResponse(quickCounts({ favorites: 0 })));
    renderView();

    await waitFor(() => expect(within(chip("Улюблені")).getByText("0")).toBeInTheDocument());
    expect(chip("Улюблені")).toBeEnabled();
  });

  it("sends the search to quick-counts and shows the counts it returns", async () => {
    respondToQuickCounts = (url) =>
      Promise.resolve(
        jsonResponse(
          url.searchParams.get("q") === "мрія"
            ? quickCounts({ all: 2, favorites: 1 })
            : quickCounts(),
        ),
      );
    renderView();
    await waitFor(() => expect(within(chip("Усі")).getByText("9")).toBeInTheDocument());

    await userEvent.type(screen.getByRole("textbox", { name: "Пошук присвят" }), "мрія");

    await waitFor(() => expect(within(chip("Усі")).getByText("2")).toBeInTheDocument());
    expect(within(chip("Улюблені")).getByText("1")).toBeInTheDocument();
    expect(quickCountRequests().at(-1)?.searchParams.get("q")).toBe("мрія");
  });

  it("sends the genre filter to quick-counts", async () => {
    renderView("?genre=romance");

    await waitFor(() => expect(quickCountRequests()).not.toHaveLength(0));
    expect(quickCountRequests()[0]?.searchParams.get("genre")).toBe("romance");
  });

  it("never sends the selected quick filter, sort or paging to quick-counts", async () => {
    renderView("?sort=author_asc");
    await waitFor(() => expect(within(chip("Усі")).getByText("9")).toBeInTheDocument());

    for (const name of ["Улюблені", "Із прочитаних книг", "Із непрочитаних книг"]) {
      await userEvent.click(chip(name));
      await waitFor(() => expect(chip(name)).toHaveAttribute("data-state", "on"));
    }

    const requests = quickCountRequests();
    expect(requests.length).toBeGreaterThan(0);
    for (const url of requests) {
      for (const param of ["filter", "sort", "pageSize", "pageNumber"]) {
        expect(url.searchParams.has(param)).toBe(false);
      }
    }
  });
});

describe("DedicationsView first step", () => {
  beforeEach(() => {
    respondToList = () => pageResponse({ items: [] });
    respondToSummary = () =>
      jsonResponse(
        makeDedicationsSummary({
          availableGenres: [],
          favoriteCount: 0,
          finishedCount: 0,
          topAuthor: null,
          topGenre: null,
          totalCount: 0,
          unfinishedCount: 0,
        }),
      );
  });

  it("opens the create form from the empty dedications of an account without books", async () => {
    libraryBooks = [];
    renderView();
    await screen.findByRole("heading", { name: copy.empty.noBooks.title });

    await userEvent.click(screen.getByRole("button", { name: messages.books.firstBook.cta }));

    expect(routerPush).toHaveBeenCalledWith("/books/new");
  });

  it("explains in the picker that every book already has a dedication", async () => {
    libraryBooks = [
      makeDedicationBook({ id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", title: "Кров ельфів" }),
      makeDedicationBook({ id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", title: "Час презирства" }),
    ];
    renderView();
    await screen.findByRole("heading", { name: copy.empty.title });

    await userEvent.click(screen.getByRole("button", { name: copy.empty.cta }));

    const picker = await screen.findByRole("dialog", { name: copy.picker.title });
    expect(await within(picker).findByText(copy.picker.allDedicated)).toBeInTheDocument();
  });

  it("puts the all-dedicated notice in place of the book list box", async () => {
    libraryBooks = [
      makeDedicationBook({ id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", title: "Кров ельфів" }),
    ];
    renderView();
    await screen.findByRole("heading", { name: copy.empty.title });

    await userEvent.click(screen.getByRole("button", { name: copy.empty.cta }));

    const picker = await screen.findByRole("dialog", { name: copy.picker.title });
    await within(picker).findByText(copy.picker.allDedicated);

    expect(within(picker).getByRole("link", { name: copy.picker.addNewBook })).toHaveAttribute(
      "href",
      "/books/new",
    );
    expect(within(picker).queryByText(messages.books.singlePicker.empty)).not.toBeInTheDocument();
  });

  it("opens the edit route of the picked book and writes nothing", async () => {
    const id = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    libraryBooks = [makeDedicationBook({ dedication: null, id, title: "Кров ельфів" })];
    renderView();
    await screen.findByRole("heading", { name: copy.empty.title });
    await userEvent.click(screen.getByRole("button", { name: copy.empty.cta }));
    const picker = await screen.findByRole("dialog", { name: copy.picker.title });

    await userEvent.click(await within(picker).findByRole("radio", { name: /Кров ельфів/ }));
    expect(routerPush).not.toHaveBeenCalled();
    await userEvent.click(within(picker).getByRole("button", { name: copy.picker.submit }));

    expect(routerPush).toHaveBeenCalledWith(`/books/${id}/edit?focus=dedication&from=dedications`);
    const methods = fetchMock.mock.calls.map(([, init]) => init?.method ?? "GET");
    expect(new Set(methods)).toEqual(new Set(["GET"]));
  });

  it("holds the all-dedicated notice back while the picker books are loading", async () => {
    libraryBooks = [
      makeDedicationBook({ id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", title: "Кров ельфів" }),
    ];
    respondToLibraryBooks = () => new Promise<Response>(() => {});
    renderView();
    await screen.findByRole("heading", { name: copy.empty.title });

    await userEvent.click(screen.getByRole("button", { name: copy.empty.cta }));

    const picker = await screen.findByRole("dialog", { name: copy.picker.title });

    expect(within(picker).getByRole("status")).toHaveTextContent(
      messages.books.singlePicker.loading,
    );
    expect(within(picker).queryByText(copy.picker.allDedicated)).not.toBeInTheDocument();
  });
});

describe("DedicationsView genre filter", () => {
  const appliedTrigger = translateFilters("triggerCount", { count: 1 });
  const fantasyChip = translateToolbar("genreChip", { name: GENRES.fantasy.name });

  beforeEach(() => {
    genreCatalog = [GENRES.fantasy, GENRES.romance];
    respondToSummary = () =>
      jsonResponse(makeDedicationsSummary({ availableGenres: ["fantasy", "romance"] }));
  });

  async function openFilters(triggerName: string): Promise<HTMLElement> {
    await userEvent.click(await screen.findByRole("button", { name: triggerName }));
    return screen.findByRole("dialog", { name: FILTERS.title });
  }

  it("applies a genre picked in the filters only on Apply", async () => {
    renderView();
    await screen.findByText("Останнє бажання");

    const sheet = await openFilters(FILTERS.trigger);
    await userEvent.click(await within(sheet).findByRole("radio", { name: GENRES.fantasy.name }));

    expect(listUrls().some((url) => url.includes("genre="))).toBe(false);

    await userEvent.click(within(sheet).getByRole("button", { name: FILTERS.apply }));

    await waitFor(() => expect(listUrls().at(-1)).toContain("genre=fantasy"));
    const active = await screen.findByRole("group", { name: FILTERS.activeLabel });
    expect(within(active).getByText(fantasyChip)).toBeInTheDocument();
  });

  it("resets only the draft and keeps the applied genre until Apply", async () => {
    renderView("?genre=fantasy");
    await screen.findByText("Останнє бажання");
    const requestsBefore = listUrls().length;

    const sheet = await openFilters(appliedTrigger);
    expect(await within(sheet).findByRole("radio", { name: GENRES.fantasy.name })).toBeChecked();
    await userEvent.click(within(sheet).getByRole("button", { name: FILTERS.reset }));

    expect(within(sheet).getByRole("radio", { name: copy.toolbar.genreAny })).toBeChecked();
    expect(screen.getByRole("dialog", { name: FILTERS.title })).toBeInTheDocument();
    expect(listUrls()).toHaveLength(requestsBefore);
    expect(listUrls().every((url) => url.includes("genre=fantasy"))).toBe(true);
  });

  it("discards an unapplied genre when the filters close", async () => {
    renderView();
    await screen.findByText("Останнє бажання");

    const draftSheet = await openFilters(FILTERS.trigger);
    await userEvent.click(
      await within(draftSheet).findByRole("radio", { name: GENRES.romance.name }),
    );
    await userEvent.click(within(draftSheet).getByRole("button", { name: FILTERS.close }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: FILTERS.title })).not.toBeInTheDocument(),
    );

    const reopened = await openFilters(FILTERS.trigger);

    expect(
      await within(reopened).findByRole("radio", { name: copy.toolbar.genreAny }),
    ).toBeChecked();
    expect(within(reopened).getByRole("radio", { name: GENRES.romance.name })).not.toBeChecked();
    expect(listUrls().some((url) => url.includes("genre="))).toBe(false);
  });

  it("counts only the genre on the filters trigger, not the quick filter, search or sort", async () => {
    renderView("?genre=fantasy&filter=favorites&search=mria&sort=author_asc");

    expect(await screen.findByRole("button", { name: appliedTrigger })).toBeInTheDocument();
  });

  it("removes the genre from its active chip and keeps the sort", async () => {
    renderView("?genre=fantasy&sort=author_asc");

    const active = await screen.findByRole("group", { name: FILTERS.activeLabel });
    await within(active).findByText(fantasyChip);
    await userEvent.click(
      within(active).getByRole("button", {
        name: translateFilters("removeFilter", { label: fantasyChip }),
      }),
    );

    await waitFor(() => expect(listUrls().at(-1)).not.toContain("genre="));
    expect(listUrls().at(-1)).toContain("sort=author_asc");
  });
});

describe("DedicationsView criteria", () => {
  it("treats a picked sort as an order, never as a filter", async () => {
    renderView("?sort=author_asc");

    expect(await screen.findByText(translateResults("total", { count: 1 }))).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: FILTERS.activeLabel })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: FILTERS.clearAll })).not.toBeInTheDocument();
  });

  it("clears every filter from the active row but keeps the sort and the view", async () => {
    genreCatalog = [GENRES.fantasy];
    renderView("?genre=fantasy&filter=favorites&search=mria&sort=author_asc&view=list");

    const active = await screen.findByRole("group", { name: FILTERS.activeLabel });
    await userEvent.click(within(active).getByRole("button", { name: FILTERS.clearAll }));

    await waitFor(() => expect(listUrls().at(-1)).toContain("filter=all"));
    const lastRequest = new URL(listUrls().at(-1) ?? "", "http://localhost").searchParams;
    expect(lastRequest.get("genre")).toBeNull();
    expect(lastRequest.get("q")).toBeNull();
    expect(lastRequest.get("sort")).toBe("author_asc");
    expect(screen.getByRole("radio", { name: COLLECTION.view.list })).toBeChecked();
    await waitFor(() =>
      expect(screen.getByRole("textbox", { name: copy.toolbar.searchLabel })).toHaveValue(""),
    );
  });

  it("searches from the first character", async () => {
    renderView();
    await screen.findByText("Останнє бажання");

    await userEvent.type(screen.getByRole("textbox", { name: copy.toolbar.searchLabel }), "м");

    await waitFor(() => expect(decodeURIComponent(listUrls().at(-1) ?? "")).toContain("q=м"));
  });
});
