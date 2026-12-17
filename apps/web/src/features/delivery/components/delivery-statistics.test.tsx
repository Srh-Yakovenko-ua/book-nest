import "@testing-library/jest-dom/vitest";

import type { BookOrderHistorySummaryView, BookOrderStatisticsView } from "@app/shared";
import type { ReactNode } from "react";

import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import { deliveryKeys } from "../api/delivery-keys";
import {
  makeActiveMoneyAge,
  makeBookBudgetOverview,
  makeStatisticsView,
} from "../model/statistics.fixtures";
import { DeliveryStatistics } from "./delivery-statistics";

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => router,
}));

type StatisticsHandlers = {
  activeAge: () => Promise<Response>;
  budgets: () => Promise<Response>;
  historySummary: () => Promise<Response>;
  orderableBooks: () => Promise<Response>;
  statistics: (url: string) => Promise<Response>;
};

const SECTION_ORDER = [
  "Витрачено",
  "Бюджет на книги",
  "Динаміка покупок",
  "Календар покупок",
  "Що впливає на фактичну вартість книги",
  "Магазини",
  "Рейтинг магазинів",
  "Ціна книги × середній чек",
  "Статуси доставки",
  "Активні замовлення: час від оформлення",
  "Рекорди",
  "Найдорожчі замовлення",
];

const STRETCHED_CARDS = [
  "Активні замовлення: час від оформлення",
  "Найдорожчі замовлення",
  "Рейтинг магазинів",
  "Рекорди",
  "Статуси доставки",
  "Ціна книги × середній чек",
];

const EMPTY_VIEW = makeStatisticsView({
  calendarCoverage: { ordersInScope: 0, ordersWithOrderDate: 0, ordersWithoutOrderDate: 0 },
  summary: { ...makeStatisticsView().summary, ordersCount: 0 },
});

const UNDATED_ALL_TIME_VIEW = makeStatisticsView();

const DATED_ALL_TIME_VIEW = makeStatisticsView({
  calendarCoverage: { ordersInScope: 6, ordersWithOrderDate: 6, ordersWithoutOrderDate: 0 },
});

const copy = messages.delivery.statistics;

const ACTIVE_AGE_TITLE = "Активні замовлення: час від оформлення";

const OVERVIEW_QUERY_PREFIX = deliveryKeys.statistics.overview({}).slice(0, 2);

const fetchMock = vi.fn();

const UNDATED_COPY = copy.states.undatedEmpty;

const handlers: StatisticsHandlers = {
  activeAge: () => Promise.resolve(jsonResponse(makeActiveMoneyAge())),
  budgets: () => Promise.resolve(jsonResponse(makeBookBudgetOverview())),
  historySummary: () => Promise.resolve(jsonResponse(makeHistorySummary(4))),
  orderableBooks: () => Promise.resolve(jsonResponse(orderableBooksPage(1))),
  statistics: () => Promise.resolve(jsonResponse(makeStatisticsView())),
};

function answerByPeriod(
  bounded: () => Response,
  allTime: () => Response,
): (url: string) => Promise<Response> {
  return (url) => Promise.resolve(url.includes("from=") ? bounded() : allTime());
}

function cardOf(title: string): HTMLElement {
  const card = screen.getByText(title).closest('[data-slot="card"]');
  if (!(card instanceof HTMLElement)) throw new Error(`Card not found: ${title}`);
  return card;
}

function failingResponse(): Response {
  return new Response(JSON.stringify({ message: "boom" }), {
    headers: { "Content-Type": "application/json" },
    status: 500,
  });
}

function follows(first: Element, second: Element): boolean {
  return (first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING) > 0;
}

function hangs(): Promise<Response> {
  return new Promise<Response>(() => undefined);
}

function inactiveView(overrides: Partial<BookOrderStatisticsView> = {}): BookOrderStatisticsView {
  const view = makeStatisticsView(overrides);
  return { ...view, snapshot: { ...view.snapshot, activeOrdersCount: 0 } };
}

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status: 200,
  });
}

