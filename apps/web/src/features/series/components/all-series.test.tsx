import type { Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { createTranslator } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import { seriesKeys } from "../api/series-keys";
import { makeSeriesOverview, makeSeriesView } from "../model/series.fixtures";
import { AllSeries } from "./all-series";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

const common = messages.common;
const loadMoreError = common.contentState.loadMoreError;
const seriesStates = messages.series.states;
const resultsTitle = messages.series.page.resultsTitle;
const searchLabel = messages.series.toolbar.searchLabel;
const filterSections = messages.series.filters.sections;
const completenessCopy = messages.series.filters.completeness;
const { readingFilter, statusFilter } = messages.series;
const translateFilters = createTranslator({ locale: "uk", messages, namespace: "common.filters" });
const translateResults = createTranslator({ locale: "uk", messages, namespace: "series.results" });

const SERIES_LIST = { pagesCount: 3, pageSize: 100 } as const;

type SeriesPageRequest = { attempt: number; pageNumber: number };

const fetchMock = vi.fn<(input: RequestInfo | URL) => Promise<Response>>();
const requestedPages: number[] = [];

let overviewRequests = 0;
let replyToOverview: (attempt: number) => Promise<Response>;
let replyToSeriesPage: (request: SeriesPageRequest) => Promise<Response>;

beforeEach(() => {
  requestedPages.length = 0;
  overviewRequests = 0;
  replyToOverview = () => json(makeSeriesOverview());
  replyToSeriesPage = seriesPage;
  fetchMock.mockReset();
  fetchMock.mockImplementation(reply);
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("AllSeries auto paging", () => {
  it("loads every page without user action", async () => {
    renderAllSeries();

    expect(
      await screen.findByRole("heading", { level: 3, name: seriesName(3) }),
    ).toBeInTheDocument();
    expect(requestedPages).toEqual([1, 2, 3]);
  });
});

describe("AllSeries next page failure", () => {
  it("keeps the first page and shows the retry in the list footer, not the refresh banner", async () => {
    replyToSeriesPage = failSecondPage;
    renderAllSeries();

    const footer = await screen.findByRole("alert");
    expect(footer).toHaveTextContent(loadMoreError);
    expect(within(footer).getByRole("button", { name: common.retry })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: seriesName(1) })).toBeInTheDocument();
    expect(screen.queryByText(common.refetchError)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: seriesStates.error.title }),
    ).not.toBeInTheDocument();
  });

  it("asks for the failed page only once", async () => {
    replyToSeriesPage = failSecondPage;
    renderAllSeries();
    await screen.findByText(loadMoreError);

    await act(
      () =>
        new Promise<void>((resolve) => {
          setTimeout(resolve, 100);
        }),
    );

    expect(pageRequests(2)).toBe(1);
  });

  it("loads the remaining pages and clears the footer error when its retry succeeds", async () => {
    replyToSeriesPage = (request) =>
      request.pageNumber === 2 && request.attempt === 1 ? serverError() : seriesPage(request);
    renderAllSeries();

    await userEvent.click(await screen.findByRole("button", { name: common.retry }));

    expect(
      await screen.findByRole("heading", { level: 3, name: seriesName(3) }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: seriesName(2) })).toBeInTheDocument();
    expect(pageRequests(2)).toBe(2);
    expect(screen.queryByText(loadMoreError)).not.toBeInTheDocument();
  });
});

describe("AllSeries background refetch failure", () => {
  it("keeps the loaded series and shows the refresh banner instead of the error card", async () => {
    const { queryClient } = renderAllSeries();
    expect(
      await screen.findByRole("heading", { level: 3, name: seriesName(3) }),
    ).toBeInTheDocument();

    replyToSeriesPage = serverError;
    await act(() => queryClient.invalidateQueries({ queryKey: [...seriesKeys.root, "list"] }));

    expect(await screen.findByText(common.refetchError)).toBeInTheDocument();
    expect(pageRequests(1)).toBe(2);
    expect(screen.getByRole("heading", { level: 3, name: seriesName(1) })).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: seriesStates.error.title }),
    ).not.toBeInTheDocument();
  });
});

