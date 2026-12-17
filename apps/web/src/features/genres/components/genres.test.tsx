import "@testing-library/jest-dom/vitest";

import type { GenreFacetsView, GenreStatsView, Paginator } from "@app/shared";
import type { OnUrlUpdateFunction, UrlUpdateEvent } from "nuqs/adapters/testing";
import type { ComponentProps } from "react";

import { createTranslator } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, describe, expect, it, vi } from "vitest";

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
  makeGenresOverview,
  makeGenreStats,
  makeGenreSummary,
  makeSummaryGenre,
} from "../model/genres.fixtures";
import { Genres } from "./genres";

const routerPush = vi.fn();

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>,
  usePathname: () => "/genres",
  useRouter: () => ({ push: routerPush, replace: vi.fn() }),
}));

type RecordedRequest = { path: string; searchParams: URLSearchParams };

type Replies = {
  facets?: Reply;
  overview?: Reply;
  stats?: Reply;
  summary?: Reply;
};

type Reply = (request: RecordedRequest) => Promise<Response>;

const CONTENT_STATE_COPY = messages.common.contentState;
const FILTER_COPY = messages.common.filters;
const RESULTS_COPY = messages.common.collection.results;
const translateFilters = createTranslator({ locale: "uk", messages, namespace: "common.filters" });
const translateResults = createTranslator({ locale: "uk", messages, namespace: "genres.results" });
const translateChips = createTranslator({
  locale: "uk",
  messages,
  namespace: "genres.activeFilters",
});

const PATHS = {
  facets: "/api/genres/facets",
  overview: "/api/genres/overview",
  stats: "/api/genres/stats",
  summary: "/api/genres/summary",
} as const;

const FANTASY = makeGenreStats({
  averageRating: 8.64,
  booksCount: 66,
  coverUrls: ["/c1.jpg", "/c2.jpg", "/c3.jpg", "/c4.jpg"],
  ratedBooksCount: 7,
  readCount: 18,
  readingQueueCount: 3,
});
const ROMANCE = makeGenreStats({ booksCount: 4, key: "romance", label: "Романтика", readCount: 4 });
const MYSTERY = makeGenreStats({ booksCount: 2, key: "mystery", label: "Детектив" });

const FACETS: GenreFacetsView = {
  groups: [
    { key: "fiction", label: "Художня література" },
    { key: "nonfiction", label: "Нехудожня література" },
  ],
  quickCounts: { all: 3, finished: 2, in_queue: 1, unread: 2, want_to_buy: 0 },
};

const OVERVIEW = makeGenresOverview({
  dormantGenres: [
    {
      booksCount: 12,
      key: "mystery",
      label: "Детектив",
      lastReadingActivityAt: "2026-02-01",
      readCount: 6,
    },
  ],
  unratedFinishedGenres: [
    {
      key: "romance",
      label: "Романтика",
      latestUnratedFinishedAt: "2026-09-01",
      unratedFinishedCount: 4,
    },
  ],
});

const SUMMARY_LABELS = [
  "Жанрів у бібліотеці",
  "Найчастіший жанр",
  "Найвище оцінюєте",
  "Найбільше прочитано",
  "Найбільше в черзі",
  "Найбільше хочете придбати",
] as const;

const summaryError = messages.common.summaryError;
const summaryPanelCopy = messages.genres.summary.panel;
const statesCopy = messages.genres.states;

const requests: RecordedRequest[] = [];

const viewport = mockIntersectionObserver();

afterEach(() => {
  vi.unstubAllGlobals();
  requests.length = 0;
  routerPush.mockClear();
});

describe("Genres page", () => {
  it("renders the page heading, six summary cards and the genre grid", async () => {
    mockGenresApi();

    renderGenres();

    expect(screen.getByRole("heading", { level: 1, name: "Жанри" })).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "Фентезі" })).toHaveAttribute(
      "href",
      "/books?genre=fantasy",
    );
    await waitFor(() => expect(summaryCards()).toHaveLength(6));
    expect(summaryCards().map(cardLabel)).toEqual(SUMMARY_LABELS);
    expect(screen.getByRole("button", { name: "Огляд жанрів" })).toBeInTheDocument();
  });

  it("shows six skeleton cards while the first page loads", () => {
    mockGenresApi({ stats: () => new Promise<Response>(() => undefined) });

    renderGenres();

    const loading = screen.getByRole("generic", { busy: true });
    expect(loading.querySelectorAll('[data-slot="genre-card-skeleton"]')).toHaveLength(6);
  });

  it("announces the first load once, from the toolbar skeleton", () => {
    mockGenresApi({ stats: () => new Promise<Response>(() => undefined) });

    renderGenres();

    const announcing = announcingStatuses();
    expect(announcing).toHaveLength(1);
    expect(announcing[0]).toHaveTextContent(RESULTS_COPY.loading);
  });

  it("asks the backend for the first page of 24 genres in the default order", async () => {
    mockGenresApi();

    renderGenres();

    await screen.findByRole("link", { name: "Фентезі" });
    const params = lastRequest(PATHS.stats).searchParams;
    expect(params.get("pageNumber")).toBe("1");
    expect(params.get("pageSize")).toBe("24");
    expect(params.get("sort")).toBe("books_count_desc");
    expect(params.get("filter")).toBe("all");
    expect(params.has("q")).toBe(false);
  });
});