function makeHistorySummary(completedOrdersCount: number): BookOrderHistorySummaryView {
  return {
    cancelledBooksCount: 0,
    cancelledOrdersCount: 0,
    completedOrdersCount,
    completedWithCancellationsCount: 0,
    completedWithoutCancellationsCount: completedOrdersCount,
    latestReceipt: null,
    receivedBooksCount: completedOrdersCount,
    receivedOrdersCount: completedOrdersCount,
    receivedSeriesBooksCount: 0,
    receivedSeriesCount: 0,
    receivedShipmentsCount: completedOrdersCount,
    receivedStandaloneBooksCount: completedOrdersCount,
  };
}

function orderableBooksPage(total: number) {
  return { items: [], page: 1, pagesCount: total, pageSize: 1, totalCount: total };
}

function renderStatistics(searchParams = "") {
  return renderWithProviders(
    <NuqsTestingAdapter hasMemory searchParams={searchParams}>
      <DeliveryStatistics />
    </NuqsTestingAdapter>,
  );
}

function rowOf(title: string): HTMLElement {
  const row = cardOf(title).parentElement;
  if (!(row instanceof HTMLElement)) throw new Error(`Row not found: ${title}`);
  return row;
}

async function settle(): Promise<void> {
  for (const title of ["Динаміка покупок", "Ціна книги × середній чек", "Календар покупок"]) {
    await screen.findByText(title);
  }
}