describe("AllSeries first load failure", () => {
  it("shows the error card with a retry and no refresh banner", async () => {
    replyToSeriesPage = serverError;
    renderAllSeries();

    expect(
      await screen.findByRole("heading", { name: seriesStates.error.title }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: seriesStates.error.retry })).toBeInTheDocument();
    expect(screen.queryByText(common.refetchError)).not.toBeInTheDocument();
  });

  it("hides the search when no query is applied", async () => {
    replyToSeriesPage = serverError;
    renderAllSeries();

    await screen.findByRole("heading", { name: seriesStates.error.title });

    expect(screen.queryByRole("textbox", { name: searchLabel })).not.toBeInTheDocument();
  });

  it("keeps the search field for an applied query so the reader can change it", async () => {
    replyToSeriesPage = serverError;
    renderAllSeries("?q=abc");

    await screen.findByRole("heading", { name: seriesStates.error.title });

    expect(screen.getByRole("textbox", { name: searchLabel })).toHaveValue("abc");
  });

  it("moves focus to the new retry button when the retried first load fails again", async () => {
    let failRetry = () => {};
    const retryFailure = new Promise<Response>((resolve) => {
      failRetry = () => resolve(serverError());
    });
    replyToSeriesPage = (request) => (request.attempt === 1 ? serverError() : retryFailure);
    renderAllSeries();
    (await screen.findByRole("button", { name: seriesStates.error.retry })).focus();

    await userEvent.keyboard("{Enter}");
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: seriesStates.error.retry }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("heading", { name: resultsTitle })).toHaveFocus();
    failRetry();

    expect(await screen.findByRole("button", { name: seriesStates.error.retry })).toHaveFocus();
    expect(pageRequests(1)).toBe(2);
  });
});

describe("AllSeries summary failure", () => {
  it("shows one summary error and no zero metrics when only the summary fails", async () => {
    replyToOverview = serverError;
    renderAllSeries();

    expect(
      await screen.findByRole("heading", { level: 3, name: seriesName(1) }),
    ).toBeInTheDocument();
    expect(await screen.findAllByText(common.summaryError.title)).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: common.summaryError.retry })).toHaveLength(1);
    expect(screen.queryByText(messages.series.summary.total)).not.toBeInTheDocument();
    expect(screen.queryByText(messages.series.attention.allClear)).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: messages.series.tabs.unfinished })).toBeInTheDocument();
  });

  it("shows one collection error that retries both the list and the summary", async () => {
    replyToOverview = (attempt) => (attempt === 1 ? serverError() : json(makeSeriesOverview()));
    replyToSeriesPage = (request) =>
      request.pageNumber === 1 && request.attempt === 1 ? serverError() : seriesPage(request);
    renderAllSeries();

    await screen.findByRole("heading", { name: seriesStates.error.title });
    await waitFor(() => expect(document.querySelector('[data-slot="skeleton"]')).toBeNull());
    expect(screen.queryByText(common.summaryError.title)).not.toBeInTheDocument();
    expect(screen.getAllByRole("alert")).toHaveLength(1);

    await userEvent.click(screen.getByRole("button", { name: seriesStates.error.retry }));

    expect(
      await screen.findByRole("heading", { level: 3, name: seriesName(1) }),
    ).toBeInTheDocument();
    expect(overviewRequests).toBe(2);
    expect(pageRequests(1)).toBe(2);
    expect(screen.queryByText(common.summaryError.title)).not.toBeInTheDocument();
  });
});

describe("AllSeries empty base", () => {
  it("hides the summary cards when the reader has no series", async () => {
    fetchMock.mockImplementation(replyWithNoSeries);
    renderAllSeries();

    await screen.findByRole("heading", { name: seriesStates.empty.title });

    expect(screen.queryByText(messages.series.summary.total)).not.toBeInTheDocument();
  });

  it("leaves one create action when the reader has no series", async () => {
    fetchMock.mockImplementation(replyWithNoSeries);
    renderAllSeries();

    await screen.findByRole("heading", { name: seriesStates.empty.title });

    expect(screen.getAllByRole("button", { name: messages.series.page.create })).toHaveLength(1);
  });

  it("keeps the search for a query in the url so it can be reset", async () => {
    fetchMock.mockImplementation(replyWithNoSeries);
    renderAllSeries("?q=abc");

    await screen.findByRole("heading", { name: seriesStates.empty.title });

    expect(screen.getByLabelText(messages.series.toolbar.searchLabel)).toHaveValue("abc");
    expect(screen.getAllByRole("button", { name: messages.series.page.create })).toHaveLength(1);
  });
});

