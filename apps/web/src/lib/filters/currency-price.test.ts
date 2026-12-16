import type { Nullable } from "@app/shared";

import { describe, expect, it } from "vitest";

import { withCurrencySelection } from "./currency-price";

type PriceSelection = {
  currency: string[];
  priceMax: Nullable<number>;
  priceMin: Nullable<number>;
};

const RANGE: Record<"acrossCurrencies" | "stale" | "uah", PriceSelection> = {
  acrossCurrencies: { currency: ["UAH", "EUR"], priceMax: null, priceMin: 500 },
  stale: { currency: [], priceMax: 1000, priceMin: 500 },
  uah: { currency: ["UAH"], priceMax: 1000, priceMin: 500 },
};

const SELECTIONS: string[][] = [[], ["UAH"], ["EUR"], ["UAH", "EUR"]];

describe("withCurrencySelection", () => {
  it("clears the price range when the only currency is removed", () => {
    expect(withCurrencySelection(RANGE.uah, [])).toEqual({
      currency: [],
      priceMax: null,
      priceMin: null,
    });
  });

  it("clears the price range when several currencies are picked", () => {
    expect(withCurrencySelection(RANGE.uah, ["UAH", "EUR"])).toEqual({
      currency: ["UAH", "EUR"],
      priceMax: null,
      priceMin: null,
    });
  });

  it("clears the price range when switching to another single currency", () => {
    expect(withCurrencySelection(RANGE.uah, ["EUR"])).toEqual({
      currency: ["EUR"],
      priceMax: null,
      priceMin: null,
    });
  });

  it("keeps the price range when the same single currency stays picked", () => {
    expect(withCurrencySelection(RANGE.uah, ["UAH"])).toEqual({
      currency: ["UAH"],
      priceMax: 1000,
      priceMin: 500,
    });
  });

  it("drops a stale range without a currency once a currency is picked", () => {
    expect(withCurrencySelection(RANGE.stale, ["EUR"])).toEqual({
      currency: ["EUR"],
      priceMax: null,
      priceMin: null,
    });
  });

  it("drops a range set across several currencies when they narrow to one", () => {
    expect(withCurrencySelection(RANGE.acrossCurrencies, ["UAH"])).toEqual({
      currency: ["UAH"],
      priceMax: null,
      priceMin: null,
    });
  });

  it.each(SELECTIONS.map((currency) => ({ currency })))(
    "returns the given currency array for $currency",
    ({ currency }) => {
      expect(withCurrencySelection(RANGE.uah, currency).currency).toBe(currency);
    },
  );
});
