import type {
  LibraryOverviewView,
  ReadingStatisticsInsight,
  ReadingStatisticsOverview,
} from "@app/shared";
import type { MouseEventHandler, ReactNode } from "react";

import { defaultUserProfileSettings } from "@app/shared";
import { NuqsTestingAdapter, type UrlUpdateEvent } from "nuqs/adapters/testing";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import type { DynamicsMetric } from "../../model/statistics-dynamics";

import {
  completedReadFixture,
  overviewFixture,
  statisticsIds,
} from "../../model/statistics.fixtures";
import { StatisticsOverview } from "./statistics-overview";

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));

vi.mock("@/i18n/navigation", () => ({
  Link: ({
    children,
    href,
    onClick,
  }: {
    children: ReactNode;
    href: string;
    onClick?: MouseEventHandler<HTMLAnchorElement>;
  }) => (
    <a href={href} onClick={onClick}>
      {children}
    </a>
  ),
  usePathname: () => "/statistics",
  useRouter: () => router,
}));

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams() }));

const text = messages.statistics;

const COMPARE_TAB_REASON = text.compare.tabUnavailable;

const SECTION_TITLES = {
  activity: [
    text.dynamics.title,
    text.habits.title,
    text.habits.weekdays.title,
    text.calendarLink.title,
  ],
  overview: [text.kpi.completedReads.label, text.dynamics.title, text.recentReads.title],
  progress: [text.goal.title, text.series.title, text.libraryBalance.title, text.records.title],
  tastes: [
    text.ratings.title,
    text.genres.title,
    text.authors.title,
    text.publishers.title,
    text.languages.title,
    text.discoveries.title,
  ],
} as const;

const ALL_TIME_QUERY = "period=all_time";

let overviewResponse: (url: string) => Promise<Response> | Response = () =>
  jsonResponse(overviewFixture());

let libraryTotal = 12;

const fetchMock = vi.fn((input: RequestInfo | URL) => {
  const url = String(input);
  if (url.includes("/api/statistics/overview")) return Promise.resolve(overviewResponse(url));
  if (url.includes("/api/books/overview")) {
    return Promise.resolve(jsonResponse(libraryOverview(libraryTotal)));
  }
  if (url.includes("/api/profile/settings")) {
    return Promise.resolve(jsonResponse(defaultUserProfileSettings));
  }
  if (url.includes("/api/genres")) return Promise.resolve(jsonResponse([]));
  return Promise.reject(new Error(`unexpected fetch ${url}`));
});