describe("AllSeries advanced filters", () => {
  it("disables Apply and names the reason while the typed books range is inverted", async () => {
    const booksRange = messages.series.filters.range;
    renderAllSeries();

    await userEvent.click(await screen.findByRole("button", { name: common.filters.trigger }));
    const sheet = await screen.findByRole("dialog", { name: common.filters.title });
    const apply = within(sheet).getByRole("button", { name: common.filters.apply });
    expect(apply).toBeEnabled();

    const booksFrom = within(sheet).getByRole("textbox", { name: booksRange.booksMin });
    await userEvent.type(booksFrom, "9");
    await userEvent.type(within(sheet).getByRole("textbox", { name: booksRange.booksMax }), "2");

    expect(apply).toBeDisabled();
    expect(booksFrom).toHaveAccessibleDescription(common.filters.rangeError);
  });

  it("sends the cycle status and the reading state together only on Apply", async () => {
    renderAllSeries();
    await screen.findByRole("heading", { level: 3, name: seriesName(1) });
    const sheet = await openFilters();
    const status = filterSection(sheet, filterSections.status);
    const reading = filterSection(sheet, filterSections.reading);

    await userEvent.click(within(status).getByRole("radio", { name: statusFilter.completed }));
    await userEvent.click(within(reading).getByRole("radio", { name: readingFilter.in_progress }));
    expect(firstPageRequests()).toHaveLength(1);

    await userEvent.click(within(sheet).getByRole("button", { name: common.filters.apply }));

    await waitFor(() => expect(firstPageRequests()).toHaveLength(2));
    expect(firstPageRequests()[1]?.get("status")).toBe("completed");
    expect(firstPageRequests()[1]?.get("reading")).toBe("in_progress");
  });

  it("keeps the applied filters when Reset clears only the draft", async () => {
    renderAllSeries("?status=completed");
    await screen.findByRole("heading", { level: 3, name: seriesName(1) });
    const sheet = await openFilters();
    const status = filterSection(sheet, filterSections.status);
    expect(within(status).getByRole("radio", { name: statusFilter.completed })).toBeChecked();

    await userEvent.click(within(sheet).getByRole("button", { name: common.filters.reset }));
    expect(within(status).getByRole("radio", { name: statusFilter.all })).toBeChecked();
    await userEvent.click(within(sheet).getByRole("button", { name: common.filters.close }));

    expect(await screen.findByRole("button", { name: filtersTrigger(1) })).toBeInTheDocument();
    expect(firstPageRequests().map((params) => params.get("status"))).toEqual(["completed"]);
  });

  it("discards the draft when the sheet closes without Apply", async () => {
    renderAllSeries();
    await screen.findByRole("heading", { level: 3, name: seriesName(1) });
    const sheet = await openFilters();
    const status = filterSection(sheet, filterSections.status);

    await userEvent.click(within(status).getByRole("radio", { name: statusFilter.ongoing }));
    await userEvent.click(within(sheet).getByRole("button", { name: common.filters.close }));
    const reopened = filterSection(await openFilters(), filterSections.status);

    expect(within(reopened).getByRole("radio", { name: statusFilter.all })).toBeChecked();
    expect(firstPageRequests().map((params) => params.get("status"))).toEqual([null]);
  });

  it("counts each filter group once on the trigger", async () => {
    renderAllSeries();
    await screen.findByRole("heading", { level: 3, name: seriesName(1) });
    const sheet = await openFilters();
    const status = filterSection(sheet, filterSections.status);
    const completeness = filterSection(sheet, filterSections.completeness);

    await userEvent.click(within(status).getByRole("radio", { name: statusFilter.completed }));
    await userEvent.click(
      within(completeness).getByRole("button", { name: completenessCopy.complete }),
    );
    await userEvent.click(
      within(completeness).getByRole("button", { name: completenessCopy.incomplete }),
    );
    await userEvent.click(within(sheet).getByRole("button", { name: common.filters.apply }));

    expect(await screen.findByRole("button", { name: filtersTrigger(2) })).toBeInTheDocument();
  });
});

describe("AllSeries search", () => {
  it("sends fast typing as a single search once the typing pauses", async () => {
    renderAllSeries();
    await screen.findByRole("heading", { level: 3, name: seriesName(1) });

    await userEvent.type(screen.getByRole("textbox", { name: searchLabel }), "Сага");
    expect(searchedQueries()).toEqual([null]);

    await waitFor(() => expect(searchedQueries()).toEqual([null, "Сага"]));
  });
});

describe("AllSeries results line", () => {
  it("reports the filtered total instead of the whole collection", async () => {
    fetchMock.mockImplementation(replyWithTwoMatchesOfMany);
    renderAllSeries("?status=completed");

    expect(await screen.findByText(translateResults("found", { count: 2 }))).toBeInTheDocument();
  });
});

