import "@testing-library/jest-dom/vitest";

import type { LibraryPublisherListItem, LibraryPublishersQuickCounts } from "@app/shared";
import type { OnUrlUpdateFunction, UrlUpdateEvent } from "nuqs/adapters/testing";
import type { ReactNode } from "react";

import { createTranslator } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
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

import {
  makePublisherListItem,
  makePublishersPage,
  makePublishersSummary,
} from "../model/publisher.fixtures";
import { AllPublishers } from "./all-publishers";

const { pushMock } = vi.hoisted(() => ({ pushMock: vi.fn() }));

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
  usePathname: () => "/publishers",
  useRouter: () => ({ push: pushMock, replace: vi.fn() }),
}));

const fetchMock = vi.fn();

const viewport = mockIntersectionObserver();

let respondToList: (params: URLSearchParams) => Promise<Response> | Response;
let respondToQuickCounts: (params: URLSearchParams) => Promise<Response>;
let respondToSummary: () => Promise<Response> | Response;

const QUICK_COUNTS_PATH = "/api/publishers/library/quick-counts";

const COPY = {
  clearAllCriteria: messages.common.contentState.clearAllCriteria,
  clearSearch: messages.common.collection.search.clear,
  filters: messages.common.filters,
  loading: messages.publishers.results.loading,
  noResults: messages.common.collection.results.empty,
  resetFilters: messages.common.contentState.resetFilters,
  resultsHeading: messages.publishers.page.resultsTitle,
  resultsLoading: messages.common.collection.results.loading,
  searchLabel: messages.publishers.toolbar.searchLabel,
  sortReset: messages.common.collection.sort.reset,
  updating: messages.common.collection.results.updating,
};

const translateFilters = createTranslator({ locale: "uk", messages, namespace: "common.filters" });
const translateResults = createTranslator({
  locale: "uk",
  messages,
  namespace: "publishers.results",
});