beforeEach(() => {
  overviewResponse = () => jsonResponse(overviewFixture());
  libraryTotal = 12;
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

async function activePanel(): Promise<HTMLElement> {
  return screen.findByRole("tabpanel");
}

function allTimeOf(overview: ReadingStatisticsOverview): ReadingStatisticsOverview {
  return {
    ...overview,
    comparison: null,
    period: { ...overview.period, from: null, kind: "all_time" },
  };
}

function allTimeRequests(): string[] {
  return overviewRequests().filter((url) => url.includes(ALL_TIME_QUERY));
}

async function expectSections(titles: readonly string[]) {
  const panel = await activePanel();
  for (const title of titles) {
    expect(await within(panel).findByText(title)).toBeInTheDocument();
  }
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function libraryOverview(total: number): LibraryOverviewView {
  return {
    recentlyAdded: [],
    summary: {
      borrowed: 0,
      favorites: 0,
      finished: 0,
      inTransit: 0,
      reading: 0,
      series: 0,
      solo: total,
      total,
      wantToBuy: 0,
      wantToRead: 0,
    },
    topGenres: [],
    topTags: [],
  };
}

function noReading(): ReadingStatisticsOverview {
  return withActivity({ activeDays: 0, completedReads: 0, pagesRead: 0 });
}

function overviewRequests(): string[] {
  return fetchMock.mock.calls
    .map(([input]) => String(input))
    .filter((url) => url.includes("/api/statistics/overview"));
}

function renderStatistics(searchParams = "") {
  const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>();
  const { queryClient } = renderWithProviders(
    <NuqsTestingAdapter hasMemory onUrlUpdate={onUrlUpdate} searchParams={searchParams}>
      <StatisticsOverview />
    </NuqsTestingAdapter>,
  );
  return { onUrlUpdate, queryClient };
}

function respondByPeriod({
  allTime,
  selected,
}: {
  allTime: ReadingStatisticsOverview;
  selected: ReadingStatisticsOverview;
}): (url: string) => Response {
  return (url) => jsonResponse(url.includes(ALL_TIME_QUERY) ? allTime : selected);
}

function selectedPeriodRequests(): string[] {
  return overviewRequests().filter((url) => !url.includes(ALL_TIME_QUERY));
}

function withActivity({
  activeDays,
  completedReads,
  pagesRead,
}: {
  activeDays: number;
  completedReads: number;
  pagesRead: number;
}): ReadingStatisticsOverview {
  const overview = overviewFixture();
  return {
    ...overview,
    calendar: { ...overview.calendar, activeDays },
    kpis: {
      ...overview.kpis,
      completedReads: { ...overview.kpis.completedReads, value: completedReads },
      pagesRead: { ...overview.kpis.pagesRead, value: pagesRead },
    },
  };
}

describe("StatisticsOverview tabs", () => {
  it.each([
    ["", "overview"],
    ["?tab=activity", "activity"],
    ["?tab=tastes", "tastes"],
    ["?tab=progress", "progress"],
    ["?tab=unknown", "overview"],
  ] as const)("opens %s on the %s panel with all of its sections", async (search, tab) => {
    renderStatistics(search);

    expect(await screen.findByRole("tab", { name: text.tabs[tab] })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expectSections(SECTION_TITLES[tab]);
  });

  it("groups the progress tab into today's state followed by the selected period", async () => {
    renderStatistics("?tab=progress");
    const panel = await activePanel();

    const snapshot = await within(panel).findByRole("region", {
      name: text.progressGroups.snapshot,
    });
    const period = within(panel).getByRole("region", { name: text.progressGroups.period });

    expect(
      within(snapshot).getByRole("heading", { level: 2, name: text.goal.title }),
    ).toBeInTheDocument();
    expect(
      within(snapshot).getByRole("heading", { level: 2, name: text.libraryBalance.title }),
    ).toBeInTheDocument();
    expect(
      within(period).getByRole("heading", { level: 2, name: text.series.title }),
    ).toBeInTheDocument();
    expect(
      within(period).getByRole("heading", { level: 2, name: text.records.title }),
    ).toBeInTheDocument();
    expect(
      within(snapshot).queryByRole("heading", { name: text.records.title }),
    ).not.toBeInTheDocument();
    expect(
      within(period).queryByRole("heading", { name: text.goal.title }),
    ).not.toBeInTheDocument();
    expect(snapshot.compareDocumentPosition(period) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  it("stacks the activity tab as dynamics beside habits, then weekday activity and the calendar link, with no fifth section", async () => {
    renderStatistics("?tab=activity");
    const panel = await activePanel();

    const dynamics = await within(panel).findByText(text.dynamics.title);
    const habits = within(panel).getByText(text.habits.title);
    const weekdays = within(panel).getByText(text.habits.weekdays.title);
    const calendar = within(panel).getByText(text.calendarLink.title);

    expect(dynamics.compareDocumentPosition(habits) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(habits.compareDocumentPosition(weekdays) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(weekdays.compareDocumentPosition(calendar) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(panel.childElementCount).toBe(3);
  });

  it("links the activity tab to the reading calendar page instead of a calendar with mode radios", async () => {
    renderStatistics("?tab=activity");
    const panel = await activePanel();

    const link = await within(panel).findByRole("link", { name: text.calendarLink.action });

    expect(link).toHaveAttribute("href", expect.stringMatching(/\/reading-calendar$/));
    expect(within(panel).getAllByRole("radio")).toEqual([
      within(panel).getByRole("radio", { name: text.dynamics.metrics.reads }),
      within(panel).getByRole("radio", { name: text.dynamics.metrics.pages }),
    ]);
  });

  it("switches tabs through the URL without touching the period or refetching the overview", async () => {
    const user = userEvent.setup();
    const { onUrlUpdate } = renderStatistics("?period=year&year=2025&compare=previous_period");
    await screen.findByRole("tab", { name: text.tabs.overview });

    await user.click(screen.getByRole("tab", { name: text.tabs.tastes }));

    await expectSections(SECTION_TITLES.tastes);
    const update = onUrlUpdate.mock.calls.at(-1)?.[0];
    expect(update?.searchParams.get("tab")).toBe("tastes");
    expect(update?.searchParams.get("period")).toBe("year");
    expect(update?.searchParams.get("year")).toBe("2025");
    expect(update?.searchParams.get("compare")).toBe("previous_period");
    expect(update?.options.history).toBe("push");

    await user.click(screen.getByRole("tab", { name: text.tabs.progress }));
    await user.click(screen.getByRole("tab", { name: text.tabs.overview }));

    await expectSections(SECTION_TITLES.overview);
    expect(onUrlUpdate.mock.calls.at(-1)?.[0].searchParams.has("tab")).toBe(false);
    expect(overviewRequests()).toHaveLength(1);
  });

  it("disables comparison on the tastes tab and restores it on the overview tab", async () => {
    const user = userEvent.setup();
    renderStatistics("?period=year&year=2025&compare=previous_period&tab=tastes");
    await expectSections(SECTION_TITLES.tastes);

    const tastesSwitch = screen.getByRole("switch", { name: text.compare.toggle });
    expect(tastesSwitch).toBeDisabled();
    expect(tastesSwitch).toBeChecked();
    expect(screen.getByRole("button", { name: COMPARE_TAB_REASON })).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: text.tabs.overview }));
    await expectSections(SECTION_TITLES.overview);

    const overviewSwitch = screen.getByRole("switch", { name: text.compare.toggle });
    expect(overviewSwitch).toBeEnabled();
    expect(overviewSwitch).toBeChecked();
    expect(screen.getByRole("combobox", { name: text.compare.mode })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: COMPARE_TAB_REASON })).not.toBeInTheDocument();
  });

  it("moves between tabs with the arrow keys", async () => {
    const user = userEvent.setup();
    renderStatistics();
    const overviewTab = await screen.findByRole("tab", { name: text.tabs.overview });

    overviewTab.focus();
    await user.keyboard("{ArrowRight}");

    expect(screen.getByRole("tab", { name: text.tabs.activity })).toHaveFocus();
    await expectSections(SECTION_TITLES.activity);
  });

  it("hides discoveries on the tastes tab for all time", async () => {
    const overview = overviewFixture();
    overviewResponse = () =>
      jsonResponse({
        ...overview,
        comparison: null,
        period: { ...overview.period, from: null, kind: "all_time" },
      });
    renderStatistics("?period=all_time&tab=tastes");

    await expectSections(SECTION_TITLES.tastes.filter((title) => title !== text.discoveries.title));
    expect(within(await activePanel()).queryByText(text.discoveries.title)).toBeNull();
  });

  it("keeps every tab available when the period has no reading, and widens to all time on request", async () => {
    const user = userEvent.setup();
    overviewResponse = respondByPeriod({
      allTime: allTimeOf(overviewFixture()),
      selected: noReading(),
    });
    renderStatistics();

    expect(await screen.findByText(text.states.periodEmpty.title)).toBeInTheDocument();
    expect(screen.queryByText(text.kpi.completedReads.label)).toBeNull();

    for (const tab of ["activity", "progress"] as const) {
      await user.click(screen.getByRole("tab", { name: text.tabs[tab] }));
      await expectSections(SECTION_TITLES[tab]);
    }
    await user.click(screen.getByRole("tab", { name: text.tabs.tastes }));
    expect(
      await within(await activePanel()).findByText(text.states.noCompletedReads.periodEmpty.title),
    ).toBeInTheDocument();
    expect(selectedPeriodRequests()).toHaveLength(1);
    expect(allTimeRequests().length).toBeGreaterThan(0);

    await user.click(screen.getByRole("tab", { name: text.tabs.overview }));
    await user.click(await screen.findByRole("button", { name: text.states.periodEmpty.action }));
    expect(screen.getByRole("combobox", { name: text.period.label })).toHaveFocus();

    expect(await screen.findByText(text.kpi.completedReads.label)).toBeInTheDocument();
    expect(overviewRequests().at(-1)).toContain(ALL_TIME_QUERY);
  });

  it("shows the activity tab and the full overview when pages were read but no cycle finished", async () => {
    overviewResponse = () =>
      jsonResponse(withActivity({ activeDays: 3, completedReads: 0, pagesRead: 120 }));
    renderStatistics();

    await expectSections(SECTION_TITLES.overview);
    expect(screen.queryByText(text.states.periodEmpty.title)).toBeNull();

    await userEvent.setup().click(screen.getByRole("tab", { name: text.tabs.activity }));
    await expectSections(SECTION_TITLES.activity);
  });

  it("keeps the lower-bound note above the tabs on every tab", async () => {
    const user = userEvent.setup();
    const overview = overviewFixture();
    overviewResponse = () =>
      jsonResponse({
        ...overview,
        meta: {
          ...overview.meta,
          activityHistory: {
            reliableFrom: "2026-02-01",
            selectedPeriodQuality: "legacy_lower_bound",
          },
        },
      });
    renderStatistics();

    expect(await screen.findByText(text.states.lowerBound)).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: text.tabs.progress }));
    expect(screen.getByText(text.states.lowerBound)).toBeInTheDocument();
  });

  it("shows the progress skeleton instead of the overview one while the progress tab loads", async () => {
    overviewResponse = () => new Promise<Response>(() => undefined);
    renderStatistics("?tab=progress");

    const skeleton = await screen.findByTestId("statistics-skeleton-progress");

    expect(skeleton).toHaveRole("status");
    expect(skeleton).toHaveAccessibleName(text.states.loading);
    expect(screen.queryByTestId("statistics-skeleton-hero")).not.toBeInTheDocument();
  });

  it("keeps the overview skeleton while the default tab loads", async () => {
    overviewResponse = () => new Promise<Response>(() => undefined);
    renderStatistics();

    expect(await screen.findByTestId("statistics-skeleton-hero")).toBeInTheDocument();
    expect(screen.queryByTestId("statistics-skeleton-progress")).not.toBeInTheDocument();
  });

  it("shows the first-load error without tabs", async () => {
    overviewResponse = () => jsonResponse({ message: "boom" }, 500);
    renderStatistics("?tab=tastes");

    expect(await screen.findByText(text.states.error.title)).toBeInTheDocument();
    expect(screen.queryByRole("tablist")).toBeNull();
  });

  it("moves keyboard focus to the statistics results while the first-load retry is pending", async () => {
    const retryName = text.states.error.retry;
    overviewResponse = () => jsonResponse({ message: "boom" }, 500);
    renderStatistics();
    (await screen.findByRole("button", { name: retryName })).focus();

    overviewResponse = () => new Promise<Response>(() => undefined);
    await userEvent.keyboard("{Enter}");
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: retryName })).not.toBeInTheDocument(),
    );

    expect(screen.getByRole("region", { name: text.resultsLabel })).toHaveFocus();
  });

  it("shows the invalid-range state instead of tabs and never requests the overview", async () => {
    renderStatistics("?period=custom&from=2026-05-31&to=2026-03-01&tab=activity");

    expect(await screen.findByText(text.states.invalidRange.title)).toBeInTheDocument();
    expect(screen.queryByRole("tablist")).toBeNull();
    expect(overviewRequests()).toHaveLength(0);
  });
});