describe("Genres search", () => {
  it("commits a search only from two characters and keeps the other criteria", async () => {
    mockGenresApi();
    const url = trackUrl();

    renderGenres("?filter=unread&sort=name_asc", url.onUrlUpdate);
    const search = await screen.findByLabelText("Пошук жанру");

    await userEvent.type(search, "ф");
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(requestsTo(PATHS.stats).some(({ searchParams }) => searchParams.has("q"))).toBe(false);

    await userEvent.type(search, "е");
    await waitFor(() => expect(lastUrl(url.events).get("q")).toBe("фе"));
    await waitFor(() => expect(lastRequest(PATHS.stats).searchParams.get("q")).toBe("фе"));
    expect(lastRequest(PATHS.stats).searchParams.get("filter")).toBe("unread");
    expect(lastRequest(PATHS.stats).searchParams.get("sort")).toBe("name_asc");
    expect(lastRequest(PATHS.facets).searchParams.get("q")).toBe("фе");
  });

  it("removes the search from the URL at once when cleared", async () => {
    mockGenresApi();
    const url = trackUrl();

    renderGenres("?q=фент", url.onUrlUpdate);

    await userEvent.click(await screen.findByRole("button", { name: "Очистити пошук" }));

    await waitFor(() => expect(lastUrl(url.events).has("q")).toBe(false));
  });
});

