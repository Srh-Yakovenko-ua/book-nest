import type { ReactNode } from "react";

import { renderHook } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";

import type { ActiveFilterChip } from "@/components/catalog/active-filters";

import messages from "@/messages/uk.json";

import type { DeliveryAdvancedState } from "./in-transit-params";

import { DELIVERY_ADVANCED_EMPTY, DELIVERY_FILTER_DEFAULT } from "./in-transit-params";
import { useInTransitFilterChips } from "./use-in-transit-filter-chips";

const UAH_PRICE_STATE: DeliveryAdvancedState = {
  ...DELIVERY_ADVANCED_EMPTY,
  booksMin: 2,
  currency: ["UAH"],
  priceMax: 500,
  priceMin: 100,
  store: ["Yakaboo"],
};

function chipKeyed(chips: ActiveFilterChip[], key: string): ActiveFilterChip {
  const chip = chips.find((candidate) => candidate.key === key);
  if (chip === undefined) throw new Error(`no chip keyed ${key}`);
  return chip;
}

function chipsFor(state: DeliveryAdvancedState) {
  const onApplyAdvanced = vi.fn<(draft: DeliveryAdvancedState) => void>();
  const { result } = renderHook(
    () =>
      useInTransitFilterChips({
        filter: DELIVERY_FILTER_DEFAULT,
        onApplyAdvanced,
        onFilterChange: vi.fn(),
        state,
      }),
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <NextIntlClientProvider locale="uk" messages={messages}>
          {children}
        </NextIntlClientProvider>
      ),
    },
  );
  return { chips: result.current, onApplyAdvanced };
}

describe("useInTransitFilterChips price and currency removal", () => {
  it("clears the price range together with the removed only currency", () => {
    const { chips, onApplyAdvanced } = chipsFor(UAH_PRICE_STATE);

    chipKeyed(chips, "currency:UAH").onRemove();

    expect(onApplyAdvanced).toHaveBeenCalledExactlyOnceWith({
      ...UAH_PRICE_STATE,
      currency: [],
      priceMax: null,
      priceMin: null,
    });
  });

  it("keeps the currency when the price chip is removed", () => {
    const { chips, onApplyAdvanced } = chipsFor(UAH_PRICE_STATE);

    chipKeyed(chips, "total").onRemove();

    expect(onApplyAdvanced).toHaveBeenCalledExactlyOnceWith({
      ...UAH_PRICE_STATE,
      currency: ["UAH"],
      priceMax: null,
      priceMin: null,
    });
  });
});
