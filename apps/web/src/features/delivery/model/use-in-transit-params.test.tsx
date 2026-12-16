import type { ReactNode } from "react";

import { renderHook, waitFor } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { describe, expect, it } from "vitest";

import { useInTransitParams } from "./use-in-transit-params";

const ORDER_ID = "11111111-1111-4111-8111-111111111111";

function renderParams(searchParams: string) {
  const urlUpdates: URLSearchParams[] = [];

  const view = renderHook(() => useInTransitParams(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <NuqsTestingAdapter
        hasMemory
        onUrlUpdate={(event) => {
          urlUpdates.push(event.searchParams);
        }}
        searchParams={searchParams}
      >
        {children}
      </NuqsTestingAdapter>
    ),
  });

  return { ...view, urlUpdates };
}

describe("useInTransitParams", () => {
  it.each([
    { key: "ageBucket", patch: { ageBucket: null }, search: "?ageBucket=8_14&store=Yakaboo" },
    { key: "orderId", patch: { orderId: null }, search: `?orderId=${ORDER_ID}&store=Yakaboo` },
    {
      key: "orderState",
      patch: { orderState: null },
      search: "?orderState=shipped&store=Yakaboo",
    },
  ] as const)("clears $key when its chip hands the filters back without it", async (row) => {
    const { result, urlUpdates } = renderParams(row.search);

    expect(result.current.state[row.key]).not.toBeNull();

    result.current.applyAdvanced({ ...result.current.state, ...row.patch });

    await waitFor(() => expect(result.current.state[row.key]).toBeNull());
    expect(result.current.state.store).toEqual(["Yakaboo"]);
    expect(urlUpdates.at(-1)?.has(row.key)).toBe(false);
  });

  it.each([
    { currencies: "no currency", search: "?priceMin=500&priceMax=100&store=Yakaboo" },
    {
      currencies: "two currencies",
      search: "?currency=UAH,EUR&priceMin=500&priceMax=100&store=Yakaboo",
    },
  ])("drops a backwards order total locked by $currencies on Apply", async ({ search }) => {
    const { result, urlUpdates } = renderParams(search);

    result.current.applyAdvanced({ ...result.current.state, store: ["Yakaboo", "Book24"] });

    await waitFor(() => expect(result.current.state.store).toEqual(["Yakaboo", "Book24"]));
    expect(result.current.state.priceMin).toBeNull();
    expect(result.current.state.priceMax).toBeNull();
    expect(urlUpdates.at(-1)?.has("priceMin")).toBe(false);
    expect(urlUpdates.at(-1)?.has("priceMax")).toBe(false);
  });

  it("drops both bounds of a locked order total that does not parse on Apply", async () => {
    const { result, urlUpdates } = renderParams("?priceMax=300&store=Yakaboo");

    result.current.applyAdvanced({ ...result.current.state, priceMin: Number.NaN });

    await waitFor(() => expect(result.current.state.priceMax).toBeNull());
    expect(result.current.state.priceMin).toBeNull();
    expect(urlUpdates.at(-1)?.has("priceMin")).toBe(false);
    expect(urlUpdates.at(-1)?.has("priceMax")).toBe(false);
  });

  it("writes an order total that reads forwards as it is", async () => {
    const { result, urlUpdates } = renderParams("?currency=UAH");

    result.current.applyAdvanced({ ...result.current.state, priceMax: 500, priceMin: 100 });

    await waitFor(() => expect(urlUpdates.at(-1)?.get("priceMin")).toBe("100"));
    expect(urlUpdates.at(-1)?.get("priceMax")).toBe("500");
  });

  it("leaves the drilled-down order and its state out of the badge", () => {
    const { result } = renderParams(`?orderId=${ORDER_ID}&orderState=shipped&store=Yakaboo`);

    expect(result.current.advancedCount).toBe(1);
    expect(result.current.hasActiveFilters).toBe(true);
  });

  it("sorts by the closest delivery while the order-total sort has no single currency", () => {
    const { result } = renderParams("?currency=UAH,EUR&sort=price");

    expect(result.current.sort).toBe("closest_delivery");
  });

  it("keeps the order-total sort once exactly one currency gates it", () => {
    const { result } = renderParams("?currency=UAH&sort=price");

    expect(result.current.sort).toBe("price");
  });

  it("clears the search, the quick filter and the advanced filters when everything is cleared", async () => {
    const { result } = renderParams("?q=dune&filter=delayed&store=Yakaboo&sort=newest_orders");

    result.current.clearAll();

    await waitFor(() => expect(result.current.state.store).toEqual([]));
    expect(result.current.state.q).toBe("");
    expect(result.current.state.filter).toBe("all");
  });

  it("keeps the sort when everything is cleared", async () => {
    const { result } = renderParams("?q=dune&filter=delayed&store=Yakaboo&sort=newest_orders");

    result.current.clearAll();

    await waitFor(() => expect(result.current.state.store).toEqual([]));
    expect(result.current.sort).toBe("newest_orders");
  });
});