describe("Genres sort and filters", () => {
  it("sends the chosen quick filter to the list but not to the facets", async () => {
    mockGenresApi();
    const url = trackUrl();

    renderGenres("", url.onUrlUpdate);

    await userEvent.click(await screen.findByRole("radio", { name: /Є непрочитані/ }));

    await waitFor(() => expect(lastUrl(url.events).get("filter")).toBe("unread"));
    await waitFor(() => expect(lastRequest(PATHS.stats).searchParams.get("filter")).toBe("unread"));
    expect(requestsTo(PATHS.facets).every(({ searchParams }) => !searchParams.has("filter"))).toBe(
      true,
    );
  });

  it("shows the contextual quick-filter counts from the facets", async () => {
    mockGenresApi();

    renderGenres();

    expect(await screen.findByRole("radio", { name: "Є прочитані 2" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Є бажані 0" })).toBeInTheDocument();
  });

  it("applies group and books-count filters from the sheet in one step", async () => {
    mockGenresApi();
    const url = trackUrl();

    renderGenres("?sort=rating_desc", url.onUrlUpdate);

    await userEvent.click(await screen.findByRole("button", { name: FILTER_COPY.trigger }));
    const sheet = await screen.findByRole("dialog", { name: FILTER_COPY.title });
    await userEvent.click(within(sheet).getByRole("button", { name: "Художня література" }));
    await userEvent.click(within(sheet).getByRole("button", { name: "Нехудожня література" }));
    await userEvent.type(within(sheet).getByLabelText("Від"), "3");
    await userEvent.click(within(sheet).getByRole("button", { name: FILTER_COPY.apply }));

    await waitFor(() => expect(lastUrl(url.events).get("group")).toBe("fiction,nonfiction"));
    const params = await waitFor(() => {
      const last = lastRequest(PATHS.stats).searchParams;
      expect(last.getAll("group")).toEqual(["fiction", "nonfiction"]);
      return last;
    });
    expect(params.get("booksMin")).toBe("3");
    expect(params.get("sort")).toBe("rating_desc");
    expect(
      screen.getByRole("button", { name: translateFilters("triggerCount", { count: 2 }) }),
    ).toBeInTheDocument();
  });

  it("groups the books range under its title with visible bounds", async () => {
    mockGenresApi();

    renderGenres();

    await userEvent.click(await screen.findByRole("button", { name: FILTER_COPY.trigger }));
    const sheet = await screen.findByRole("dialog", { name: FILTER_COPY.title });
    const range = within(sheet).getByRole("group", { name: "Кількість книг" });
    expect(within(range).getByLabelText("Від")).toBeVisible();
    expect(within(range).getByLabelText("До")).toBeVisible();
  });

  it("formats the rating range for the locale", async () => {
    mockGenresApi();

    renderGenres("?ratingMin=6.5&ratingMax=9");

    await userEvent.click(await screen.findByRole("button", { name: /Фільтри/ }));
    const sheet = await screen.findByRole("dialog", { name: FILTER_COPY.title });
    expect(within(sheet).getByText("6,5 – 9,0")).toBeInTheDocument();
  });

  it("refuses to apply a books range whose minimum exceeds the maximum", async () => {
    mockGenresApi();

    renderGenres();

    await userEvent.click(await screen.findByRole("button", { name: FILTER_COPY.trigger }));
    const sheet = await screen.findByRole("dialog", { name: FILTER_COPY.title });
    await userEvent.type(within(sheet).getByLabelText("Від"), "9");
    await userEvent.type(within(sheet).getByLabelText("До"), "2");

    expect(within(sheet).getByText(FILTER_COPY.rangeError)).toBeInTheDocument();
    expect(within(sheet).queryByRole("alert")).not.toBeInTheDocument();
    expect(within(sheet).getByLabelText("Від")).toHaveAccessibleDescription(FILTER_COPY.rangeError);
    expect(within(sheet).getByRole("button", { name: FILTER_COPY.apply })).toBeDisabled();
  });

  it("shows a removable chip for every applied advanced filter", async () => {
    mockGenresApi();

    renderGenres("?group=fiction&booksMin=3&booksMax=10&ratingMin=6.5&ratingMax=9");

    const chips = await screen.findByRole("group", { name: FILTER_COPY.activeLabel });
    expect(
      await within(chips).findByRole("button", { name: removeChipLabel("Художня література") }),
    ).toBeInTheDocument();
    expect(
      within(chips).getByRole("button", {
        name: removeChipLabel(translateChips("booksRange", { max: 10, min: 3 })),
      }),
    ).toBeInTheDocument();
    expect(
      within(chips).getByRole("button", {
        name: removeChipLabel(translateChips("ratingRange", { max: "9,0", min: "6,5" })),
      }),
    ).toBeInTheDocument();
  });

  it("drops only the removed group from the list request", async () => {
    mockGenresApi();

    renderGenres("?group=fiction,nonfiction&booksMin=3");

    const chips = await screen.findByRole("group", { name: FILTER_COPY.activeLabel });
    await waitFor(() =>
      expect(lastRequest(PATHS.stats).searchParams.getAll("group")).toEqual([
        "fiction",
        "nonfiction",
      ]),
    );
    await userEvent.click(
      await within(chips).findByRole("button", { name: removeChipLabel("Художня література") }),
    );

    await waitFor(() =>
      expect(lastRequest(PATHS.stats).searchParams.getAll("group")).toEqual(["nonfiction"]),
    );
    expect(lastRequest(PATHS.stats).searchParams.get("booksMin")).toBe("3");
  });

  it("drops the books range from the list request when its chip is removed", async () => {
    mockGenresApi();

    renderGenres("?booksMin=3&booksMax=10&ratingMin=6.5");

    const chips = await screen.findByRole("group", { name: FILTER_COPY.activeLabel });
    await waitFor(() => expect(lastRequest(PATHS.stats).searchParams.get("booksMax")).toBe("10"));
    await userEvent.click(
      within(chips).getByRole("button", {
        name: removeChipLabel(translateChips("booksRange", { max: 10, min: 3 })),
      }),
    );

    await waitFor(() => expect(lastRequest(PATHS.stats).searchParams.has("booksMin")).toBe(false));
    expect(lastRequest(PATHS.stats).searchParams.has("booksMax")).toBe(false);
    expect(lastRequest(PATHS.stats).searchParams.get("ratingMin")).toBe("6.5");
  });

  it("drops the rating range from the list request when its chip is removed", async () => {
    mockGenresApi();

    renderGenres("?ratingMin=6.5&ratingMax=9&booksMin=3");

    const chips = await screen.findByRole("group", { name: FILTER_COPY.activeLabel });
    await waitFor(() => expect(lastRequest(PATHS.stats).searchParams.get("ratingMax")).toBe("9"));
    await userEvent.click(
      within(chips).getByRole("button", {
        name: removeChipLabel(translateChips("ratingRange", { max: "9,0", min: "6,5" })),
      }),
    );

    await waitFor(() => expect(lastRequest(PATHS.stats).searchParams.has("ratingMin")).toBe(false));
    expect(lastRequest(PATHS.stats).searchParams.has("ratingMax")).toBe(false);
    expect(lastRequest(PATHS.stats).searchParams.get("booksMin")).toBe("3");
  });
});

describe("Genres list states", () => {
  it("appends the next page without pulling focus away from the reader", async () => {
    mockGenresApi({
      stats: ({ searchParams }) =>
        json(
          searchParams.get("pageNumber") === "2"
            ? page([MYSTERY], { page: 2, pagesCount: 2, totalCount: 3 })
            : page([FANTASY, ROMANCE], { pagesCount: 2, totalCount: 3 }),
        ),
    });

    renderGenres();

    await screen.findByRole("link", { name: "Фентезі" });
    viewport.enterViewport();

    await screen.findByRole("link", { name: "Детектив" });
    expect(document.body).toHaveFocus();
    expect(screen.getByRole("link", { name: "Фентезі" })).toBeInTheDocument();

    viewport.enterViewport();
    expect(requestsTo(PATHS.stats)).toHaveLength(2);
  });

  it("keeps the current cards dimmed while new criteria load", async () => {
    mockGenresApi({
      stats: ({ searchParams }) =>
        searchParams.get("filter") === "unread"
          ? new Promise<Response>(() => undefined)
          : json(page([FANTASY, ROMANCE], { pagesCount: 2, totalCount: 3 })),
    });

    renderGenres();

    await userEvent.click(await screen.findByRole("radio", { name: /Є непрочитані/ }));

    const refreshing = await screen.findByRole("generic", { busy: true });
    expect(within(refreshing).getByRole("link", { name: "Фентезі" })).toBeInTheDocument();
    expect(screen.getAllByRole("generic", { busy: true })).toHaveLength(1);
    expect(screen.queryByText(RESULTS_COPY.loading)).not.toBeInTheDocument();

    viewport.enterViewport();
    expect(
      requestsTo(PATHS.stats).some(({ searchParams }) => searchParams.get("pageNumber") === "2"),
    ).toBe(false);
  });

  it("keeps the loaded cards and offers an inline retry when the next page fails", async () => {
    mockGenresApi({
      stats: ({ searchParams }) =>
        searchParams.get("pageNumber") === "2"
          ? failure(500)()
          : json(page([FANTASY, ROMANCE], { pagesCount: 2, totalCount: 3 })),
    });

    renderGenres();

    await screen.findByRole("link", { name: "Фентезі" });
    viewport.enterViewport();

    const alert = await screen.findByText("Не вдалося завантажити ще жанри.");
    expect(alert.closest('[role="alert"]')).not.toBeNull();
    expect(screen.getByRole("link", { name: "Фентезі" })).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Спробувати знову" })).toHaveFocus(),
    );
  });

  it("does not pull focus to a later list after a failed next page", async () => {
    mockGenresApi({
      stats: ({ searchParams }) => {
        if (searchParams.get("pageNumber") === "2") return failure(500)();
        if (searchParams.get("filter") === "unread") {
          return json(page([FANTASY, ROMANCE, MYSTERY], { totalCount: 3 }));
        }
        return json(page([FANTASY, ROMANCE], { pagesCount: 2, totalCount: 3 }));
      },
    });

    renderGenres();

    await screen.findByRole("link", { name: "Фентезі" });
    viewport.enterViewport();
    await screen.findByText("Не вдалося завантажити ще жанри.");
    const quickFilter = screen.getByRole("radio", { name: /Є непрочитані/ });
    await userEvent.click(quickFilter);

    await screen.findByRole("link", { name: "Детектив" });
    expect(screen.getByRole("link", { name: "Детектив" })).not.toHaveFocus();
    expect(quickFilter).toHaveFocus();
  });

  it("forgets a pending next-page focus target when the list criteria change", async () => {
    mockGenresApi({
      stats: ({ searchParams }) => {
        if (searchParams.get("pageNumber") === "2") return new Promise<Response>(() => undefined);
        if (searchParams.get("filter") === "unread") {
          return json(page([FANTASY, ROMANCE, MYSTERY], { totalCount: 3 }));
        }
        return json(page([FANTASY, ROMANCE], { pagesCount: 2, totalCount: 3 }));
      },
    });

    renderGenres();

    await screen.findByRole("link", { name: "Фентезі" });
    viewport.enterViewport();
    const quickFilter = screen.getByRole("radio", { name: /Є непрочитані/ });
    await userEvent.click(quickFilter);

    await screen.findByRole("link", { name: "Детектив" });
    expect(quickFilter).toHaveFocus();
  });

  it("shows how many genres are listed as visible text", async () => {
    mockGenresApi();

    renderGenres();

    expect(await screen.findByText(translateResults("total", { count: 2 }))).toBeVisible();
  });

  it("clears only the search when a search finds nothing", async () => {
    mockGenresApi({
      stats: ({ searchParams }) => json(page(searchParams.has("q") ? [] : [FANTASY])),
    });
    const url = trackUrl();

    renderGenres("?q=ццц&sort=name_asc", url.onUrlUpdate);

    expect(
      await screen.findByRole("heading", { name: statesCopy.emptySearch.title }),
    ).toBeInTheDocument();
    expect(screen.getByText(RESULTS_COPY.empty)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: FILTER_COPY.clearAll })).not.toBeInTheDocument();
    await userEvent.click(emptyStateAction(statesCopy.emptySearch.action));

    expect(screen.getByLabelText("Пошук жанру")).toHaveFocus();
    await waitFor(() => expect(lastUrl(url.events).has("q")).toBe(false));
    expect(lastUrl(url.events).get("sort")).toBe("name_asc");
  });

  it("clears the search and every filter in one update from a combined zero, keeping the sort", async () => {
    mockGenresApi({
      stats: ({ searchParams }) => json(page(searchParams.has("group") ? [] : [FANTASY])),
    });
    const url = trackUrl();

    renderGenres("?q=фе&filter=want_to_buy&group=fiction&sort=name_asc", url.onUrlUpdate);

    expect(
      await screen.findByRole("heading", { name: statesCopy.emptyFilters.title }),
    ).toBeInTheDocument();
    expect(screen.getByText(CONTENT_STATE_COPY.combined.description)).toBeInTheDocument();
    const updatesBefore = url.events.length;
    await userEvent.click(
      screen.getByRole("button", { name: CONTENT_STATE_COPY.clearAllCriteria }),
    );

    expect(screen.getByLabelText("Пошук жанру")).toHaveFocus();
    await waitFor(() => expect(url.events.length).toBeGreaterThan(updatesBefore));
    expect(url.events.at(updatesBefore)?.searchParams.toString()).toBe("sort=name_asc");
  });

  it("hides the toolbar and sends the user to the Library when no book has a genre", async () => {
    mockGenresApi({ stats: () => json(page([])) });

    renderGenres();

    expect(
      await screen.findByRole("heading", { name: statesCopy.empty.title }),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole("presentation").map((image) => image.getAttribute("src")),
    ).toContainEqual(expect.stringContaining("empty-genres.png"));
    expect(screen.queryByLabelText("Пошук жанру")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Перейти до бібліотеки" }));
    expect(routerPush).toHaveBeenCalledWith("/books");
  });

  it("names the no-genres state once on an account without books", async () => {
    mockGenresApi({
      stats: () => json(page([])),
      summary: () => json(emptyGenreSummary({ libraryBooksCount: 0 })),
    });

    renderGenres();

    expect(await screen.findByText(statesCopy.empty.noBooksDescription)).toBeInTheDocument();
    expect(screen.getAllByText(statesCopy.empty.title)).toHaveLength(1);
  });

  it("names the no-genres state once when the books carry no genre", async () => {
    mockGenresApi({
      stats: () => json(page([])),
      summary: () => json(emptyGenreSummary({ libraryBooksCount: 5 })),
    });

    renderGenres();

    expect(await screen.findByText(statesCopy.empty.description)).toBeInTheDocument();
    expect(screen.getAllByText(statesCopy.empty.title)).toHaveLength(1);
  });

  it("announces the library check once, from the content skeleton, when the list comes back empty", async () => {
    mockGenresApi({
      stats: () => json(page([])),
      summary: () => new Promise<Response>(() => undefined),
    });

    renderGenres();

    expect(await screen.findByText(messages.genres.list.loading)).toBeInTheDocument();
    expect(announcingStatuses()).toHaveLength(1);
    expect(screen.queryByLabelText("Пошук жанру")).not.toBeInTheDocument();
  });

  it("moves focus to the results heading when Clear all hides the toolbar of a library without genres", async () => {
    mockGenresApi({
      stats: () => json(page([])),
      summary: () => json(emptyGenreSummary({ libraryBooksCount: 5 })),
    });

    renderGenres("?group=fiction");

    const chips = await screen.findByRole("group", { name: FILTER_COPY.activeLabel });
    await userEvent.click(within(chips).getByRole("button", { name: FILTER_COPY.clearAll }));

    await waitFor(() =>
      expect(
        screen.getByRole("heading", { level: 2, name: messages.genres.page.resultsTitle }),
      ).toHaveFocus(),
    );
    expect(screen.queryByLabelText("Пошук жанру")).not.toBeInTheDocument();
  });

  it("still announces a search that finds nothing", async () => {
    mockGenresApi({ stats: () => json(page([])) });

    renderGenres("?q=zzz");

    expect(await screen.findByText(RESULTS_COPY.empty)).toBeInTheDocument();
  });

  it("shows a retry in place of the list when the first page fails, hiding the unused toolbar but keeping the insights", async () => {
    mockGenresApi({ stats: failure(500) });

    renderGenres();

    expect(await screen.findByRole("button", { name: "Спробувати ще раз" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Не вдалося завантажити жанри");
    expect(screen.queryByLabelText("Пошук жанру")).not.toBeInTheDocument();
    expect(await screen.findByRole("complementary", { name: "Для вас" })).toBeInTheDocument();
  });

  it("keeps the same focused search box through a search and a retry after the first page fails", async () => {
    mockGenresApi({ stats: failure(500) });

    renderGenres("?group=fiction");

    expect(await screen.findByRole("button", { name: statesCopy.error.retry })).toBeInTheDocument();
    const search = screen.getByLabelText("Пошук жанру");
    await userEvent.click(search);
    await userEvent.type(search, "фе");

    await waitFor(() => expect(lastRequest(PATHS.stats).searchParams.get("q")).toBe("фе"));
    expect(await screen.findByRole("alert")).toHaveTextContent(statesCopy.error.title);
    expect(screen.getByLabelText("Пошук жанру")).toBe(search);
    expect(search).toHaveFocus();
    expect(search).toHaveValue("фе");

    mockGenresApi({ stats: () => json(page([FANTASY])) });
    await userEvent.click(screen.getByRole("button", { name: statesCopy.error.retry }));

    expect(await screen.findByRole("link", { name: "Фентезі" })).toBeInTheDocument();
    expect(screen.getByLabelText("Пошук жанру")).toHaveValue("фе");
    const announcing = screen.getAllByRole("status").filter((status) => status.textContent !== "");
    expect(announcing).toHaveLength(1);
    expect(announcing[0]).toHaveTextContent(translateResults("found", { count: 1 }));
  });
});

describe("Genres summary", () => {
  it("names the leading genres and the tie on the summary cards", async () => {
    const fantasy = makeSummaryGenre();
    const romance = makeSummaryGenre({ key: "romance", label: "Романтика" });
    mockGenresApi({
      summary: () =>
        json(
          makeGenreSummary({
            mostRead: { leaders: [fantasy, romance], leadersCount: 4 },
          }),
        ),
    });

    renderGenres();

    await waitFor(() => expect(summaryCards()).toHaveLength(6));
    expect(summaryCardText("Жанрів у бібліотеці")).toContain("у 124 книгах");
    expect(summaryCardText("Найчастіший жанр")).toContain("66 книг у цьому жанрі");
    expect(summaryCardText("Найвище оцінюєте")).toContain("Середня оцінка 8,9 · 7 оцінених книг");
    expect(summaryCardText("Найбільше прочитано")).toContain("Фентезі, Романтика");
    expect(summaryCardText("Найбільше прочитано")).toContain(
      "ще 2 жанри мають по 24 прочитані книги",
    );
    expect(summaryCardText("Найбільше в черзі")).toContain("12 із 66 книг жанру в черзі");
  });

  it("drops the six summary cards instead of inventing zeros while no book has a genre", async () => {
    mockGenresApi({
      stats: () => json(page([])),
      summary: () => json(emptyGenreSummary({ libraryBooksCount: 0 })),
    });

    renderGenres();

    await screen.findByRole("heading", { name: statesCopy.empty.title });
    expect(summaryCards()).toHaveLength(0);
    expect(screen.queryByText(messages.genres.summary.facts.emptyLibrary)).not.toBeInTheDocument();
  });

  it("shows the no-genres message once while no book has a genre", async () => {
    mockGenresApi({
      stats: () => json(page([])),
      summary: () => json(emptyGenreSummary({ libraryBooksCount: 5 })),
    });

    renderGenres();

    await screen.findByRole("heading", { name: statesCopy.empty.title });
    expect(screen.getAllByRole("heading", { name: statesCopy.empty.title })).toHaveLength(1);
    expect(
      screen.queryByText(messages.genres.summary.facts.noGenresOnBooks),
    ).not.toBeInTheDocument();
  });

  it("opens the create form when the account has no books", async () => {
    mockGenresApi({
      stats: () => json(page([])),
      summary: () => json(emptyGenreSummary({ libraryBooksCount: 0 })),
    });

    renderGenres();

    await userEvent.click(
      await screen.findByRole("button", { name: messages.books.firstBook.cta }),
    );
    expect(routerPush).toHaveBeenCalledWith("/books/new");
  });

  it("puts a retry in place of the summary cards when it fails, keeping the panel trigger", async () => {
    mockGenresApi({ summary: failure(500) });

    renderGenres();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(summaryError.title);
    expect(within(alert).getByRole("button", { name: summaryError.retry })).toBeInTheDocument();
    expect(summaryCards()).toHaveLength(0);
    expect(screen.getByRole("button", { name: summaryPanelCopy.trigger })).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "Фентезі" })).toBeInTheDocument();
  });

  it("asks for the summary again from the retry and shows the cards it returns", async () => {
    mockGenresApi({
      summary: () =>
        requestsTo(PATHS.summary).length === 1 ? failure(500)() : json(makeGenreSummary()),
    });

    renderGenres();

    const alert = await screen.findByRole("alert");
    await userEvent.click(within(alert).getByRole("button", { name: summaryError.retry }));

    await waitFor(() => expect(summaryCards()).toHaveLength(6));
    expect(requestsTo(PATHS.summary)).toHaveLength(2);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows the failed summary as a single alert with a retry inside the phone panel", async () => {
    stubNarrowViewport();
    mockGenresApi({ summary: failure(500) });

    renderGenres();

    await waitFor(() => expect(requestsTo(PATHS.summary)).toHaveLength(1));
    await userEvent.click(screen.getByRole("button", { name: summaryPanelCopy.trigger }));
    const panel = await screen.findByRole("dialog", { name: summaryPanelCopy.title });
    expect(await within(panel).findAllByRole("alert")).toHaveLength(1);
    expect(within(panel).getByRole("alert")).toHaveTextContent(summaryError.title);
    expect(within(panel).getByRole("button", { name: summaryError.retry })).toBeInTheDocument();
  });
});

describe("Genres insights", () => {
  it("renders the available blocks in their fixed order in the sidebar", async () => {
    mockGenresApi();

    renderGenres();

    const sidebar = within(await screen.findByRole("complementary", { name: "Для вас" }));
    expect(
      sidebar.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent),
    ).toEqual(["Давно не повертались", "Є що оцінити"]);
    expect(sidebar.getByRole("link", { name: /Детектив/ })).toHaveAttribute(
      "href",
      "/books?genre=mystery",
    );
    const unrated = new URL(
      sidebar.getByRole("link", { name: /Романтика/ }).getAttribute("href") ?? "",
      "http://localhost",
    );
    expect(unrated.pathname).toBe("/books");
    expect(Object.fromEntries(unrated.searchParams)).toEqual({
      genre: "romance",
      hasRating: "false",
      status: "finished",
    });
    expect(sidebar.getByText("6 із 12 прочитано")).toBeInTheDocument();
    expect(sidebar.getByText("4 книги без оцінки")).toBeInTheDocument();
  });

  it("offers the phone trigger for the same insights", async () => {
    stubNarrowViewport();
    mockGenresApi();

    renderGenres();

    await userEvent.click(await screen.findByRole("button", { name: "Для вас" }));
    const panel = await screen.findByRole("dialog", { name: "Для вас" });
    expect(within(panel).getByRole("heading", { name: "Давно не повертались" })).toBeVisible();
    expect(requestsTo(PATHS.overview)).toHaveLength(1);
  });

  it("renders no insight surface when every block is empty", async () => {
    mockGenresApi({ overview: () => json(makeGenresOverview()) });

    renderGenres();

    await screen.findByRole("link", { name: "Фентезі" });
    await waitFor(() => expect(requestsTo(PATHS.overview)).toHaveLength(1));
    await waitFor(() =>
      expect(document.querySelector('[data-slot="genres-insights-placeholder"]')).toBeNull(),
    );
    expect(screen.queryByRole("complementary", { name: "Для вас" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Для вас" })).not.toBeInTheDocument();
  });

  it("puts its own retry in the sidebar when the overview fails and keeps the list usable", async () => {
    mockGenresApi({
      overview: () => (requestsTo(PATHS.overview).length === 1 ? failure(500)() : json(OVERVIEW)),
    });

    renderGenres();

    expect(await screen.findByRole("link", { name: "Фентезі" })).toBeInTheDocument();
    const sidebar = await screen.findByRole("complementary", { name: "Для вас" });
    const alert = within(sidebar).getByRole("alert");
    expect(alert).toHaveTextContent(messages.genres.insights.error);
    expect(screen.getByLabelText("Пошук жанру")).toBeInTheDocument();

    await userEvent.click(within(alert).getByRole("button", { name: summaryError.retry }));

    expect(await within(sidebar).findByText("Детектив")).toBeInTheDocument();
    expect(requestsTo(PATHS.overview)).toHaveLength(2);
  });

  it("does not ask for the insights again when the list criteria change", async () => {
    mockGenresApi();

    renderGenres();

    await userEvent.click(await screen.findByRole("radio", { name: /Є в черзі/ }));
    await waitFor(() =>
      expect(lastRequest(PATHS.stats).searchParams.get("filter")).toBe("in_queue"),
    );
    expect(requestsTo(PATHS.overview)).toHaveLength(1);
    expect(requestsTo(PATHS.summary)).toHaveLength(1);
  });
});

function announcingStatuses(): HTMLElement[] {
  return screen.getAllByRole("status").filter((status) => status.textContent !== "");
}

function cardLabel(card: HTMLElement): string {
  return SUMMARY_LABELS.find((label) => within(card).queryByText(label) !== null) ?? "";
}

function emptyGenreSummary({ libraryBooksCount }: { libraryBooksCount: number }) {
  return makeGenreSummary({
    booksWithGenresCount: 0,
    highestRated: null,
    libraryBooksCount,
    mostFrequent: null,
    mostQueued: null,
    mostRead: null,
    mostWantedToBuy: null,
    usedGenresCount: 0,
  });
}

function emptyStateAction(name: string): HTMLElement {
  const matches = screen.getAllByRole("button", { name });
  const action = matches.at(-1);
  if (matches.length !== 2 || action === undefined) {
    throw new Error(`expected a toolbar and an empty-state action named ${name}`);
  }
  return action;
}

function failure(status: number): () => Promise<Response> {
  return () => Promise.resolve(new Response("{}", { status }));
}

function json(body: unknown): Promise<Response> {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      headers: { "Content-Type": "application/json" },
      status: 200,
    }),
  );
}

