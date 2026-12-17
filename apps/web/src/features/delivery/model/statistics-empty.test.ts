import type { BookOrderHistorySummaryView } from "@app/shared";

import { describe, expect, it, vi } from "vitest";

import type { StatisticsCompletedOrders, StatisticsUndatedOrders } from "./statistics-empty";

import {
  statisticsEmptyKind,
  toStatisticsCompletedOrders,
  toStatisticsUndatedOrders,
} from "./statistics-empty";
import { makeStatisticsView } from "./statistics.fixtures";

const NO_COMPLETED_ORDERS: StatisticsCompletedOrders = { count: 0, status: "success" };

const NO_UNDATED_ORDERS: StatisticsUndatedOrders = { count: 0, status: "success" };

const FOUR_UNDATED_ORDERS: StatisticsUndatedOrders = { count: 4, status: "success" };

const SUMMARY: BookOrderHistorySummaryView = {
  cancelledBooksCount: 0,
  cancelledOrdersCount: 0,
  completedOrdersCount: 7,
  completedWithCancellationsCount: 0,
  completedWithoutCancellationsCount: 7,
  latestReceipt: null,
  receivedBooksCount: 9,
  receivedOrdersCount: 7,
  receivedSeriesBooksCount: 0,
  receivedSeriesCount: 0,
  receivedShipmentsCount: 7,
  receivedStandaloneBooksCount: 9,
};

describe("statisticsEmptyKind", () => {
  it.each<[string, StatisticsCompletedOrders]>([
    ["no orders at all", NO_COMPLETED_ORDERS],
    ["a pending summary", { status: "pending" }],
  ])("blames the filters first with %s", (_label, completedOrders) => {
    expect(
      statisticsEmptyKind({
        activeOrdersCount: 0,
        completedOrders,
        hasActiveFilters: true,
        undatedOrders: NO_UNDATED_ORDERS,
      }),
    ).toBe("filters");
  });

  it("calls an unfiltered miss with no active and no completed orders a first-order case", () => {
    expect(
      statisticsEmptyKind({
        activeOrdersCount: 0,
        completedOrders: NO_COMPLETED_ORDERS,
        hasActiveFilters: false,
        undatedOrders: NO_UNDATED_ORDERS,
      }),
    ).toBe("no_orders");
  });

  it.each<[string, number, StatisticsCompletedOrders]>([
    ["an active order", 2, NO_COMPLETED_ORDERS],
    ["a completed order", 0, { count: 3, status: "success" }],
    ["an active order while the summary loads", 1, { status: "pending" }],
    ["an active order beside a failed summary", 2, { retry: vi.fn(), status: "error" }],
  ])("blames the period when there is %s", (_label, activeOrdersCount, completedOrders) => {
    expect(
      statisticsEmptyKind({
        activeOrdersCount,
        completedOrders,
        hasActiveFilters: false,
        undatedOrders: NO_UNDATED_ORDERS,
      }),
    ).toBe("period");
  });

  it("reports an error instead of an empty period when the summary failed and no order is active", () => {
    expect(
      statisticsEmptyKind({
        activeOrdersCount: 0,
        completedOrders: { retry: vi.fn(), status: "error" },
        hasActiveFilters: false,
        undatedOrders: NO_UNDATED_ORDERS,
      }),
    ).toBe("error");
  });

  it("waits for the summary before calling the history empty", () => {
    expect(
      statisticsEmptyKind({
        activeOrdersCount: 0,
        completedOrders: { status: "pending" },
        hasActiveFilters: false,
        undatedOrders: NO_UNDATED_ORDERS,
      }),
    ).toBe("pending");
  });

  it.each<[string, number, StatisticsCompletedOrders]>([
    ["an active order", 2, NO_COMPLETED_ORDERS],
    ["only completed orders", 0, { count: 3, status: "success" }],
  ])(
    "points at the orders without an order date when there is %s",
    (_label, activeOrdersCount, completedOrders) => {
      expect(
        statisticsEmptyKind({
          activeOrdersCount,
          completedOrders,
          hasActiveFilters: false,
          undatedOrders: FOUR_UNDATED_ORDERS,
        }),
      ).toBe("undated");
    },
  );

  it("waits for the undated count before blaming the period", () => {
    expect(
      statisticsEmptyKind({
        activeOrdersCount: 2,
        completedOrders: NO_COMPLETED_ORDERS,
        hasActiveFilters: false,
        undatedOrders: { status: "pending" },
      }),
    ).toBe("pending");
  });

  it("reports an error instead of an empty period when the all-time count failed", () => {
    expect(
      statisticsEmptyKind({
        activeOrdersCount: 2,
        completedOrders: NO_COMPLETED_ORDERS,
        hasActiveFilters: false,
        undatedOrders: { retry: vi.fn(), status: "error" },
      }),
    ).toBe("error");
  });

  it("blames the filters even when some orders have no order date", () => {
    expect(
      statisticsEmptyKind({
        activeOrdersCount: 2,
        completedOrders: NO_COMPLETED_ORDERS,
        hasActiveFilters: true,
        undatedOrders: FOUR_UNDATED_ORDERS,
      }),
    ).toBe("filters");
  });

  it.each<[string, StatisticsUndatedOrders]>([
    ["a pending undated count", { status: "pending" }],
    ["a counted undated probe", FOUR_UNDATED_ORDERS],
  ])("keeps the first-order case with %s", (_label, undatedOrders) => {
    expect(
      statisticsEmptyKind({
        activeOrdersCount: 0,
        completedOrders: NO_COMPLETED_ORDERS,
        hasActiveFilters: false,
        undatedOrders,
      }),
    ).toBe("no_orders");
  });
});

