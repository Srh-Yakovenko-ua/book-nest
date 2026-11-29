import type { BookOrderHistorySummaryView, BookOrderStatisticsView } from "@app/shared";

import type { StatisticsScopeState } from "./statistics-scope-state";

export type StatisticsCompletedOrders =
  { count: number; status: "success" } | { status: "error" } | { status: "pending" };

export type StatisticsEmptyKind = "filters" | "no_orders" | "pending" | "period" | "undated";

export type StatisticsUndatedOrders =
  { count: number; status: "success" } | { status: "error" } | { status: "pending" };

export function statisticsEmptyKind({
  activeOrdersCount,
  completedOrders,
  hasActiveFilters,
  undatedOrders,
}: {
  activeOrdersCount: number;
  completedOrders: StatisticsCompletedOrders;
  hasActiveFilters: boolean;
  undatedOrders: StatisticsUndatedOrders;
}): StatisticsEmptyKind {
  if (hasActiveFilters) {
    return "filters";
  }
  const historyKind = unfilteredEmptyKind({ activeOrdersCount, completedOrders });
  if (historyKind !== "period") {
    return historyKind;
  }
  switch (undatedOrders.status) {
    case "error":
      return "period";
    case "pending":
      return "pending";
    case "success":
      return undatedOrders.count > 0 ? "undated" : "period";
  }
}

export function toStatisticsCompletedOrders(
  summary: Pick<StatisticsScopeState<BookOrderHistorySummaryView>, "data" | "isInitialError">,
): StatisticsCompletedOrders {
  if (summary.data !== undefined) {
    return { count: summary.data.completedOrdersCount, status: "success" };
  }
  return summary.isInitialError ? { status: "error" } : { status: "pending" };
}

export function toStatisticsUndatedOrders(
  probe: Pick<
    StatisticsScopeState<BookOrderStatisticsView>,
    "data" | "isInitialError" | "isPlaceholderData"
  >,
): StatisticsUndatedOrders {
  if (probe.data !== undefined && !probe.isPlaceholderData) {
    return { count: probe.data.calendarCoverage.ordersWithoutOrderDate, status: "success" };
  }
  return probe.isInitialError ? { status: "error" } : { status: "pending" };
}

function unfilteredEmptyKind({
  activeOrdersCount,
  completedOrders,
}: {
  activeOrdersCount: number;
  completedOrders: StatisticsCompletedOrders;
}): Exclude<StatisticsEmptyKind, "filters" | "undated"> {
  if (activeOrdersCount > 0) {
    return "period";
  }
  switch (completedOrders.status) {
    case "error":
      return "period";
    case "pending":
      return "pending";
    case "success":
      return completedOrders.count > 0 ? "period" : "no_orders";
  }
}