describe("StatisticsOverview compact overview", () => {
  it("opens the pages chart on the activity tab from the pages KPI, keeping the period", async () => {
    const user = userEvent.setup();
    const { onUrlUpdate } = renderStatistics("?period=year&year=2025&compare=previous_period");

    await user.click(
      await screen.findByRole("link", { name: new RegExp(text.kpi.pagesRead.label) }),
    );

    expect(await screen.findByRole("tab", { name: text.tabs.activity })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByRole("radio", { name: text.dynamics.metrics.pages })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await waitFor(() => expect(document.activeElement).toHaveTextContent(text.dynamics.title));
    const update = onUrlUpdate.mock.calls.at(-1)?.[0];
    expect(update?.searchParams.toString()).toBe(
      "period=year&year=2025&compare=previous_period&metric=pages&section=dynamics&tab=activity",
    );
    expect(update?.options.history).toBe("push");
    expect(overviewRequests()).toHaveLength(1);
  });

  it("opens the habits section on the activity tab from the active-days KPI, keeping the period", async () => {
    const user = userEvent.setup();
    const { onUrlUpdate } = renderStatistics("?period=year&year=2025&compare=previous_period");

    await user.click(
      await screen.findByRole("link", { name: new RegExp(text.kpi.activeDays.label) }),
    );

    expect(await screen.findByRole("tab", { name: text.tabs.activity })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await waitFor(() => {
      expect(document.activeElement).toHaveTextContent(text.habits.title);
      expect(document.activeElement).not.toHaveTextContent(text.calendarLink.title);
    });
    const update = onUrlUpdate.mock.calls.at(-1)?.[0];
    expect(update?.searchParams.toString()).toBe(
      "period=year&year=2025&compare=previous_period&section=habits&tab=activity",
    );
    expect(update?.options.history).toBe("push");
  });

  it.each([
    ["?tab=activity&section=habits", text.habits.title],
    ["?tab=tastes&section=ratings", text.ratings.title],
  ])("moves focus to the section a deep link names (%s)", async (search, title) => {
    renderStatistics(search);

    await waitFor(() => {
      expect(document.activeElement).not.toBe(document.body);
      expect(document.activeElement).toHaveTextContent(title);
    });
  });

  it("shows only metric-relevant insights next to the chart and follows the metric toggle", async () => {
    const user = userEvent.setup();
    renderStatistics();
    await screen.findByText(text.dynamics.title);

    expect(screen.queryByText(text.insights.title)).toBeNull();

    await user.click(screen.getByRole("radio", { name: text.dynamics.metrics.pages }));

    expect(await screen.findByText(text.insights.title)).toBeInTheDocument();
    expect(screen.getByText(/Найактивніший день тижня/)).toBeInTheDocument();
  });

  it("labels the current and comparison periods of the compact chart, not of the full one", async () => {
    const user = userEvent.setup();
    const overview = overviewFixture();
    overviewResponse = () =>
      jsonResponse({
        ...overview,
        comparison: { from: "2025-01-01", mode: "same_period_last_year", to: "2025-03-31" },
        dynamics: { ...overview.dynamics, comparisonBuckets: overview.dynamics.buckets },
      });
    renderStatistics();

    expect(await screen.findByText(/^Поточний період: /)).toBeInTheDocument();
    expect(screen.getByText(/^Період порівняння: /)).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: text.tabs.activity }));

    await expectSections(SECTION_TITLES.activity);
    expect(screen.queryByText(/^Поточний період: /)).toBeNull();
  });

  it("lists every recent reading cycle with its date and rating, rereads included", async () => {
    const overview = overviewFixture();
    overviewResponse = () =>
      jsonResponse({
        ...overview,
        hero: {
          ...overview.hero,
          recentCompletedReads: [
            completedReadFixture({ finishedAt: "2026-03-14", rating: 9 }),
            completedReadFixture({
              drilldown: {
                bookId: statisticsIds.bookId,
                kind: "reading_cycle",
                readingCycleId: statisticsIds.secondCycleId,
              },
              finishedAt: "2026-01-20",
              rating: null,
              readingCycleId: statisticsIds.secondCycleId,
            }),
          ],
        },
      });
    renderStatistics();

    const gallery = await screen.findByRole("region", { name: text.recentReads.title });
    const items = within(gallery).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("14 бер.");
    expect(items[0]).toHaveTextContent("9");
    expect(items[1]).toHaveTextContent("20 січ.");
  });

  describe("current goal", () => {
    beforeEach(() => {
      vi.useFakeTimers({ now: new Date("2026-03-20T12:00:00Z"), toFake: ["Date"] });
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it("shows the compact current goal when the period includes today", async () => {
      renderStatistics();

      expect(await screen.findByText(text.goal.currentTitle)).toBeInTheDocument();
      expect(screen.getByText("12 книг за рік")).toBeInTheDocument();
      expect(screen.queryByText(text.goal.pace)).toBeNull();
    });

    it("leads to the reading goals when the current period has none", async () => {
      const overview = overviewFixture();
      overviewResponse = () =>
        jsonResponse({ ...overview, goal: { activeGoalsCount: 0, primaryGoal: null } });
      renderStatistics();

      expect(await screen.findByText(text.goal.currentTitle)).toBeInTheDocument();
      expect(screen.getByRole("link", { name: text.goal.openGoals })).toHaveAttribute(
        "href",
        "/goals",
      );
    });

    it("hides the goal and its call to action for a period that is over", async () => {
      const overview = overviewFixture();
      overviewResponse = () =>
        jsonResponse({
          ...overview,
          goal: { activeGoalsCount: 0, primaryGoal: null },
          period: { ...overview.period, from: "2025-01-01", to: "2025-12-31" },
        });
      renderStatistics("?period=year&year=2025");

      await screen.findByText(text.recentReads.title);
      expect(screen.queryByText(text.goal.currentTitle)).toBeNull();
      expect(screen.queryByRole("link", { name: text.goal.openGoals })).toBeNull();
    });
  });
});

describe("StatisticsOverview activity comparison result", () => {
  const COMPARISON = {
    pages: {
      insight: {
        category: "reading",
        code: "pages_read_vs_comparison",
        params: { absoluteDelta: 120, comparisonValue: 300, currentValue: 420, percentDelta: 40 },
        tone: "positive",
      },
      title: "На 120 сторінок більше",
      values: "Поточний період: 420 · Період порівняння: 300",
    },
    reads: {
      insight: {
        category: "reading",
        code: "completed_reads_vs_comparison",
        params: { absoluteDelta: -2, comparisonValue: 9, currentValue: 7, percentDelta: -22.2 },
        tone: "negative",
      },
      title: "На 2 завершені прочитання менше",
      values: "Поточний період: 7 · Період порівняння: 9",
    },
  } satisfies Record<
    DynamicsMetric,
    { insight: ReadingStatisticsInsight; title: string; values: string }
  >;

  const comparisonValues = new RegExp(
    text.dynamics.comparisonResult.values
      .replace("{current}", "\\d+")
      .replace("{comparison}", "\\d+"),
  );

  function withComparisonInsights(): ReadingStatisticsOverview {
    const overview = overviewFixture();
    return {
      ...overview,
      overviewInsights: {
        pages: [...overview.overviewInsights.pages, COMPARISON.pages.insight],
        reads: [COMPARISON.reads.insight],
      },
    };
  }

  async function findComparisonNotices(): Promise<HTMLElement[]> {
    const panel = await activePanel();
    await within(panel).findByText(text.dynamics.title);
    return within(panel)
      .queryAllByRole("status")
      .filter((status) => comparisonValues.test(status.textContent ?? ""));
  }

  it("shows only the pages comparison result when the chart counts pages", async () => {
    overviewResponse = () => jsonResponse(withComparisonInsights());
    renderStatistics("?tab=activity&metric=pages");

    const notices = await findComparisonNotices();

    expect(notices).toHaveLength(1);
    expect(notices[0]).toHaveTextContent(COMPARISON.pages.title);
    expect(notices[0]).toHaveTextContent(COMPARISON.pages.values);
  });

  it("shows the reads comparison result instead of the pages one when the chart counts reads", async () => {
    overviewResponse = () => jsonResponse(withComparisonInsights());
    renderStatistics("?tab=activity");

    const notices = await findComparisonNotices();

    expect(notices).toHaveLength(1);
    expect(notices[0]).toHaveTextContent(COMPARISON.reads.title);
    expect(notices[0]).toHaveTextContent(COMPARISON.reads.values);
  });

  it("shows no comparison result when the period has no comparison observation", async () => {
    renderStatistics("?tab=activity&metric=pages");

    expect(await findComparisonNotices()).toHaveLength(0);
  });
});

describe("StatisticsOverview period change", () => {
  const [captionLead = ""] = text.period.caption.split("{range}");

  const captionPattern = new RegExp(`^${captionLead}`);

  beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2026-06-15T12:00:00Z"), toFake: ["Date"] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function deferredResponse() {
    let resolve: (response: Response) => void = () => undefined;
    const promise = new Promise<Response>((settle) => {
      resolve = settle;
    });
    return { promise, resolve };
  }

  function overviewOfYear(year: number): ReadingStatisticsOverview {
    const overview = overviewFixture();
    return {
      ...overview,
      period: { ...overview.period, from: `${year}-01-01`, to: `${year}-12-31` },
    };
  }

  function periodToolbar(): HTMLElement {
    return screen.getByRole("region", { name: text.period.toolbarLabel });
  }

  async function findWeekdayRow(weekday: string): Promise<HTMLElement> {
    const list = await screen.findByRole("list", { name: text.habits.weekdays.title });
    return within(list).getByRole("button", { name: weekday });
  }

  async function renderYear2025() {
    overviewResponse = () => jsonResponse(overviewOfYear(2025));
    const view = renderStatistics("?period=year&year=2025");
    expect(await within(periodToolbar()).findByText(captionPattern)).toHaveTextContent("2025");
    return view;
  }

  async function switchYearTo2026(): Promise<(response: Response) => void> {
    const user = userEvent.setup();
    const pending = deferredResponse();
    overviewResponse = () => pending.promise;

    await user.click(screen.getByRole("button", { name: `${text.period.yearLabel}, 2025` }));
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", { name: "2026" }),
    );

    await waitFor(() => expect(overviewRequests().at(-1)).toContain("year=2026"));
    return pending.resolve;
  }

  it("freezes the previous year's results behind a status while the new year loads, leaving the period controls usable", async () => {
    await renderYear2025();
    await switchYearTo2026();

    const status = await screen.findByText(text.states.periodChanging);

    expect(status.closest("[role='status']")).not.toBeNull();
    expect(screen.getByRole("tablist").closest("[inert]")).not.toBeNull();
    const yearControl = screen.getByRole("button", { name: `${text.period.yearLabel}, 2026` });
    expect(yearControl).toBeEnabled();
    expect(yearControl.closest("[inert]")).toBeNull();
  });

  it("drops the period caption while the shown results still belong to the previous year", async () => {
    await renderYear2025();
    await switchYearTo2026();

    await screen.findByText(text.states.periodChanging);

    expect(within(periodToolbar()).queryByText(captionPattern)).toBeNull();
  });

  it("lifts the freeze and captions the new year once its response arrives", async () => {
    await renderYear2025();
    const respond = await switchYearTo2026();
    await screen.findByText(text.states.periodChanging);

    respond(jsonResponse(overviewOfYear(2026)));

    await waitFor(() =>
      expect(within(periodToolbar()).getByText(captionPattern)).toHaveTextContent("2026"),
    );
    expect(within(periodToolbar()).getByText(captionPattern)).not.toHaveTextContent("2025");
    const tablist = screen.getByRole("tablist");
    expect(tablist.closest("[inert]")).toBeNull();
    expect(screen.queryByText(text.states.periodChanging)).toBeNull();
  });

  it("keeps the results interactive with the refreshing note during a same-period background refetch", async () => {
    const { queryClient } = await renderYear2025();
    const pending = deferredResponse();
    overviewResponse = () => pending.promise;

    act(() => {
      void queryClient.invalidateQueries();
    });

    expect(await screen.findByText(text.states.refreshing)).toBeInTheDocument();
    const tablist = screen.getByRole("tablist");
    expect(tablist.closest("[inert]")).toBeNull();
    expect(screen.queryByText(text.states.periodChanging)).toBeNull();
  });

  it("replaces the frozen previous year with the first-load error when the new year fails", async () => {
    await renderYear2025();
    const respond = await switchYearTo2026();
    await screen.findByText(text.states.periodChanging);

    respond(jsonResponse({ message: "boom" }, 500));

    expect(await screen.findByRole("alert")).toHaveTextContent(text.states.error.title);
    expect(screen.queryByRole("tablist")).toBeNull();
  });

  it("returns the weekday pick to the most active weekday once the new year arrives", async () => {
    const user = userEvent.setup();
    await renderYear2025();
    await user.click(screen.getByRole("tab", { name: text.tabs.activity }));
    await user.click(await findWeekdayRow("вівторок"));
    expect(await findWeekdayRow("вівторок")).toHaveAttribute("aria-pressed", "true");

    const respond = await switchYearTo2026();
    await screen.findByText(text.states.periodChanging);
    respond(jsonResponse(overviewOfYear(2026)));

    await waitFor(() =>
      expect(within(periodToolbar()).getByText(captionPattern)).toHaveTextContent("2026"),
    );
    expect(await findWeekdayRow("понеділок")).toHaveAttribute("aria-pressed", "true");
    expect(await findWeekdayRow("вівторок")).toHaveAttribute("aria-pressed", "false");
  });
});