describe("toStatisticsCompletedOrders", () => {
  it("counts the completed orders of a loaded summary", () => {
    expect(
      toStatisticsCompletedOrders({ data: SUMMARY, isInitialError: false, retry: vi.fn() }),
    ).toEqual({ count: 7, status: "success" });
  });

  it("reports a summary that failed before any data arrived, with its own retry", () => {
    const retry = vi.fn();

    expect(toStatisticsCompletedOrders({ data: undefined, isInitialError: true, retry })).toEqual({
      retry,
      status: "error",
    });
  });

  it("reports a summary that is still loading", () => {
    expect(
      toStatisticsCompletedOrders({ data: undefined, isInitialError: false, retry: vi.fn() }),
    ).toEqual({ status: "pending" });
  });
});

describe("toStatisticsUndatedOrders", () => {
  it("counts the orders without an order date in loaded statistics", () => {
    const data = makeStatisticsView({
      calendarCoverage: { ordersInScope: 9, ordersWithOrderDate: 5, ordersWithoutOrderDate: 4 },
    });

    expect(
      toStatisticsUndatedOrders({ data, isInitialError: false, isUpdating: false, retry: vi.fn() }),
    ).toEqual({ count: 4, status: "success" });
  });

  it("reports statistics that failed before any data arrived, with their own retry", () => {
    const retry = vi.fn();

    expect(
      toStatisticsUndatedOrders({
        data: undefined,
        isInitialError: true,
        isUpdating: false,
        retry,
      }),
    ).toEqual({ retry, status: "error" });
  });

  it("reports statistics that are still loading", () => {
    expect(
      toStatisticsUndatedOrders({
        data: undefined,
        isInitialError: false,
        isUpdating: false,
        retry: vi.fn(),
      }),
    ).toEqual({ status: "pending" });
  });

  it("treats placeholder statistics from the previous scope as still loading", () => {
    expect(
      toStatisticsUndatedOrders({
        data: makeStatisticsView(),
        isInitialError: false,
        isUpdating: true,
        retry: vi.fn(),
      }),
    ).toEqual({ status: "pending" });
  });
});