describe("AllSeries attention badge", () => {
  const { overviewPanel } = messages.series;

  it("counts a series with two reasons once", async () => {
    vi.stubGlobal("matchMedia", () => ({
      addEventListener: vi.fn(),
      matches: false,
      removeEventListener: vi.fn(),
    }));
    replyToOverview = () => {
      const overview = makeSeriesOverview();
      return json({
        ...overview,
        attentionCounts: { ...overview.attentionCounts, incomplete_data: 1, unknown_status: 1 },
        attentionTotal: 1,
      });
    };
    renderAllSeries();
    await screen.findByRole("heading", { level: 3, name: seriesName(1) });

    await userEvent.click(screen.getByRole("button", { name: overviewPanel.trigger }));

    expect(
      await screen.findByRole("radio", {
        name: new RegExp(`^${overviewPanel.tabs.attention}\\s*1$`),
      }),
    ).toBeInTheDocument();
  });
});

function failSecondPage(request: SeriesPageRequest): Promise<Response> {
  return request.pageNumber === 2 ? serverError() : seriesPage(request);
}

function filterSection(sheet: HTMLElement, title: string) {
  return within(sheet).getByRole("group", { name: title });
}

function filtersTrigger(count: number): string {
  return translateFilters("triggerCount", { count });
}

function firstPageRequests(): URLSearchParams[] {
  return fetchMock.mock.calls
    .map(([input]) => new URL(String(input), "http://localhost"))
    .filter((url) => url.pathname === "/api/series" && url.searchParams.get("pageNumber") === "1")
    .map((url) => url.searchParams);
}

function json(body: unknown, status = 200): Promise<Response> {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      headers: { "Content-Type": "application/json" },
      status,
    }),
  );
}

async function openFilters(): Promise<HTMLElement> {
  await userEvent.click(
    await screen.findByRole("button", { name: new RegExp(`^${common.filters.trigger}`) }),
  );
  return screen.findByRole("dialog", { name: common.filters.title });
}

function pageRequests(pageNumber: number): number {
  return requestedPages.filter((requested) => requested === pageNumber).length;
}

function renderAllSeries(searchParams = "") {
  return renderWithProviders(
    <NuqsTestingAdapter hasMemory searchParams={searchParams}>
      <AllSeries />
    </NuqsTestingAdapter>,
  );
}

function reply(input: RequestInfo | URL): Promise<Response> {
  const url = new URL(String(input), "http://localhost");
  if (url.pathname === "/api/series") {
    const pageNumber = Number(url.searchParams.get("pageNumber"));
    requestedPages.push(pageNumber);
    return replyToSeriesPage({ attempt: pageRequests(pageNumber), pageNumber });
  }
  if (url.pathname === "/api/series/overview") {
    overviewRequests += 1;
    return replyToOverview(overviewRequests);
  }
  if (url.pathname === "/api/genres") return json([]);
  if (url.pathname === "/api/books/facets") return json({ authors: [], genres: [] });
  return Promise.reject(new Error(`unexpected fetch: ${url.pathname}`));
}

function replyWithNoSeries(input: RequestInfo | URL): Promise<Response> {
  const url = new URL(String(input), "http://localhost");
  if (url.pathname === "/api/series") {
    return json({
      items: [],
      page: 1,
      pagesCount: 0,
      pageSize: SERIES_LIST.pageSize,
      totalCount: 0,
    });
  }
  if (url.pathname === "/api/series/overview") return json(makeSeriesOverview({ totalSeries: 0 }));
  return reply(input);
}

function replyWithTwoMatchesOfMany(input: RequestInfo | URL): Promise<Response> {
  const url = new URL(String(input), "http://localhost");
  if (url.pathname === "/api/series") {
    return json({
      items: [
        makeSeriesView({ covers: [], id: "match-1", name: "Перша збіжна сага" }),
        makeSeriesView({ covers: [], id: "match-2", name: "Друга збіжна сага" }),
      ],
      page: 1,
      pagesCount: 1,
      pageSize: SERIES_LIST.pageSize,
      totalCount: 2,
    });
  }
  if (url.pathname === "/api/series/overview") {
    return json(makeSeriesOverview({ totalSeries: 48 }));
  }
  return reply(input);
}

function searchedQueries(): Nullable<string>[] {
  return firstPageRequests().map((params) => params.get("search"));
}

function seriesName(pageNumber: number): string {
  return `Saga from page ${pageNumber}`;
}

function seriesPage({ pageNumber }: SeriesPageRequest): Promise<Response> {
  return json({
    items: [
      makeSeriesView({ covers: [], id: `series-${pageNumber}`, name: seriesName(pageNumber) }),
    ],
    page: pageNumber,
    pagesCount: SERIES_LIST.pagesCount,
    pageSize: SERIES_LIST.pageSize,
    totalCount: SERIES_LIST.pagesCount,
  });
}

function serverError(): Promise<Response> {
  return json({ message: "boom" }, 500);
}