describe("StatisticsOverview without reading", () => {
  it("drops the show-all-time action once all time is already selected", async () => {
    libraryTotal = 0;
    overviewResponse = () => jsonResponse(allTimeOf(noReading()));
    renderStatistics("?period=all_time");

    expect(await screen.findByText(text.states.noReading.noBooks.title)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: text.states.periodEmpty.action }),
    ).not.toBeInTheDocument();
  });

  it("sends an account without books to add its first book", async () => {
    libraryTotal = 0;
    overviewResponse = () => jsonResponse(allTimeOf(noReading()));
    renderStatistics("?period=all_time");

    await userEvent.click(
      await screen.findByRole("button", { name: text.states.noReading.noBooks.action }),
    );

    expect(router.push).toHaveBeenCalledWith("/books/new");
  });

  it("sends an account with books to its books to record progress", async () => {
    overviewResponse = () => jsonResponse(allTimeOf(noReading()));
    renderStatistics("?period=all_time");

    expect(await screen.findByText(text.states.noReading.withBooks.title)).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: text.states.noReading.withBooks.action }),
    );

    expect(router.push).toHaveBeenCalledWith("/books");
  });

  it("leaves out an empty current goal beside the no-reading state", async () => {
    const overview = allTimeOf(noReading());
    overviewResponse = () =>
      jsonResponse({
        ...overview,
        goal: { ...overview.goal, activeGoalsCount: 0, primaryGoal: null },
        period: { ...overview.period, to: "2099-12-31" },
      });
    renderStatistics("?period=all_time");

    expect(await screen.findByText(text.states.noReading.withBooks.title)).toBeInTheDocument();
    expect(screen.queryByText(text.goal.currentTitle)).not.toBeInTheDocument();
    expect(screen.queryByText(text.goal.empty)).not.toBeInTheDocument();
  });

  it("offers the first step instead of a wider period when nothing was read at all", async () => {
    libraryTotal = 0;
    overviewResponse = respondByPeriod({ allTime: allTimeOf(noReading()), selected: noReading() });
    renderStatistics();

    expect(
      await screen.findByRole("button", { name: text.states.noReading.noBooks.action }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: text.states.periodEmpty.action }),
    ).not.toBeInTheDocument();
  });

  it("keeps the show-all-time action when only the selected period has no reading", async () => {
    overviewResponse = respondByPeriod({
      allTime: allTimeOf(overviewFixture()),
      selected: noReading(),
    });
    renderStatistics();

    expect(
      await screen.findByRole("button", { name: text.states.periodEmpty.action }),
    ).toBeInTheDocument();
    expect(screen.queryByText(text.states.noReading.withBooks.title)).not.toBeInTheDocument();
  });

  it("shows an error with a retry instead of an empty period when the all-time check fails", async () => {
    const user = userEvent.setup();
    let isAllTimeDown = true;
    overviewResponse = (url) => {
      if (!url.includes(ALL_TIME_QUERY)) return jsonResponse(noReading());
      if (isAllTimeDown) return jsonResponse({ message: "boom" }, 500);
      return jsonResponse(allTimeOf(overviewFixture()));
    };
    renderStatistics();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(text.states.error.title);
    expect(screen.queryByText(text.states.periodEmpty.title)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: text.states.periodEmpty.action }),
    ).not.toBeInTheDocument();

    isAllTimeDown = false;
    await user.click(within(alert).getByRole("button", { name: text.states.error.retry }));

    expect(
      await screen.findByRole("button", { name: text.states.periodEmpty.action }),
    ).toBeInTheDocument();
    expect(screen.queryByText(text.states.error.title)).not.toBeInTheDocument();
  });

  it("explains a reading-free account once on the activity tab and keeps the calendar link", async () => {
    const overview = allTimeOf(noReading());
    overviewResponse = () =>
      jsonResponse({
        ...overview,
        meta: {
          ...overview.meta,
          activityHistory: {
            reliableFrom: "2026-02-01",
            selectedPeriodQuality: "legacy_lower_bound",
          },
        },
      });
    renderStatistics("?period=all_time&tab=activity");
    const panel = await activePanel();

    expect(await within(panel).findAllByText(text.states.noReading.withBooks.title)).toHaveLength(
      1,
    );
    expect(within(panel).getByRole("link", { name: text.calendarLink.action })).toBeInTheDocument();
    for (const title of [text.dynamics.title, text.habits.title, text.habits.weekdays.title]) {
      expect(within(panel).queryByText(title)).not.toBeInTheDocument();
    }
    expect(within(panel).queryAllByText(/≥/)).toHaveLength(0);
  });

  it("answers a tastes tab without finished books with one state for the whole tab", async () => {
    overviewResponse = () =>
      jsonResponse(allTimeOf(withActivity({ activeDays: 4, completedReads: 0, pagesRead: 120 })));
    renderStatistics("?period=all_time&tab=tastes");
    const panel = await activePanel();

    expect(
      await within(panel).findAllByText(text.states.noCompletedReads.withBooks.title),
    ).toHaveLength(1);
    for (const title of SECTION_TITLES.tastes) {
      expect(within(panel).queryByText(title)).not.toBeInTheDocument();
    }
  });

  it("leaves the library balance out of the progress tab without owned books", async () => {
    const overview = overviewFixture();
    overviewResponse = () =>
      jsonResponse({
        ...overview,
        libraryBalance: {
          ...overview.libraryBalance,
          currentOwnedTotal: 0,
          currentTbrCount: 0,
          readRatio: null,
        },
      });
    renderStatistics("?tab=progress");

    await expectSections([text.goal.title, text.series.title, text.records.title]);
    const panel = await activePanel();
    expect(within(panel).queryByText(text.libraryBalance.title)).not.toBeInTheDocument();
    expect(within(panel).queryByText(text.progressPending.title)).not.toBeInTheDocument();
  });

  it("explains the missing progress blocks once when two of them lack data", async () => {
    const overview = overviewFixture();
    overviewResponse = () =>
      jsonResponse({
        ...overview,
        libraryBalance: {
          ...overview.libraryBalance,
          currentOwnedTotal: 0,
          currentTbrCount: 0,
          readRatio: null,
        },
        records: { ...overview.records, items: [] },
      });
    renderStatistics("?tab=progress");
    const panel = await activePanel();

    const pending = await within(panel).findByRole("region", {
      name: text.progressPending.title,
    });
    expect(
      within(pending)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual([text.progressPending.items.libraryBalance, text.progressPending.items.records]);
    expect(within(panel).getByText(text.series.title)).toBeInTheDocument();
    expect(within(panel).queryByText(text.libraryBalance.title)).not.toBeInTheDocument();
    expect(within(panel).queryByText(text.records.title)).not.toBeInTheDocument();
  });
});