beforeEach(() => {
  handlers.activeAge = () => Promise.resolve(jsonResponse(makeActiveMoneyAge()));
  handlers.budgets = () => Promise.resolve(jsonResponse(makeBookBudgetOverview()));
  handlers.historySummary = () => Promise.resolve(jsonResponse(makeHistorySummary(4)));
  handlers.orderableBooks = () => Promise.resolve(jsonResponse(orderableBooksPage(1)));
  handlers.statistics = () => Promise.resolve(jsonResponse(makeStatisticsView()));

  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("/api/delivery/orders/statistics/active-age")) return handlers.activeAge();
    if (url.includes("/api/delivery/orders/statistics")) return handlers.statistics(url);
    if (url.includes("/api/delivery/budgets")) return handlers.budgets();
    if (url.includes("/api/delivery/books/history/summary")) return handlers.historySummary();
    if (url.startsWith("/api/books?")) return handlers.orderableBooks();
    return Promise.reject(new Error(`unexpected ${url}`));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("DeliveryStatistics layout", () => {
  it("renders every section once, in the final reading order", async () => {
    renderStatistics();
    await settle();

    SECTION_ORDER.map((title) => screen.getByText(title)).reduce((previous, node) => {
      expect(follows(previous, node)).toBe(true);
      return node;
    });
  });

  it("puts the insights in their own card beside the dynamics chart, at the same height", async () => {
    renderStatistics();
    await settle();

    const dynamicsColumn = rowOf("Динаміка покупок");
    const row = rowOf("Ключове за період");

    expect(cardOf("Динаміка покупок")).not.toContainElement(screen.getByText("Ключове за період"));
    expect(dynamicsColumn.className).toContain("lg:col-span-2");
    expect(dynamicsColumn.parentElement).toBe(row);
    expect(row.className).toContain("lg:grid-cols-3");
    expect(row).not.toHaveClass("items-start");
    expect(dynamicsColumn).toHaveClass("grid");
  });

  it("gathers both store cards under one section, with the ranking toggle above them", async () => {
    renderStatistics();
    await settle();

    const rankingColumn = rowOf("Рейтинг магазинів");
    const row = rowOf("Ціна книги × середній чек");

    expect(rankingColumn.parentElement).toBe(row);
    expect(row.className).toContain("lg:grid-cols-[45fr_55fr]");
    expect(row.className).toContain("items-stretch");
    expect(cardOf("Магазини")).toContainElement(row);
    expect(rankingColumn.firstElementChild).toHaveAttribute("data-slot", "segmented");
  });

  it("pairs the lifecycle cards in one two-column row", async () => {
    renderStatistics();
    await settle();

    const row = rowOf("Статуси доставки");

    expect(rowOf("Активні замовлення: час від оформлення")).toBe(row);
    expect(row.className).toContain("lg:grid-cols-2");
    expect(row.className).toContain("items-stretch");
    expect(cardOf("Статуси доставки").className).toContain("h-full");
    expect(cardOf("Активні замовлення: час від оформлення").className).toContain("h-full");
  });

  it("gives the calendar a full-width row of its own", async () => {
    renderStatistics();
    await settle();

    const calendar = cardOf("Календар покупок");

    expect(rowOf("Календар покупок").className).not.toContain("grid-cols");
    expect(calendar.className).not.toContain("h-full");
    expect(rowOf("Рекорди")).not.toBe(rowOf("Календар покупок"));
  });

  it("closes the page with records at one third and top orders at two thirds", async () => {
    renderStatistics();
    await settle();

    const row = rowOf("Рекорди");
    const topOrders = rowOf("Найдорожчі замовлення");

    expect(row.className).toContain("lg:grid-cols-3");
    expect(row.className).toContain("items-stretch");
    expect(topOrders.className).toContain("lg:col-span-2");
    expect(topOrders.parentElement).toBe(row);
    expect(cardOf("Рекорди").className).toContain("h-full");
    expect(cardOf("Найдорожчі замовлення").className).toContain("h-full");
  });

  it("stretches only the pairs that share a height, and leaves every other card alone", async () => {
    renderStatistics();
    await settle();

    for (const title of SECTION_ORDER.slice(1)) {
      if (STRETCHED_CARDS.includes(title)) continue;
      expect(cardOf(title).className).not.toContain("h-full");
    }

    expect(cardOf("Рейтинг магазинів").className).toContain("flex-1");
    expect(cardOf("Ціна книги × середній чек").className).toContain("h-full");
  });

  it("loads with a skeleton that follows the same order", () => {
    handlers.statistics = hangs;

    renderStatistics();

    [
      screen.getByTestId("statistics-skeleton-kpi"),
      cardOf("Бюджет на книги"),
      screen.getByTestId("statistics-skeleton-dynamics"),
      screen.getByTestId("statistics-skeleton-calendar"),
      screen.getByTestId("statistics-skeleton-costs"),
      screen.getByTestId("statistics-skeleton-stores"),
      screen.getByTestId("statistics-skeleton-lifecycle"),
      screen.getByTestId("statistics-skeleton-records"),
    ].reduce((previous, node) => {
      expect(follows(previous, node)).toBe(true);
      return node;
    });
  });

  it("names the loading region for a screen reader", () => {
    handlers.statistics = hangs;

    renderStatistics();

    expect(screen.getByRole("status", { name: "Завантажуємо статистику…" })).toHaveAttribute(
      "aria-busy",
      "true",
    );
  });
});

describe("DeliveryStatistics query isolation", () => {
  it("keeps the budget and the active orders when the period query fails", async () => {
    handlers.statistics = () => Promise.resolve(failingResponse());

    renderStatistics();

    expect(await screen.findByText("Не вдалося завантажити дані")).toBeInTheDocument();
    expect(await screen.findByText("Бюджет на книги")).toBeInTheDocument();
    expect(screen.getByText("Активні замовлення: час від оформлення")).toBeInTheDocument();
  });

  it("shows the budget while the period query is still loading", () => {
    handlers.statistics = hangs;

    renderStatistics();

    expect(screen.getByText("Бюджет на книги")).toBeInTheDocument();
    expect(screen.getByText("Активні замовлення: час від оформлення")).toBeInTheDocument();
  });

  it("keeps a failed budget inside its own card", async () => {
    handlers.budgets = () => Promise.resolve(failingResponse());

    renderStatistics();
    await settle();

    expect(await screen.findByText("Не вдалося завантажити бюджет.")).toBeInTheDocument();
    expect(
      screen.queryByText("Задайте місячний бюджет, щоб бачити прогрес і прогноз витрат."),
    ).toBe(null);
  });

  it("keeps a failed active-age inside its own card, and never calls it empty", async () => {
    handlers.activeAge = () => Promise.resolve(failingResponse());

    renderStatistics();
    await settle();

    expect(
      await screen.findByText("Не вдалося завантажити активні замовлення."),
    ).toBeInTheDocument();
    expect(screen.queryByText("Немає активних замовлень.")).toBe(null);
  });
});

describe("DeliveryStatistics empty states", () => {
  it("answers an empty period with one region instead of eight empty cards", async () => {
    handlers.statistics = () => Promise.resolve(jsonResponse(EMPTY_VIEW));

    renderStatistics();

    expect(await screen.findByText("У вибраному періоді немає замовлень")).toBeInTheDocument();
    expect(screen.getByText("Витрачено")).toBeInTheDocument();
    expect(screen.getByText("Бюджет на книги")).toBeInTheDocument();
    expect(screen.getByText("Активні замовлення: час від оформлення")).toBeInTheDocument();
    for (const title of ["Динаміка покупок", "Рейтинг магазинів", "Календар покупок", "Рекорди"]) {
      expect(screen.queryByText(title)).toBe(null);
    }
  });

  it("offers to reset the filters rather than to widen the period", async () => {
    handlers.statistics = () => Promise.resolve(jsonResponse(EMPTY_VIEW));

    renderStatistics("?currency=EUR");

    expect(await screen.findByText("За цими фільтрами нічого не знайдено")).toBeInTheDocument();
    expect(screen.getByText(copy.states.filteredEmpty.description)).toBeInTheDocument();
    expect(screen.queryByText("Змінити період")).toBe(null);
  });

  it("greets a truly empty library with one onboarding state", async () => {
    handlers.statistics = () => Promise.resolve(jsonResponse(inactiveView(EMPTY_VIEW)));
    handlers.historySummary = () => Promise.resolve(jsonResponse(makeHistorySummary(0)));

    renderStatistics("?period=all_time");

    expect(await screen.findByText(copy.states.allTimeEmpty.title)).toBeInTheDocument();
    expect(screen.getByText("Бюджет на книги")).toBeInTheDocument();
    expect(screen.queryByText("Витрачено")).not.toBeInTheDocument();
    expect(screen.queryByText(ACTIVE_AGE_TITLE)).not.toBeInTheDocument();
  });

  it("sends the first-order action of an empty library to the in-transit page", async () => {
    handlers.statistics = () => Promise.resolve(jsonResponse(inactiveView(EMPTY_VIEW)));
    handlers.historySummary = () => Promise.resolve(jsonResponse(makeHistorySummary(0)));

    renderStatistics("?period=all_time");

    await userEvent.click(
      await screen.findByRole("button", { name: copy.states.allTimeEmpty.action }),
    );

    expect(router.push).toHaveBeenCalledWith("/delivery/in-transit?createOrder=1");
  });

  it("offers the wishlist instead of a first order while no book can be ordered", async () => {
    handlers.statistics = () => Promise.resolve(jsonResponse(inactiveView(EMPTY_VIEW)));
    handlers.historySummary = () => Promise.resolve(jsonResponse(makeHistorySummary(0)));
    handlers.orderableBooks = () => Promise.resolve(jsonResponse(orderableBooksPage(0)));

    renderStatistics("?period=all_time");

    expect(await screen.findByText(messages.delivery.states.noOrderable.title)).toBeInTheDocument();
    expect(screen.getByText(messages.delivery.states.noOrderable.description)).toBeInTheDocument();
    expect(screen.getByText(copy.budget.title)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: copy.states.allTimeEmpty.action }),
    ).not.toBeInTheDocument();
  });

  it("sends the wishlist action of an account without orderable books to the create form", async () => {
    handlers.statistics = () => Promise.resolve(jsonResponse(inactiveView(EMPTY_VIEW)));
    handlers.historySummary = () => Promise.resolve(jsonResponse(makeHistorySummary(0)));
    handlers.orderableBooks = () => Promise.resolve(jsonResponse(orderableBooksPage(0)));

    renderStatistics("?period=all_time");

    await userEvent.click(
      await screen.findByRole("button", { name: messages.delivery.actions.addToWishlist }),
    );

    expect(router.push).toHaveBeenCalledWith("/books/new?ownershipStatus=want_to_buy");
  });

  it("reports a failed orderable-books check beside the budget card", async () => {
    handlers.statistics = () => Promise.resolve(jsonResponse(inactiveView(EMPTY_VIEW)));
    handlers.historySummary = () => Promise.resolve(jsonResponse(makeHistorySummary(0)));
    handlers.orderableBooks = () => Promise.resolve(failingResponse());

    renderStatistics("?period=all_time");

    const alert = await screen.findByRole("alert");
    expect(
      within(alert).getByRole("button", { name: copy.states.error.retry }),
    ).toBeInTheDocument();
    expect(screen.getByText(copy.budget.title)).toBeInTheDocument();
    expect(screen.queryByText(copy.states.allTimeEmpty.title)).not.toBeInTheDocument();
  });

  it("asks for the orderable books again from the error state", async () => {
    handlers.statistics = () => Promise.resolve(jsonResponse(inactiveView(EMPTY_VIEW)));
    handlers.historySummary = () => Promise.resolve(jsonResponse(makeHistorySummary(0)));
    handlers.orderableBooks = () => Promise.resolve(failingResponse());

    renderStatistics("?period=all_time");
    const alert = await screen.findByRole("alert");
    handlers.orderableBooks = () => Promise.resolve(jsonResponse(orderableBooksPage(1)));

    await userEvent.click(within(alert).getByRole("button", { name: copy.states.error.retry }));

    expect(await screen.findByText(copy.states.allTimeEmpty.title)).toBeInTheDocument();
  });

  it("offers the first order instead of a wider period when no order exists at all", async () => {
    handlers.statistics = () => Promise.resolve(jsonResponse(inactiveView(EMPTY_VIEW)));
    handlers.historySummary = () => Promise.resolve(jsonResponse(makeHistorySummary(0)));

    renderStatistics();

    expect(
      await screen.findByRole("button", { name: copy.states.allTimeEmpty.action }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: copy.states.periodEmpty.action }),
    ).not.toBeInTheDocument();
  });

  it("offers to change the period when the only orders lie outside it", async () => {
    handlers.statistics = () => Promise.resolve(jsonResponse(inactiveView(EMPTY_VIEW)));
    handlers.historySummary = () => Promise.resolve(jsonResponse(makeHistorySummary(5)));

    renderStatistics();

    expect(await screen.findByText(copy.states.periodEmpty.title)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: copy.states.periodEmpty.action }),
    ).toBeInTheDocument();
    expect(screen.queryByText(copy.states.allTimeEmpty.title)).not.toBeInTheDocument();
  });

  it("drops the empty active-order analytics from a period without active orders", async () => {
    handlers.statistics = () => Promise.resolve(jsonResponse(inactiveView(EMPTY_VIEW)));
    handlers.historySummary = () => Promise.resolve(jsonResponse(makeHistorySummary(5)));

    renderStatistics();

    expect(await screen.findByText(copy.states.periodEmpty.title)).toBeInTheDocument();
    expect(screen.getByText("Бюджет на книги")).toBeInTheDocument();
    expect(screen.queryByText("Витрачено")).not.toBeInTheDocument();
    expect(screen.queryByText(ACTIVE_AGE_TITLE)).not.toBeInTheDocument();
  });

  it("drops the active-orders card from the dashboard when no order is active", async () => {
    handlers.statistics = () => Promise.resolve(jsonResponse(inactiveView()));

    renderStatistics();
    await settle();

    expect(screen.getByText("Статуси доставки")).toBeInTheDocument();
    expect(screen.queryByText(ACTIVE_AGE_TITLE)).not.toBeInTheDocument();
  });

  it("does not call an empty year an empty library", async () => {
    handlers.statistics = () => Promise.resolve(jsonResponse(EMPTY_VIEW));

    renderStatistics();

    expect(await screen.findByText(copy.states.periodEmpty.title)).toBeInTheDocument();
    expect(screen.queryByText(copy.states.allTimeEmpty.title)).not.toBeInTheDocument();
  });

  it("points to the undated orders when the period is empty but all time is not", async () => {
    handlers.statistics = answerByPeriod(
      () => jsonResponse(inactiveView(EMPTY_VIEW)),
      () => jsonResponse(UNDATED_ALL_TIME_VIEW),
    );
    handlers.historySummary = () => Promise.resolve(jsonResponse(makeHistorySummary(5)));

    renderStatistics();

    expect(await screen.findByText(UNDATED_COPY.title)).toBeInTheDocument();
    expect(screen.getByText(UNDATED_COPY.description)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: UNDATED_COPY.action })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: copy.states.periodEmpty.action }),
    ).not.toBeInTheDocument();
  });

  it("opens the all-time dashboard from the undated-orders state", async () => {
    handlers.statistics = answerByPeriod(
      () => jsonResponse(inactiveView(EMPTY_VIEW)),
      () => jsonResponse(UNDATED_ALL_TIME_VIEW),
    );
    handlers.historySummary = () => Promise.resolve(jsonResponse(makeHistorySummary(5)));

    renderStatistics();
    const showAllTime = await screen.findByRole("button", { name: UNDATED_COPY.action });
    const callsBeforeSwitch = fetchMock.mock.calls.length;

    await userEvent.click(showAllTime);
    await settle();

    const statisticsUrlsAfterSwitch = fetchMock.mock.calls
      .slice(callsBeforeSwitch)
      .map(([input]) => String(input))
      .filter((url) => url.includes("/api/delivery/orders/statistics"));
    expect(statisticsUrlsAfterSwitch).not.toContainEqual(expect.stringContaining("from="));
    expect(screen.queryByText(UNDATED_COPY.title)).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: copy.resultsLabel })).toHaveFocus();
  });

  it("keeps the filters empty state when a filter hides the period's orders", async () => {
    handlers.statistics = answerByPeriod(
      () => jsonResponse(EMPTY_VIEW),
      () => jsonResponse(UNDATED_ALL_TIME_VIEW),
    );

    renderStatistics("?currency=EUR");

    expect(await screen.findByText("За цими фільтрами нічого не знайдено")).toBeInTheDocument();
    expect(screen.queryByText(UNDATED_COPY.title)).not.toBeInTheDocument();

    const allTimeProbeUrls = fetchMock.mock.calls
      .map(([input]) => String(input))
      .filter(
        (url) =>
          url.includes("/api/delivery/orders/statistics") &&
          !url.includes("/active-age") &&
          !url.includes("from="),
      );
    expect(allTimeProbeUrls).toEqual([]);
  });

  it("shows an error with a retry instead of an empty period when the all-time check fails", async () => {
    const user = userEvent.setup();
    handlers.statistics = answerByPeriod(
      () => jsonResponse(inactiveView(EMPTY_VIEW)),
      () => failingResponse(),
    );
    handlers.historySummary = () => Promise.resolve(jsonResponse(makeHistorySummary(5)));

    renderStatistics();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(copy.states.error.title);
    expect(screen.queryByText(copy.states.periodEmpty.title)).not.toBeInTheDocument();
    expect(screen.queryByText(UNDATED_COPY.title)).not.toBeInTheDocument();
    expect(screen.getByText("Бюджет на книги")).toBeInTheDocument();

    handlers.statistics = answerByPeriod(
      () => jsonResponse(inactiveView(EMPTY_VIEW)),
      () => jsonResponse(UNDATED_ALL_TIME_VIEW),
    );
    await user.click(within(alert).getByRole("button", { name: copy.states.error.retry }));

    expect(await screen.findByText(UNDATED_COPY.title)).toBeInTheDocument();
    expect(screen.queryByText(copy.states.error.title)).not.toBeInTheDocument();
  });

  it("shows an error with a retry instead of an empty period when the order history fails", async () => {
    handlers.statistics = () => Promise.resolve(jsonResponse(inactiveView(EMPTY_VIEW)));
    handlers.historySummary = () => Promise.resolve(failingResponse());

    renderStatistics();

    expect(await screen.findByRole("alert")).toHaveTextContent(copy.states.error.title);
    expect(screen.queryByText(copy.states.periodEmpty.title)).not.toBeInTheDocument();
    expect(screen.queryByText(copy.states.allTimeEmpty.title)).not.toBeInTheDocument();
  });

  it("keeps the plain empty period when every order in all time has a date", async () => {
    handlers.statistics = answerByPeriod(
      () => jsonResponse(inactiveView(EMPTY_VIEW)),
      () => jsonResponse(DATED_ALL_TIME_VIEW),
    );
    handlers.historySummary = () => Promise.resolve(jsonResponse(makeHistorySummary(5)));

    renderStatistics();

    expect(await screen.findByText(copy.states.periodEmpty.title)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: copy.states.periodEmpty.action }),
    ).toBeInTheDocument();
    expect(screen.queryByText(UNDATED_COPY.title)).not.toBeInTheDocument();
  });
});

