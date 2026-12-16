import { normalizeCurrencyPrice } from "@/lib/filters/currency-price";
import { validRangeOrAny } from "@/lib/filters/range-validation";

import type { WishlistFilterValues, WishlistQueryState } from "./wishlist-query";

export function toWishlistFilterPatch(values: WishlistFilterValues) {
  const { priceMax, priceMin } = normalizeCurrencyPrice(values);
  const price = validRangeOrAny({ from: priceMin, to: priceMax });
  return {
    age: values.age.length === 0 ? null : values.age,
    author: values.author.length === 0 ? null : values.author,
    bookType: values.bookType,
    currency: values.currency.length === 0 ? null : values.currency,
    format: values.format.length === 0 ? null : values.format,
    genre: values.genre.length === 0 ? null : values.genre,
    hasCover: values.hasCover,
    isFavorite: values.isFavorite,
    language: values.language.length === 0 ? null : values.language,
    link: values.link,
    pagesMax: values.pagesMax,
    pagesMin: values.pagesMin,
    priceMax: price.to,
    priceMin: price.from,
    publisher: values.publisher.length === 0 ? null : values.publisher,
    seriesPlacement: values.seriesPlacement.length === 0 ? null : values.seriesPlacement,
    store: values.store.length === 0 ? null : values.store,
    tag: values.tag.length === 0 ? null : values.tag,
    yearMax: values.yearMax,
    yearMin: values.yearMin,
  };
}

export function wishlistFilterValuesOf(state: WishlistQueryState): WishlistFilterValues {
  return normalizeCurrencyPrice({
    age: state.age,
    author: state.author,
    bookType: state.bookType,
    currency: state.currency,
    format: state.format,
    genre: state.genre,
    hasCover: state.hasCover,
    isFavorite: state.isFavorite,
    language: state.language,
    link: state.link,
    pagesMax: state.pagesMax,
    pagesMin: state.pagesMin,
    priceMax: state.priceMax,
    priceMin: state.priceMin,
    publisher: state.publisher,
    seriesPlacement: state.seriesPlacement,
    store: state.store,
    tag: state.tag,
    yearMax: state.yearMax,
    yearMin: state.yearMin,
  });
}
