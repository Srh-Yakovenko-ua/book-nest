import { describe, expect, it, vi } from "vitest";

import type { StatisticsQueryLike } from "./statistics-scope-state";

import { toStatisticsScopeState } from "./statistics-scope-state";

function query<TData>(
  overrides: Partial<StatisticsQueryLike<TData>> = {},
): StatisticsQueryLike<TData> {
  return {
    data: undefined,
    fetchStatus: "idle",
    isPlaceholderData: false,
    refetch: vi.fn(),
    status: "pending",
    ...overrides,
  };
}

describe("toStatisticsScopeState", () => {
  it("calls the first fetch loading rather than empty", () => {
    const scope = toStatisticsScopeState({ query: query<number>({ fetchStatus: "fetching" }) });

    expect(scope.isLoading).toBe(true);
    expect(scope.isRefreshing).toBe(false);
    expect(scope.data).toBeUndefined();
  });

  it("keeps a disabled query waiting instead of calling it failed", () => {
    const scope = toStatisticsScopeState({ query: query<number>({ isEnabled: false }) });

    expect(scope.isLoading).toBe(true);
    expect(scope.isInitialError).toBe(false);
  });

  it("separates a failure with nothing to show from one with last data", () => {
    const blocking = toStatisticsScopeState({ query: query<number>({ status: "error" }) });
    const recoverable = toStatisticsScopeState({ query: query({ data: 7, status: "error" }) });

    expect(blocking.isInitialError).toBe(true);
    expect(blocking.isRefetchError).toBe(false);
    expect(recoverable.isInitialError).toBe(false);
    expect(recoverable.isRefetchError).toBe(true);
    expect(recoverable.data).toBe(7);
  });

  it("calls a fetch over existing data refreshing, never loading or updating", () => {
    const scope = toStatisticsScopeState({
      query: query({ data: 7, fetchStatus: "fetching", status: "success" }),
    });

    expect(scope.isRefreshing).toBe(true);
    expect(scope.isUpdating).toBe(false);
    expect(scope.isLoading).toBe(false);
  });

  it("marks the previous period's data shown during a period change as updating", () => {
    const scope = toStatisticsScopeState({
      query: query({ data: 7, fetchStatus: "fetching", isPlaceholderData: true }),
    });

    expect(scope.isUpdating).toBe(true);
    expect(scope.isRefreshing).toBe(false);
    expect(scope.data).toBe(7);
  });

  it("loads instead of showing a previous period that had nothing in it", () => {
    const scope = toStatisticsScopeState({
      hasContent: (value: number) => value > 0,
      query: query({ data: 0, fetchStatus: "fetching", isPlaceholderData: true }),
    });

    expect(scope.isLoading).toBe(true);
    expect(scope.isUpdating).toBe(false);
    expect(scope.data).toBeUndefined();
  });

  it("keeps a current period that has nothing in it", () => {
    const scope = toStatisticsScopeState({
      hasContent: (value: number) => value > 0,
      query: query({ data: 0, status: "success" }),
    });

    expect(scope.isLoading).toBe(false);
    expect(scope.data).toBe(0);
  });

  it("retries through the query it belongs to", () => {
    const refetch = vi.fn();

    toStatisticsScopeState({ query: query<number>({ refetch }) }).retry();

    expect(refetch).toHaveBeenCalledOnce();
  });
});