function chip(name: string): HTMLElement {
  const match = screen
    .getAllByRole("radio")
    .find((radio) => radio.firstChild?.textContent === name);
  if (match === undefined) throw new Error(`No quick filter chip ${name}`);
  return match;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function listRequests(): URL[] {
  return requestsTo("/api/publishers/library");
}

function noResultsAction(name: string): HTMLElement {
  const matches = screen.getAllByRole("button", { name });
  const action = matches.at(-1);
  if (matches.length !== 2 || action === undefined) {
    throw new Error(`Expected a toolbar and a no-results button named ${name}`);
  }
  return action;
}

function publishers(count: number, prefix = "publisher"): LibraryPublisherListItem[] {
  return Array.from({ length: count }, (_, index) =>
    makePublisherListItem({ id: `${prefix}-${index}`, name: `${prefix} ${index}` }),
  );
}

function quickCounts(
  overrides: Partial<LibraryPublishersQuickCounts> = {},
): LibraryPublishersQuickCounts {
  return { all: 9, read: 4, reading: 2, series: 3, to_buy: 0, ...overrides };
}

function renderList(search = "", onUrlUpdate?: OnUrlUpdateFunction) {
  return renderWithProviders(
    <NuqsTestingAdapter hasMemory onUrlUpdate={onUrlUpdate} searchParams={search}>
      <AllPublishers />
    </NuqsTestingAdapter>,
  );
}

function requestsTo(path: string): URL[] {
  return fetchMock.mock.calls
    .map(([input]) => new URL(String(input), "http://localhost"))
    .filter((url) => url.pathname === path);
}

function statCard(label: string): HTMLElement {
  for (const element of screen.getAllByText(label)) {
    const card = element.closest('[data-slot="stat-card"]');
    if (card instanceof HTMLElement) return card;
  }
  throw new Error(`Stat card not found: ${label}`);
}

function trackUrl() {
  const events: UrlUpdateEvent[] = [];
  const onUrlUpdate: OnUrlUpdateFunction = (event) => {
    events.push(event);
  };
  return { events, lastParams: () => events.at(-1)?.searchParams, onUrlUpdate };
}

beforeEach(() => {
  respondToList = () => jsonResponse(makePublishersPage([makePublisherListItem()]));
  respondToQuickCounts = () => Promise.resolve(jsonResponse(quickCounts()));
  respondToSummary = () => jsonResponse(makePublishersSummary());

  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL) => {
    const url = new URL(String(input), "http://localhost");
    if (url.pathname === "/api/publishers/library/summary") {
      return Promise.resolve(respondToSummary());
    }
    if (url.pathname === QUICK_COUNTS_PATH) return respondToQuickCounts(url.searchParams);
    if (url.pathname === "/api/publishers/library") {
      return Promise.resolve(respondToList(url.searchParams));
    }
    return Promise.reject(new Error(`unexpected ${url.pathname}`));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("AllPublishers header and summary", () => {
  it("offers only the add-book action in the header", async () => {
    renderList();

    await userEvent.click(await screen.findByRole("button", { name: "Додати книгу" }));

    expect(pushMock).toHaveBeenCalledWith("/books/new");
    expect(screen.queryByText("Додати видавництво")).not.toBeInTheDocument();
    expect(
      screen.getByText(
        "Переглядай видавництва своєї бібліотеки, їхні книги, рейтинги та список бажань",
      ),
    ).toBeInTheDocument();
  });

  it("renders the four whole-library cards from the localized summary", async () => {
    respondToSummary = () =>
      jsonResponse(
        makePublishersSummary({
          booksToBuyWithPublisherCount: 7,
          mostReadPublisher: { id: "ranok", name: "Ранок", readCount: 21 },
          mostRepresentedPublisher: { booksCount: 48, id: "vivat", name: "Vivat" },
          publishersCount: 12,
          publishersInPlansCount: 3,
          topFiveBooksCoveragePercent: 0.4,
        }),
      );

    renderList();

    await screen.findByText("Топ-5 охоплюють <1% книг");
    expect(statCard("Видавництв")).toHaveTextContent("12");
    expect(statCard("Найбільше в бібліотеці")).toHaveTextContent("Vivat");
    expect(statCard("Найбільше в бібліотеці")).toHaveTextContent("48 книг у бібліотеці");
    expect(statCard("Видавництва у планах")).toHaveTextContent("7 книг у списку бажань");
    expect(statCard("Найбільше прочитано")).toHaveTextContent("21 прочитана книга");
    expect(requestsTo("/api/publishers/library/summary")[0]?.searchParams.get("locale")).toBe("uk");
  });

  it("shows the empty fallbacks when nothing is represented", async () => {
    respondToSummary = () =>
      jsonResponse(
        makePublishersSummary({
          mostReadPublisher: null,
          mostRepresentedPublisher: null,
          publishersCount: 3,
          publishersInPlansCount: 0,
        }),
      );

    renderList();

    await screen.findByText("Усі 3 охоплюють 100% книг");
    expect(statCard("Найбільше в бібліотеці")).toHaveTextContent("—");
    expect(statCard("Видавництва у планах")).toHaveTextContent(
      "Немає книг у списку бажань із видавництвом",
    );
    expect(statCard("Найбільше прочитано")).toHaveTextContent("Ще немає прочитаних книг");
  });

  it("does not refetch the summary when the archive query changes", async () => {
    const url = trackUrl();
    renderList("", url.onUrlUpdate);

    await userEvent.click(await screen.findByText("Є серії"));

    await waitFor(() => expect(listRequests()).toHaveLength(2));
    expect(requestsTo("/api/publishers/library/summary")).toHaveLength(1);
  });
});

describe("AllPublishers quick filter counts", () => {
  it("shows the quick-counts numbers on every chip and keeps the summary cards", async () => {
    respondToSummary = () => jsonResponse(makePublishersSummary({ publishersCount: 12 }));

    renderList();

    await waitFor(() => expect(within(chip("Усі")).getByText("9")).toBeInTheDocument());
    expect(within(chip("Читаю зараз")).getByText("2")).toBeInTheDocument();
    expect(within(chip("Є прочитані книги")).getByText("4")).toBeInTheDocument();
    expect(within(chip("Є серії")).getByText("3")).toBeInTheDocument();
    expect(statCard("Видавництв")).toHaveTextContent("12");
    expect(requestsTo("/api/publishers/library/summary")).toHaveLength(1);
  });

  it("keeps a zero chip enabled and selectable", async () => {
    const url = trackUrl();
    renderList("", url.onUrlUpdate);

    const toBuy = await waitFor(() => {
      const found = chip("Є книги у списку бажань");
      expect(within(found).getByText("0")).toBeInTheDocument();
      return found;
    });
    expect(toBuy).toBeEnabled();

    await userEvent.click(toBuy);

    await waitFor(() => expect(url.lastParams()?.get("filter")).toBe("to_buy"));
  });

  it("renders chips without numbers until the first counts arrive", async () => {
    respondToQuickCounts = () => new Promise<Response>(() => undefined);

    renderList();

    await screen.findByRole("link", { name: "Vivat" });
    await waitFor(() => expect(requestsTo(QUICK_COUNTS_PATH)).toHaveLength(1));
    expect(chip("Усі")).toHaveTextContent(/^Усі$/);
    expect(chip("Читаю зараз")).toHaveTextContent(/^Читаю зараз$/);
  });

  it("sends the search to quick-counts and shows the counts it returns", async () => {
    respondToQuickCounts = (params) =>
      Promise.resolve(
        jsonResponse(
          params.get("search") === "віват" ? quickCounts({ all: 1, reading: 0 }) : quickCounts(),
        ),
      );

    renderList();
    await waitFor(() => expect(within(chip("Усі")).getByText("9")).toBeInTheDocument());

    await userEvent.type(screen.getByRole("textbox", { name: "Пошук видавництв" }), "віват");

    await waitFor(() => expect(within(chip("Усі")).getByText("1")).toBeInTheDocument());
    expect(within(chip("Читаю зараз")).getByText("0")).toBeInTheDocument();
    expect(requestsTo(QUICK_COUNTS_PATH).at(-1)?.searchParams.get("search")).toBe("віват");
  });

  it("keeps the previous numbers on screen while the next counts load", async () => {
    let releaseSearchCounts: () => void = () => undefined;
    respondToQuickCounts = (params) => {
      if (params.get("search") === null) return Promise.resolve(jsonResponse(quickCounts()));
      return new Promise<Response>((resolve) => {
        releaseSearchCounts = () => resolve(jsonResponse(quickCounts({ all: 1 })));
      });
    };

    renderList();
    await waitFor(() => expect(within(chip("Усі")).getByText("9")).toBeInTheDocument());

    await userEvent.type(screen.getByRole("textbox", { name: "Пошук видавництв" }), "vi");
    await waitFor(() =>
      expect(requestsTo(QUICK_COUNTS_PATH).at(-1)?.searchParams.get("search")).toBe("vi"),
    );
    expect(within(chip("Усі")).getByText("9")).toBeInTheDocument();

    releaseSearchCounts();

    await waitFor(() => expect(within(chip("Усі")).getByText("1")).toBeInTheDocument());
  });

  it("sends the geography, source and boolean filters from the URL", async () => {
    renderList("?geography=foreign&source=custom&hasQueue=true&sort=name_asc");

    await waitFor(() => expect(requestsTo(QUICK_COUNTS_PATH)).toHaveLength(1));
    const params = requestsTo(QUICK_COUNTS_PATH)[0]?.searchParams;
    expect(params?.get("geography")).toBe("foreign");
    expect(params?.get("source")).toBe("custom");
    expect(params?.get("hasQueue")).toBe("true");
    for (const key of ["filter", "sort", "order", "locale", "pageSize", "pageNumber"]) {
      expect(params?.has(key)).toBe(false);
    }
  });

  it("sends an applied advanced filter to quick-counts", async () => {
    renderList();

    await userEvent.click(await screen.findByRole("button", { name: "Фільтри" }));
    await userEvent.click(await screen.findByText("Українські"));
    await userEvent.click(screen.getByRole("button", { name: "Застосувати" }));

    await waitFor(() =>
      expect(requestsTo(QUICK_COUNTS_PATH).at(-1)?.searchParams.get("geography")).toBe("ua"),
    );
  });

  it("does not send the selected quick filter or refetch counts when a chip changes", async () => {
    renderList("?filter=read");
    await waitFor(() => expect(within(chip("Усі")).getByText("9")).toBeInTheDocument());

    for (const name of ["Читаю зараз", "Є серії", "Є книги у списку бажань"]) {
      await userEvent.click(chip(name));
      await waitFor(() => expect(chip(name)).toHaveAttribute("data-state", "on"));
    }

    await waitFor(() => expect(listRequests().at(-1)?.searchParams.get("filter")).toBe("to_buy"));
    const requests = requestsTo(QUICK_COUNTS_PATH);
    expect(requests).toHaveLength(1);
    expect(requests[0]?.searchParams.has("filter")).toBe(false);
  });
});

describe("AllPublishers results", () => {
  it("renders cards with the default query mapped for the server", async () => {
    respondToList = () =>
      jsonResponse(
        makePublishersPage([
          makePublisherListItem({ id: "vivat", name: "Vivat" }),
          makePublisherListItem({ id: "ranok", name: "Ранок" }),
        ]),
      );

    renderList("?view=list&sort=name_asc");

    expect(await screen.findByRole("link", { name: "Vivat" })).toBeInTheDocument();
    const params = listRequests()[0]?.searchParams;
    expect(params?.get("sort")).toBe("name");
    expect(params?.get("order")).toBe("asc");
    expect(params?.get("locale")).toBe("uk");
    expect(params?.get("pageNumber")).toBe("1");
    expect(params?.get("pageSize")).toBe("24");
    expect(params?.has("view")).toBe(false);
  });

  it("renders the list rows when the list view is selected", async () => {
    renderList("?view=list");

    const results = await screen.findByRole("list", { name: "Список видавництв" });
    expect(within(results).getByText("Список бажань")).toBeInTheDocument();
    expect(within(results).queryByText("у бібліотеці")).not.toBeInTheDocument();
  });

  it("counts shown against the server total", async () => {
    respondToList = () =>
      jsonResponse(makePublishersPage(publishers(2), { pagesCount: 2, totalCount: 30 }));

    renderList();

    expect(
      await screen.findByText(translateResults("partial", { loaded: 2, total: 30 })),
    ).toBeInTheDocument();
  });

  it("appends the next page when the list end scrolls into view and dedupes by id", async () => {
    const firstPage = publishers(2);
    respondToList = (params) =>
      params.get("pageNumber") === "2"
        ? jsonResponse(
            makePublishersPage([...publishers(2).slice(1), ...publishers(1, "next")], {
              page: 2,
              pagesCount: 2,
              totalCount: 3,
            }),
          )
        : jsonResponse(makePublishersPage(firstPage, { pagesCount: 2, totalCount: 3 }));

    renderList();

    await screen.findByRole("link", { name: "publisher 0" });
    viewport.enterViewport();

    expect(await screen.findByRole("link", { name: "next 0" })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "publisher 1" })).toHaveLength(1);
    expect(screen.getByText(translateResults("total", { count: 3 }))).toBeInTheDocument();
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();

    viewport.enterViewport();

    expect(listRequests().map((url) => url.searchParams.get("pageNumber"))).toEqual(["1", "2"]);
  });

  it("keeps loaded cards when the next page fails and retries only that page", async () => {
    let failNextPage = true;
    respondToList = (params) => {
      if (params.get("pageNumber") !== "2") {
        return jsonResponse(makePublishersPage(publishers(2), { pagesCount: 2, totalCount: 3 }));
      }
      if (failNextPage) return jsonResponse({ message: "boom" }, 500);
      return jsonResponse(
        makePublishersPage(publishers(1, "next"), { page: 2, pagesCount: 2, totalCount: 3 }),
      );
    };

    renderList();

    await screen.findByRole("link", { name: "publisher 0" });
    viewport.enterViewport();

    expect(await screen.findByText("Не вдалося завантажити ще видавництва")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "publisher 0" })).toBeInTheDocument();
    expect(
      screen.getByText(translateResults("partial", { loaded: 2, total: 3 })),
    ).toBeInTheDocument();

    failNextPage = false;
    await userEvent.click(screen.getByRole("button", { name: "Спробувати ще раз" }));

    expect(await screen.findByRole("link", { name: "next 0" })).toBeInTheDocument();
    expect(listRequests().map((url) => url.searchParams.get("pageNumber"))).toEqual([
      "1",
      "2",
      "2",
    ]);
  });

  it("keeps the previous cards marked busy instead of a skeleton while a search loads", async () => {
    respondToList = (params) =>
      params.get("search") === "vi"
        ? new Promise<Response>(() => undefined)
        : jsonResponse(makePublishersPage(publishers(2)));

    renderList();
    await screen.findByRole("link", { name: "publisher 0" });
    expect(screen.getByText(translateResults("total", { count: 2 }))).toBeInTheDocument();

    await userEvent.type(screen.getByRole("textbox", { name: COPY.searchLabel }), "vi");
    await waitFor(() => expect(listRequests().at(-1)?.searchParams.get("search")).toBe("vi"));

    const refreshing = await screen.findByRole("generic", { busy: true });
    expect(within(refreshing).getByRole("link", { name: "publisher 0" })).toBeInTheDocument();
    expect(within(refreshing).getByRole("link", { name: "publisher 1" })).toBeInTheDocument();
    expect(screen.queryByText(COPY.loading)).not.toBeInTheDocument();
    expect(screen.getByText(COPY.updating)).toBeInTheDocument();
    expect(within(refreshing).queryByText(COPY.updating)).not.toBeInTheDocument();
    expect(screen.queryByText(translateResults("total", { count: 2 }))).not.toBeInTheDocument();
  });
});