describe("DeliveryStatistics data quality", () => {
  it("says the source was cut short without hiding the page", async () => {
    const view = makeStatisticsView();
    handlers.statistics = () =>
      Promise.resolve(
        jsonResponse({
          ...view,
          meta: {
            ...view.meta,
            currentSource: { isTruncated: true, loadedOrdersCount: 5000, maxOrders: 5000 },
          },
        }),
      );

    renderStatistics();
    await settle();

    expect(screen.getByText("Неповні дані")).toBeInTheDocument();
    expect(screen.getByText("Динаміка покупок")).toBeInTheDocument();
  });
});

describe("DeliveryStatistics refreshing", () => {
  it("keeps the dashboard on screen while a new filter set is loading", async () => {
    const user = userEvent.setup();
    renderStatistics();
    await settle();

    handlers.statistics = hangs;
    await user.click(screen.getByRole("switch", { name: "Порівняти" }));

    expect(await screen.findByText("Оновлюємо статистику…")).toBeInTheDocument();
    expect(screen.getByText("Динаміка покупок")).toBeInTheDocument();
    expect(screen.queryByTestId("statistics-skeleton-kpi")).toBe(null);
  });

  it("keeps the last numbers when a refetch fails", async () => {
    const { queryClient } = renderStatistics();
    await settle();

    handlers.statistics = () => Promise.resolve(failingResponse());
    void queryClient.refetchQueries({ queryKey: OVERVIEW_QUERY_PREFIX });

    expect(await screen.findByText(messages.common.refetchError)).toBeInTheDocument();
    expect(screen.getByText("Динаміка покупок")).toBeInTheDocument();
    expect(screen.queryByText("Не вдалося завантажити дані")).toBe(null);
  });

  it("keeps the dashboard reachable and undimmed while the same period refetches in the background", async () => {
    const { queryClient } = renderStatistics();
    await settle();

    handlers.statistics = hangs;
    void queryClient.invalidateQueries({ queryKey: OVERVIEW_QUERY_PREFIX });

    const region = await screen.findByRole("generic", { busy: true });
    expect(within(region).getByText(copy.kpi.spend.label)).toBeInTheDocument();
    expect(region).not.toHaveAttribute("inert");
    expect(region).not.toHaveClass("opacity-60");

    const editBudget = within(region).getByRole("button", { name: copy.budget.edit });
    act(() => editBudget.focus());
    expect(editBudget).toHaveFocus();
  });

  it("dims the dashboard and takes it out of reach while a new period is loading", async () => {
    renderStatistics();
    await settle();

    handlers.statistics = hangs;
    await userEvent.click(screen.getByRole("combobox", { name: copy.period.label }));
    await userEvent.click(await screen.findByRole("option", { name: copy.period.last_month }));

    const region = await screen.findByRole("generic", { busy: true });
    expect(within(region).getByText(copy.kpi.spend.label)).toBeInTheDocument();
    expect(region).toHaveAttribute("inert");
    expect(region).toHaveClass("opacity-60");

    const editBudget = within(region).getByRole("button", { name: copy.budget.edit });
    act(() => editBudget.focus());
    expect(editBudget).not.toHaveFocus();
  });
});
