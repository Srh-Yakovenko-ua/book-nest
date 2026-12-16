import type { ReactNode } from "react";
import type { Mock } from "vitest";

import { renderHook, waitFor } from "@testing-library/react";
import { NuqsTestingAdapter, type OnUrlUpdateFunction } from "nuqs/adapters/testing";
import { describe, expect, it, vi } from "vitest";

import { useHistoryParams } from "./use-history-params";

let currentSearchParams = new URLSearchParams();

const ORDER_ID = "11111111-1111-4111-8111-111111111111";

vi.mock("next/navigation", () => ({
  useSearchParams: () => currentSearchParams,
}));

function lastUrl(onUrlUpdate: Mock<OnUrlUpdateFunction>) {
  return onUrlUpdate.mock.lastCall?.[0].searchParams;
}

function renderParams(searchParams = "") {
  currentSearchParams = new URLSearchParams(searchParams);

  const onUrlUpdate = vi.fn<OnUrlUpdateFunction>();

  const view = renderHook(() => useHistoryParams(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <NuqsTestingAdapter hasMemory onUrlUpdate={onUrlUpdate} searchParams={searchParams}>
        {children}
      </NuqsTestingAdapter>
    ),
  });

  return { ...view, onUrlUpdate };
}

describe("useHistoryParams", () => {
  it("keeps reading the filters that survived a retired tracking parameter", async () => {
    const { result } = renderParams("?tab=received&hasTrackingNumber=true&store=Yakaboo");

    await waitFor(() => expect(result.current.advanced.store).toEqual(["Yakaboo"]));
    expect(result.current.advancedCount).toBe(1);
  });

  it("drops the receipt range when the reader opens the cancelled tab", async () => {
    const { result } = renderParams("?tab=received&receivedFrom=2026-08-01");

    result.current.setTab("cancelled");

    await waitFor(() => expect(result.current.tab).toBe("cancelled"));
    expect(result.current.advanced.receivedFrom).toBeNull();
  });

  it("drops the cancellation range when the reader goes back to the received tab", async () => {
    const { result } = renderParams("?tab=cancelled&cancelledFrom=2026-08-01");

    result.current.setTab("received");

    await waitFor(() => expect(result.current.tab).toBe("received"));
    expect(result.current.advanced.cancelledFrom).toBeNull();
  });

  it("clears the search along with the advanced filters when everything is cleared", async () => {
    const { result } = renderParams("?tab=cancelled&q=dune&sort=oldest_orders&store=Yakaboo");

    result.current.clearAll();

    await waitFor(() => expect(result.current.advanced.store).toEqual([]));
    expect(result.current.state.q).toBe("");
    expect(result.current.hasActiveSearch).toBe(false);
  });

  it("keeps the sort and the tab when everything is cleared", async () => {
    const { result } = renderParams("?tab=cancelled&q=dune&sort=oldest_orders&store=Yakaboo");

    result.current.clearAll();

    await waitFor(() => expect(result.current.advanced.store).toEqual([]));
    expect(result.current.sort).toBe("oldest_orders");
    expect(result.current.tab).toBe("cancelled");
  });

  it("counts the dimensions of the open tab only", async () => {
    const { result } = renderParams("?tab=received&receivedFrom=2026-08-01&cancelledTo=2026-08-05");

    await waitFor(() => expect(result.current.advancedCount).toBe(1));
  });

  it.each([
    { key: "orderId", patch: { orderId: null }, search: `?orderId=${ORDER_ID}&store=Yakaboo` },
    {
      key: "orderState",
      patch: { orderState: null },
      search: "?orderState=received&store=Yakaboo",
    },
  ] as const)("clears $key when its chip hands the filters back without it", async (row) => {
    const { onUrlUpdate, result } = renderParams(row.search);

    expect(result.current.advanced[row.key]).not.toBeNull();

    result.current.applyAdvanced({ ...result.current.advanced, ...row.patch });

    await waitFor(() => expect(result.current.advanced[row.key]).toBeNull());
    expect(result.current.advanced.store).toEqual(["Yakaboo"]);
    expect(lastUrl(onUrlUpdate)?.has(row.key)).toBe(false);
  });

  it.each([
    { currencies: "no currency", search: "?priceMin=500&priceMax=100&store=Yakaboo" },
    {
      currencies: "two currencies",
      search: "?currency=UAH,EUR&priceMin=500&priceMax=100&store=Yakaboo",
    },
  ])("drops a backwards order total locked by $currencies on Apply", async ({ search }) => {
    const { onUrlUpdate, result } = renderParams(search);

    result.current.applyAdvanced({ ...result.current.advanced, store: ["Yakaboo", "Book24"] });

    await waitFor(() => expect(result.current.advanced.store).toEqual(["Yakaboo", "Book24"]));
    expect(result.current.advanced.priceMin).toBeNull();
    expect(result.current.advanced.priceMax).toBeNull();
    expect(lastUrl(onUrlUpdate)?.has("priceMin")).toBe(false);
    expect(lastUrl(onUrlUpdate)?.has("priceMax")).toBe(false);
  });

  it("leaves the drilled-down order and its state out of the badge", () => {
    const { result } = renderParams(`?orderId=${ORDER_ID}&orderState=received&store=Yakaboo`);

    expect(result.current.advancedCount).toBe(1);
    expect(result.current.hasActiveFilters).toBe(true);
  });

  it("falls back to the default sort while several currencies are picked", async () => {
    const { result } = renderParams("?currency=UAH,EUR&sort=price_asc");

    await waitFor(() => expect(result.current.sort).toBe("newest_orders"));
    expect(result.current.canSortByPrice).toBe(false);
  });
});