describe("AllPublishers load more focus", () => {
  it("ignores repeat viewport entries while fetching and moves focus to the first appended card on the last page", async () => {
    let releaseNextPage: () => void = () => undefined;
    respondToList = (params) =>
      jsonResponse(
        params.get("pageNumber") === "2"
          ? makePublishersPage(publishers(1, "next"), { page: 2, pagesCount: 2, totalCount: 3 })
          : makePublishersPage(publishers(2), { pagesCount: 2, totalCount: 3 }),
      );
    const respondImmediately = fetchMock.getMockImplementation();
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = new URL(String(input), "http://localhost");
      if (url.searchParams.get("pageNumber") !== "2") return respondImmediately?.(input);
      return new Promise<Response>((resolve) => {
        releaseNextPage = () => resolve(respondToList(url.searchParams));
      });
    });

    renderList();

    await screen.findByRole("link", { name: "publisher 0" });
    viewport.enterViewport();

    expect(await screen.findByText("Завантажуємо ще...")).toBeInTheDocument();
    viewport.enterViewport();
    viewport.enterViewport();
    expect(listRequests().filter((url) => url.searchParams.get("pageNumber") === "2")).toHaveLength(
      1,
    );

    releaseNextPage();

    await waitFor(() => expect(screen.getByRole("link", { name: "next 0" })).toHaveFocus());
  });

  it("moves focus to the retry button when the next page fails", async () => {
    respondToList = (params) =>
      params.get("pageNumber") === "2"
        ? jsonResponse({ message: "boom" }, 500)
        : jsonResponse(makePublishersPage(publishers(2), { pagesCount: 2, totalCount: 3 }));

    renderList();

    await screen.findByRole("link", { name: "publisher 0" });
    viewport.enterViewport();

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Спробувати ще раз" })).toHaveFocus(),
    );
  });
});