function lastRequest(path: string): RecordedRequest {
  const request = requestsTo(path).at(-1);
  if (request === undefined) throw new Error(`no request to ${path}`);
  return request;
}

function lastUrl(events: UrlUpdateEvent[]): URLSearchParams {
  return events.at(-1)?.searchParams ?? new URLSearchParams();
}

function mockGenresApi(replies: Replies = {}) {
  const {
    facets = () => json(FACETS),
    overview = () => json(OVERVIEW),
    stats = () => json(page([FANTASY, ROMANCE])),
    summary = () => json(makeGenreSummary()),
  } = replies;
  const handlers: Record<string, Reply> = {
    [PATHS.facets]: facets,
    [PATHS.overview]: overview,
    [PATHS.stats]: stats,
    [PATHS.summary]: summary,
  };

  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL) => {
      const url = new URL(String(input), "http://localhost");
      const request = { path: url.pathname, searchParams: url.searchParams };
      requests.push(request);
      const handler = handlers[url.pathname];
      return handler === undefined ? failure(404)() : handler(request);
    }),
  );
}

function page(
  items: GenreStatsView[],
  overrides: Partial<Paginator<GenreStatsView>> = {},
): Paginator<GenreStatsView> {
  return {
    items,
    page: 1,
    pagesCount: items.length === 0 ? 0 : 1,
    pageSize: 24,
    totalCount: items.length,
    ...overrides,
  };
}

function removeChipLabel(label: string): string {
  return translateFilters("removeFilter", { label });
}

function renderGenres(searchParams = "", onUrlUpdate?: OnUrlUpdateFunction) {
  return renderWithProviders(
    <NuqsTestingAdapter hasMemory onUrlUpdate={onUrlUpdate} searchParams={searchParams}>
      <Genres />
    </NuqsTestingAdapter>,
  );
}

function requestsTo(path: string): RecordedRequest[] {
  return requests.filter((request) => request.path === path);
}

function stubNarrowViewport() {
  vi.stubGlobal("matchMedia", (media: string) => ({
    addEventListener: vi.fn(),
    matches: false,
    media,
    removeEventListener: vi.fn(),
  }));
}

function summaryCards(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>('[data-slot="stat-card"]')];
}

function summaryCardText(label: string): string {
  const card = summaryCards().find((element) => cardLabel(element) === label);
  if (card === undefined) throw new Error(`no summary card labelled ${label}`);
  return card.textContent ?? "";
}

function trackUrl() {
  const events: UrlUpdateEvent[] = [];
  const onUrlUpdate: OnUrlUpdateFunction = (event) => {
    events.push(event);
  };
  return { events, onUrlUpdate };
}
