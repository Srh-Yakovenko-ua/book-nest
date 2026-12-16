import { describe, expect, it } from "vitest";

import type { WishlistQueryState } from "./wishlist-query";

import { toWishlistFilterPatch, wishlistFilterValuesOf } from "./wishlist-filter-values";
import {
  WISHLIST_FILTER_DEFAULTS,
  WISHLIST_SORT_DEFAULT,
  WISHLIST_VIEW_DEFAULT,
} from "./wishlist-query";

describe("toWishlistFilterPatch", () => {
  it("keeps a valid price range with its currency", () => {
    const patch = toWishlistFilterPatch({
      ...WISHLIST_FILTER_DEFAULTS,
      currency: ["UAH"],
      priceMax: 500,
      priceMin: 100,
    });

    expect(patch).toMatchObject({ currency: ["UAH"], priceMax: 500, priceMin: 100 });
  });

  it("keeps an open-ended price range", () => {
    const patch = toWishlistFilterPatch({
      ...WISHLIST_FILTER_DEFAULTS,
      currency: ["UAH"],
      priceMin: 100,
    });

    expect(patch).toMatchObject({ priceMax: null, priceMin: 100 });
  });

  it("clears an inverted price range but keeps the currency", () => {
    const patch = toWishlistFilterPatch({
      ...WISHLIST_FILTER_DEFAULTS,
      currency: ["UAH"],
      priceMax: 100,
      priceMin: 500,
    });

    expect(patch).toMatchObject({ currency: ["UAH"], priceMax: null, priceMin: null });
  });

  it("clears a price range with a bound that is not a number", () => {
    const patch = toWishlistFilterPatch({
      ...WISHLIST_FILTER_DEFAULTS,
      currency: ["UAH"],
      priceMax: 300,
      priceMin: Number.NaN,
    });

    expect(patch).toMatchObject({ priceMax: null, priceMin: null });
  });

  it("clears an inverted price range left behind with two currencies", () => {
    const patch = toWishlistFilterPatch({
      ...WISHLIST_FILTER_DEFAULTS,
      currency: ["UAH", "USD"],
      priceMax: 100,
      priceMin: 500,
    });

    expect(patch).toMatchObject({ currency: ["UAH", "USD"], priceMax: null, priceMin: null });
  });

  it("writes no URL value for the default filters", () => {
    const patch = toWishlistFilterPatch(WISHLIST_FILTER_DEFAULTS);

    expect(Object.entries(patch).filter(([, value]) => value !== null)).toEqual([]);
  });

  it("drops a price range that no single currency backs when the panel opens and when it applies", () => {
    const state: WishlistQueryState = {
      ...WISHLIST_FILTER_DEFAULTS,
      currency: ["UAH", "EUR"],
      priceMax: 1000,
      priceMin: 500,
      q: "",
      sort: WISHLIST_SORT_DEFAULT,
      view: WISHLIST_VIEW_DEFAULT,
    };

    expect(wishlistFilterValuesOf(state)).toMatchObject({
      currency: ["UAH", "EUR"],
      priceMax: null,
      priceMin: null,
    });
    expect(
      toWishlistFilterPatch({ ...WISHLIST_FILTER_DEFAULTS, priceMax: 1000, priceMin: 500 }),
    ).toMatchObject({ priceMax: null, priceMin: null });
  });
});