describe("AllPublishers controls", () => {
  it("writes the search to q", async () => {
    const url = trackUrl();
    renderList("", url.onUrlUpdate);

    await userEvent.type(await screen.findByRole("textbox", { name: "Пошук видавництв" }), "видав");

    await waitFor(() => expect(url.lastParams()?.get("q")).toBe("видав"));
    expect(url.lastParams()?.has("search")).toBe(false);
  });

  it("writes a semantic sort without an order key", async () => {
    const url = trackUrl();
    renderList("", url.onUrlUpdate);

    await userEvent.click(await screen.findByRole("combobox", { name: "Сортування" }));
    await userEvent.click(await screen.findByRole("option", { name: "Назва: Я–А" }));

    await waitFor(() => expect(url.lastParams()?.get("sort")).toBe("name_desc"));
    expect(url.lastParams()?.has("order")).toBe(false);
  });

  it("applies a quick filter without adding a removable chip", async () => {
    const url = trackUrl();
    renderList("", url.onUrlUpdate);

    await userEvent.click(await screen.findByText("Читаю зараз"));

    await waitFor(() => expect(url.lastParams()?.get("filter")).toBe("reading"));
    await waitFor(() => expect(listRequests().at(-1)?.searchParams.get("filter")).toBe("reading"));
    expect(screen.queryByRole("group", { name: "Активні фільтри" })).not.toBeInTheDocument();
  });

  it("keeps Advanced edits local until they are applied", async () => {
    const url = trackUrl();
    renderList("", url.onUrlUpdate);

    await userEvent.click(await screen.findByRole("button", { name: COPY.filters.trigger }));
    await userEvent.click(await screen.findByText("Українські"));
    await userEvent.click(screen.getByText("Є книги в черзі"));

    expect(url.events).toHaveLength(0);
    expect(listRequests()).toHaveLength(1);

    await userEvent.click(screen.getByRole("button", { name: COPY.filters.apply }));

    await waitFor(() => expect(url.lastParams()?.get("geography")).toBe("ua"));
    expect(url.lastParams()?.get("hasQueue")).toBe("true");
    expect(
      await screen.findByRole("button", { name: translateFilters("triggerCount", { count: 2 }) }),
    ).toBeInTheDocument();
  });

  it("counts the three book conditions as one active filter group", async () => {
    renderList("?hasQueue=true&hasRatedBooks=true&hasWantToRead=true");

    expect(
      await screen.findByRole("button", { name: translateFilters("triggerCount", { count: 1 }) }),
    ).toBeInTheDocument();
  });

  it("shows chips for Advanced only, removes one at a time and clears them with q", async () => {
    const url = trackUrl();
    renderList(
      "?q=vi&geography=foreign&hasRatedBooks=true&filter=read&sort=name_asc",
      url.onUrlUpdate,
    );

    const chips = await screen.findByRole("group", { name: "Активні фільтри" });
    expect(within(chips).getByText("Географія: Іноземні")).toBeInTheDocument();
    expect(within(chips).getByText("Є оцінені книги")).toBeInTheDocument();
    expect(within(chips).getAllByRole("button")).toHaveLength(3);
    expect(screen.getByRole("textbox", { name: COPY.searchLabel })).toHaveValue("vi");

    await userEvent.click(
      within(chips).getByRole("button", {
        name: translateFilters("removeFilter", { label: "Географія: Іноземні" }),
      }),
    );
    await waitFor(() => expect(url.lastParams()?.has("geography")).toBe(false));
    expect(url.lastParams()?.get("q")).toBe("vi");

    await userEvent.click(within(chips).getByRole("button", { name: COPY.filters.clearAll }));
    await waitFor(() => expect(url.lastParams()?.has("q")).toBe(false));
    expect(url.lastParams()?.has("filter")).toBe(false);
    expect(url.lastParams()?.has("hasRatedBooks")).toBe(false);
    expect(url.lastParams()?.get("sort")).toBe("name_asc");
  });

  it("offers clear all next to the results when the search and a quick filter leave no chips", async () => {
    const url = trackUrl();
    renderList("?q=vi&filter=read&sort=name_asc", url.onUrlUpdate);

    expect(await screen.findByText(translateResults("found", { count: 1 }))).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: COPY.filters.activeLabel })).not.toBeInTheDocument();
    const updatesBefore = url.events.length;

    await userEvent.click(screen.getByRole("button", { name: COPY.filters.clearAll }));

    await waitFor(() => expect(url.events.length).toBeGreaterThan(updatesBefore));
    expect(url.events.at(updatesBefore)?.searchParams.toString()).toBe("sort=name_asc");
    const search = screen.getByRole("textbox", { name: COPY.searchLabel });
    expect(search).toHaveValue("");
    expect(search).toHaveFocus();
  });

  it("keeps clear all away from the results when only the search is active", async () => {
    renderList("?q=vi");

    expect(await screen.findByText(translateResults("found", { count: 1 }))).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: COPY.filters.clearAll })).not.toBeInTheDocument();
  });

  it("leaves clear all to the chips row when an Advanced filter has a chip", async () => {
    renderList("?q=vi&filter=read&hasQueue=true");

    const chips = await screen.findByRole("group", { name: COPY.filters.activeLabel });
    expect(await screen.findByText(translateResults("found", { count: 1 }))).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: COPY.filters.clearAll })).toHaveLength(1);
    expect(within(chips).getByRole("button", { name: COPY.filters.clearAll })).toBeInTheDocument();
  });

  it("hides the sort reset while the default sort is active", async () => {
    renderList();

    expect(await screen.findByRole("link", { name: "Vivat" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Сортування" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: COPY.sortReset })).not.toBeInTheDocument();
  });

  it("resets a non-default sort to the default from the sort reset", async () => {
    const url = trackUrl();
    renderList("?sort=name_asc&q=vi", url.onUrlUpdate);

    await userEvent.click(await screen.findByRole("button", { name: COPY.sortReset }));

    await waitFor(() => expect(url.lastParams()?.has("sort")).toBe(false));
    expect(url.lastParams()?.get("q")).toBe("vi");
    expect(screen.queryByRole("button", { name: COPY.sortReset })).not.toBeInTheDocument();
  });
});

describe("AllPublishers states", () => {
  it("announces a failed first load and retries the list only", async () => {
    respondToList = () => jsonResponse({ message: "boom" }, 500);

    renderList();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Не вдалося завантажити видавництва");
    respondToList = () => jsonResponse(makePublishersPage([makePublisherListItem()]));
    await userEvent.click(within(alert).getByRole("button", { name: "Спробувати ще раз" }));

    expect(await screen.findByRole("link", { name: "Vivat" })).toBeInTheDocument();
    expect(requestsTo("/api/publishers/library/summary")).toHaveLength(1);
  });

  it("shows the true empty state without insights when the library has no publishers", async () => {
    respondToList = () => jsonResponse(makePublishersPage([]));
    respondToSummary = () =>
      jsonResponse(makePublishersSummary({ booksWithoutPublisherCount: 4, publishersCount: 0 }));

    renderList();

    expect(await screen.findByText(messages.publishers.states.empty.title)).toBeInTheDocument();
    expect(screen.queryByText("Потребують уваги")).not.toBeInTheDocument();
    expect(screen.queryByText(/^Показано/)).not.toBeInTheDocument();
  });

  it("offers to clear only the search on a search-only zero", async () => {
    const url = trackUrl();
    respondToList = () => jsonResponse(makePublishersPage([]));

    renderList("?q=невідоме&sort=name_asc", url.onUrlUpdate);

    expect(
      await screen.findByText(messages.publishers.states.noSearchResults.title),
    ).toBeInTheDocument();
    expect(screen.getByText(COPY.noResults)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: COPY.filters.clearAll })).not.toBeInTheDocument();
    await userEvent.click(noResultsAction(COPY.clearSearch));

    await waitFor(() => expect(url.lastParams()?.has("q")).toBe(false));
    expect(url.lastParams()?.get("sort")).toBe("name_asc");
  });

  it("shows the filtered zero with the results line and insights still visible", async () => {
    respondToList = () => jsonResponse(makePublishersPage([]));
    respondToSummary = () => jsonResponse(makePublishersSummary({ booksWithoutPublisherCount: 2 }));

    renderList("?q=vi&filter=series&hasQueue=true");

    expect(await screen.findByText("Немає видавництв за цими умовами")).toBeInTheDocument();
    expect(screen.getByText(COPY.noResults)).toBeInTheDocument();
    expect(screen.getByText("Потребують уваги")).toBeInTheDocument();
    expect(screen.queryByText(/^Показано/)).not.toBeInTheDocument();
  });

  it("clears the search and every filter in one update from a combined zero, keeping sort and view", async () => {
    const url = trackUrl();
    respondToList = () => jsonResponse(makePublishersPage([]));

    renderList("?q=vi&filter=series&hasQueue=true&sort=name_asc&view=list", url.onUrlUpdate);

    expect(await screen.findByText("Немає видавництв за цими умовами")).toBeInTheDocument();
    expect(screen.getByText(messages.common.contentState.combined.description)).toBeInTheDocument();
    const updatesBefore = url.events.length;
    await userEvent.click(screen.getByRole("button", { name: COPY.clearAllCriteria }));

    await waitFor(() => expect(url.events.length).toBeGreaterThan(updatesBefore));
    const cleared = url.events.at(updatesBefore)?.searchParams;
    expect(cleared?.has("q")).toBe(false);
    expect(cleared?.has("filter")).toBe(false);
    expect(cleared?.has("hasQueue")).toBe(false);
    expect(cleared?.get("sort")).toBe("name_asc");
    expect(cleared?.get("view")).toBe("list");
  });

  it("resets the filters from a filters-only zero", async () => {
    const url = trackUrl();
    respondToList = () => jsonResponse(makePublishersPage([]));

    renderList("?geography=foreign&sort=name_asc", url.onUrlUpdate);

    expect(
      await screen.findByText(messages.publishers.states.noFilteredResults.description),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: COPY.clearAllCriteria })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: COPY.resetFilters }));

    await waitFor(() => expect(url.lastParams()?.has("geography")).toBe(false));
    expect(url.lastParams()?.get("sort")).toBe("name_asc");
  });

  it("keeps a healthy list when the summary fails", async () => {
    respondToSummary = () => jsonResponse({ message: "boom" }, 500);

    renderList();

    expect(await screen.findByRole("link", { name: "Vivat" })).toBeInTheDocument();
    expect(await screen.findByText("Не вдалося завантажити зведення")).toBeInTheDocument();
  });

  it("announces a pending first load once, from the toolbar", async () => {
    respondToList = () => new Promise<Response>(() => undefined);

    renderList();

    await waitFor(() => expect(statCard("Видавництв")).toHaveTextContent("12"));
    expect(screen.queryByText(COPY.loading)).not.toBeInTheDocument();
    expect(
      screen
        .getAllByRole("status")
        .filter((status) => within(status).queryByText(COPY.resultsLoading) !== null),
    ).toHaveLength(1);
  });
});

describe("AllPublishers insights", () => {
  it("links books without a publisher to the Books deep link", async () => {
    respondToSummary = () => jsonResponse(makePublishersSummary({ booksWithoutPublisherCount: 3 }));

    renderList();

    const sidebar = await screen.findByRole("complementary", { name: "Інсайти видавництв" });
    expect(await within(sidebar).findByText("3 книги без видавництва")).toBeInTheDocument();
    expect(within(sidebar).getByRole("link", { name: "Переглянути книги" })).toHaveAttribute(
      "href",
      "/books?publisherPresence=missing",
    );
  });

  it("orders the blocks and links unread and best-rated rows to the publisher", async () => {
    respondToSummary = () =>
      jsonResponse(
        makePublishersSummary({
          bestRatedPublishers: [
            { averageRating: 4.8, id: "a-ba-ba", name: "А-ба-ба-га-ла-ма-га", ratedBooksCount: 5 },
          ],
          booksWithoutPublisherCount: 1,
          unreadPublishers: [{ id: "ranok", name: "Ранок", unreadCount: 6 }],
        }),
      );

    renderList();

    const sidebar = await screen.findByRole("complementary", { name: "Інсайти видавництв" });
    const headings = await within(sidebar).findAllByRole("heading");
    expect(headings.map((heading) => heading.textContent)).toEqual([
      "Потребують уваги",
      "Ще не прочитано",
      "Найкраще оцінено",
    ]);
    expect(within(sidebar).getByRole("link", { name: /Ранок/ })).toHaveAttribute(
      "href",
      "/publishers/ranok",
    );
    expect(within(sidebar).getByText("6 книг")).toBeInTheDocument();
    expect(within(sidebar).queryByText(/залишилось/)).not.toBeInTheDocument();
    expect(within(sidebar).getByRole("link", { name: /А-ба-ба-га-ла-ма-га/ })).toHaveAttribute(
      "href",
      "/publishers/a-ba-ba",
    );
    const bestRated = within(sidebar).getByRole("link", { name: /А-ба-ба-га-ла-ма-га/ });
    expect(within(bestRated).getByText("4,8")).toBeInTheDocument();
    expect(within(bestRated).getByText("5 оцінок")).toBeInTheDocument();
  });

  it("renders no sidebar when no insight is eligible", async () => {
    renderList();

    await screen.findByRole("link", { name: "Vivat" });
    await waitFor(() => expect(screen.queryByRole("complementary")).not.toBeInTheDocument());
  });

  it("reserves the insights column with a skeleton while the summary loads", async () => {
    respondToSummary = () => new Promise<Response>(() => undefined);

    renderList();

    await screen.findByRole("link", { name: "Vivat" });
    expect(screen.getByRole("complementary", { name: "Інсайти видавництв" })).toBeInTheDocument();
  });
});

describe("AllPublishers empty base", () => {
  const emptyCopy = messages.publishers.states.empty;

  function mockEmptyBase({ booksWithoutPublisher }: { booksWithoutPublisher: number }) {
    respondToList = () => jsonResponse(makePublishersPage([]));
    respondToSummary = () =>
      jsonResponse(
        makePublishersSummary({
          booksToBuyWithPublisherCount: 0,
          booksWithoutPublisherCount: booksWithoutPublisher,
          booksWithPublisherCount: 0,
          publishersCount: 0,
          publishersInPlansCount: 0,
        }),
      );
  }

  it("opens the create form from the empty publishers of an account without books", async () => {
    mockEmptyBase({ booksWithoutPublisher: 0 });
    renderList();

    await userEvent.click(
      await screen.findByRole("button", { name: messages.books.firstBook.cta }),
    );

    expect(pushMock).toHaveBeenCalledWith("/books/new");
  });

  it("drops the header add-book button on an account without books", async () => {
    mockEmptyBase({ booksWithoutPublisher: 0 });
    renderList();
    await screen.findByRole("button", { name: messages.books.firstBook.cta });

    expect(
      screen.queryByRole("button", { name: messages.publishers.page.addBook }),
    ).not.toBeInTheDocument();
  });

  it("hides the summary cards while the library has no publishers", async () => {
    mockEmptyBase({ booksWithoutPublisher: 0 });
    renderList();
    await screen.findByText(emptyCopy.title);

    expect(screen.queryByText(messages.publishers.summary.mostRepresented)).not.toBeInTheDocument();
  });

  it("leads to the books without a publisher when the library has some", async () => {
    mockEmptyBase({ booksWithoutPublisher: 4 });
    renderList();

    await userEvent.click(
      await screen.findByRole("button", { name: emptyCopy.openBooksWithoutPublisher }),
    );

    expect(pushMock).toHaveBeenCalledWith("/books?publisherPresence=missing");
  });

  it("keeps the header add-book button when the library has books without a publisher", async () => {
    mockEmptyBase({ booksWithoutPublisher: 4 });
    renderList();
    await screen.findByRole("button", { name: emptyCopy.openBooksWithoutPublisher });

    await userEvent.click(screen.getByRole("button", { name: messages.publishers.page.addBook }));

    expect(pushMock).toHaveBeenCalledWith("/books/new");
  });

  it("keeps the search on an empty base opened with a query so it can be reset", async () => {
    mockEmptyBase({ booksWithoutPublisher: 0 });
    renderList("?q=x");

    expect(await screen.findByRole("textbox", { name: COPY.searchLabel })).toHaveValue("x");
  });

  it("moves focus to the results heading when Clear all of the chips hides the toolbar", async () => {
    mockEmptyBase({ booksWithoutPublisher: 0 });
    renderList("?geography=foreign");
    await screen.findByText(emptyCopy.title);

    const chips = screen.getByRole("group", { name: COPY.filters.activeLabel });
    await userEvent.click(within(chips).getByRole("button", { name: COPY.filters.clearAll }));

    await waitFor(() =>
      expect(screen.getByRole("heading", { level: 2, name: COPY.resultsHeading })).toHaveFocus(),
    );
    expect(screen.queryByRole("textbox", { name: COPY.searchLabel })).not.toBeInTheDocument();
  });

  it("moves focus to the results heading when Clear all beside the results hides the toolbar", async () => {
    mockEmptyBase({ booksWithoutPublisher: 0 });
    renderList("?q=vi&filter=read");
    await screen.findByText(emptyCopy.title);

    await userEvent.click(screen.getByRole("button", { name: COPY.filters.clearAll }));

    await waitFor(() =>
      expect(screen.getByRole("heading", { level: 2, name: COPY.resultsHeading })).toHaveFocus(),
    );
    expect(screen.queryByRole("textbox", { name: COPY.searchLabel })).not.toBeInTheDocument();
  });

  it("lets the skeleton announce the first load once the empty base hides the toolbar", async () => {
    mockEmptyBase({ booksWithoutPublisher: 0 });
    respondToList = () => new Promise<Response>(() => undefined);

    renderList();

    expect(await screen.findByText(COPY.loading)).toBeInTheDocument();
    expect(
      screen
        .getAllByRole("status")
        .filter((status) => within(status).queryByText(COPY.loading) !== null),
    ).toHaveLength(1);
    expect(screen.queryByText(COPY.resultsLoading)).not.toBeInTheDocument();
  });

  it("shows the search zero right away while the summary is still loading", async () => {
    respondToList = () => jsonResponse(makePublishersPage([]));
    respondToSummary = () => new Promise<Response>(() => undefined);

    renderList("?q=vi");

    expect(
      await screen.findByText(messages.publishers.states.noSearchResults.title),
    ).toBeInTheDocument();
    expect(screen.queryByText(COPY.loading)).not.toBeInTheDocument();
  });

  it("offers adding a book once, from the empty state, when every book already has a publisher", async () => {
    respondToList = () => jsonResponse(makePublishersPage([]));
    respondToSummary = () =>
      jsonResponse(
        makePublishersSummary({
          booksWithoutPublisherCount: 0,
          booksWithPublisherCount: 5,
          publishersCount: 0,
        }),
      );
    renderList();

    expect(await screen.findByText(emptyCopy.description)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: emptyCopy.addBook })).toHaveLength(1);
  });

  it("owns a failed summary in one alert when the first-use empty needs it, and retries the summary", async () => {
    respondToList = () => jsonResponse(makePublishersPage([]));
    respondToSummary = () => jsonResponse({ message: "boom" }, 500);
    renderList();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(messages.publishers.states.error.title);
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.queryByText(messages.common.summaryError.title)).not.toBeInTheDocument();

    mockEmptyBase({ booksWithoutPublisher: 4 });
    await userEvent.click(
      within(alert).getByRole("button", { name: messages.publishers.states.error.retry }),
    );

    expect(
      await screen.findByRole("button", { name: emptyCopy.openBooksWithoutPublisher }),
    ).toBeInTheDocument();
    expect(requestsTo("/api/publishers/library/summary")).toHaveLength(2);
  });
});
