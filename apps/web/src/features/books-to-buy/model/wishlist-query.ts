import type { Nullable } from "@app/shared";

import { WISHLIST_INPUT_LIMITS } from "@app/shared";
import {
  type inferParserType,
  parseAsArrayOf,
  parseAsBoolean,
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
} from "nuqs/server";

import type { FilterDimension } from "@/lib/filters/count-active-dimensions";
import type {
  BooksControllerWishlistParams,
  BooksControllerWishlistPriceCurrency,
} from "@/shared/api/generated/model";

import {
  countActiveDimensions,
  filterFieldsDimension,
} from "@/lib/filters/count-active-dimensions";
import { isInvertedRange, isRangeValid } from "@/lib/filters/range-validation";
import {
  BooksControllerWishlistAgeItem,
  BooksControllerWishlistBookType,
  BooksControllerWishlistCurrencyItem,
  BooksControllerWishlistFormatItem,
  BooksControllerWishlistLanguageItem,
  BooksControllerWishlistLink,
  BooksControllerWishlistSeriesPlacementItem,
  BooksControllerWishlistSort,
} from "@/shared/api/generated/model";

export const WISHLIST_VIEW_MODES = ["grid", "list"] as const;
export const WISHLIST_VIEW_DEFAULT = "grid";

export const WISHLIST_AGE_VALUES = Object.values(BooksControllerWishlistAgeItem);
export const WISHLIST_BOOK_TYPE_VALUES = Object.values(BooksControllerWishlistBookType);
export const WISHLIST_CURRENCY_VALUES = Object.values(BooksControllerWishlistCurrencyItem);
export const WISHLIST_FORMAT_VALUES = Object.values(BooksControllerWishlistFormatItem);
export const WISHLIST_LANGUAGE_VALUES = Object.values(BooksControllerWishlistLanguageItem);
export const WISHLIST_LINK_VALUES = Object.values(BooksControllerWishlistLink);
export const WISHLIST_SERIES_PLACEMENT_VALUES = Object.values(
  BooksControllerWishlistSeriesPlacementItem,
);
export const WISHLIST_SORT_VALUES = Object.values(BooksControllerWishlistSort);
export const WISHLIST_SORT_DEFAULT = BooksControllerWishlistSort.added_asc;

export const wishlistQueryParsers = {
  age: parseAsArrayOf(parseAsStringLiteral(WISHLIST_AGE_VALUES)).withDefault([]),
  author: parseAsArrayOf(parseAsString).withDefault([]),
  bookType: parseAsStringLiteral(WISHLIST_BOOK_TYPE_VALUES),
  currency: parseAsArrayOf(parseAsStringLiteral(WISHLIST_CURRENCY_VALUES)).withDefault([]),
  format: parseAsArrayOf(parseAsStringLiteral(WISHLIST_FORMAT_VALUES)).withDefault([]),
  genre: parseAsArrayOf(parseAsString).withDefault([]),
  hasCover: parseAsBoolean,
  isFavorite: parseAsBoolean,
  language: parseAsArrayOf(parseAsStringLiteral(WISHLIST_LANGUAGE_VALUES)).withDefault([]),
  link: parseAsStringLiteral(WISHLIST_LINK_VALUES),
  pagesMax: parseAsInteger,
  pagesMin: parseAsInteger,
  priceMax: parseAsInteger,
  priceMin: parseAsInteger,
  publisher: parseAsArrayOf(parseAsString).withDefault([]),
  q: parseAsString.withDefault(""),
  seriesPlacement: parseAsArrayOf(
    parseAsStringLiteral(WISHLIST_SERIES_PLACEMENT_VALUES),
  ).withDefault([]),
  sort: parseAsStringLiteral(WISHLIST_SORT_VALUES).withDefault(WISHLIST_SORT_DEFAULT),
  store: parseAsArrayOf(parseAsString).withDefault([]),
  tag: parseAsArrayOf(parseAsString).withDefault([]),
  view: parseAsStringLiteral(WISHLIST_VIEW_MODES).withDefault(WISHLIST_VIEW_DEFAULT),
  yearMax: parseAsInteger,
  yearMin: parseAsInteger,
};

export type WishlistFilterValues = Omit<WishlistQueryState, "q" | "sort" | "view">;

export type WishlistQueryState = inferParserType<typeof wishlistQueryParsers>;

export type WishlistRangeFlags = {
  pages: boolean;
  price: boolean;
  year: boolean;
};

type WishlistRangeSource = {
  pagesMax?: Nullable<number>;
  pagesMin?: Nullable<number>;
  priceMax?: Nullable<number>;
  priceMin?: Nullable<number>;
  yearMax?: Nullable<number>;
  yearMin?: Nullable<number>;
};

export const WISHLIST_FILTERS_RESET = {
  age: null,
  author: null,
  bookType: null,
  currency: null,
  format: null,
  genre: null,
  hasCover: null,
  isFavorite: null,
  language: null,
  link: null,
  pagesMax: null,
  pagesMin: null,
  priceMax: null,
  priceMin: null,
  publisher: null,
  seriesPlacement: null,
  store: null,
  tag: null,
  yearMax: null,
  yearMin: null,
} satisfies Partial<Record<keyof WishlistQueryState, null>>;

export const WISHLIST_FILTER_DEFAULTS: WishlistFilterValues = {
  age: [],
  author: [],
  bookType: null,
  currency: [],
  format: [],
  genre: [],
  hasCover: null,
  isFavorite: null,
  language: [],
  link: null,
  pagesMax: null,
  pagesMin: null,
  priceMax: null,
  priceMin: null,
  publisher: [],
  seriesPlacement: [],
  store: [],
  tag: [],
  yearMax: null,
  yearMin: null,
};

const wishlistFieldsDimension = filterFieldsDimension<WishlistFilterValues>;

const WISHLIST_FILTER_DIMENSIONS: {
  all: readonly FilterDimension<WishlistFilterValues>[];
  insideMore: ReadonlySet<string>;
} = {
  all: [
    wishlistFieldsDimension({ id: "link", keys: ["link"] }),
    { id: "price", isActive: (values) => resolvePriceCurrency(values) !== null },
    wishlistFieldsDimension({ id: "currency", keys: ["currency"] }),
    wishlistFieldsDimension({ id: "store", keys: ["store"] }),
    wishlistFieldsDimension({ id: "age", keys: ["age"] }),
    wishlistFieldsDimension({ id: "seriesPlacement", keys: ["seriesPlacement"] }),
    wishlistFieldsDimension({ id: "genre", keys: ["genre"] }),
    wishlistFieldsDimension({ id: "tag", keys: ["tag"] }),
    wishlistFieldsDimension({ id: "author", keys: ["author"] }),
    wishlistFieldsDimension({ id: "publisher", keys: ["publisher"] }),
    wishlistFieldsDimension({ id: "format", keys: ["format"] }),
    wishlistFieldsDimension({ id: "language", keys: ["language"] }),
    wishlistFieldsDimension({ id: "bookType", keys: ["bookType"] }),
    wishlistFieldsDimension({ id: "year", keys: ["yearMin", "yearMax"] }),
    wishlistFieldsDimension({ id: "pages", keys: ["pagesMin", "pagesMax"] }),
    wishlistFieldsDimension({ id: "cover", keys: ["hasCover"] }),
    wishlistFieldsDimension({ id: "favorite", keys: ["isFavorite"] }),
  ],
  insideMore: new Set(["bookType", "cover", "favorite", "pages", "year"]),
};

export function countActiveWishlistFilters(values: WishlistFilterValues): number {
  return countActiveDimensions(values, WISHLIST_FILTER_DEFAULTS, WISHLIST_FILTER_DIMENSIONS.all);
}

export function countWishlistMoreFilters(values: WishlistFilterValues): number {
  const { all, insideMore } = WISHLIST_FILTER_DIMENSIONS;
  return countActiveDimensions(
    values,
    WISHLIST_FILTER_DEFAULTS,
    all.filter((dimension) => insideMore.has(dimension.id)),
  );
}

export function hasActiveWishlistFilters(state: WishlistQueryState): boolean {
  return countActiveWishlistFilters(state) > 0;
}

export function hasActiveWishlistSearch(state: WishlistQueryState): boolean {
  return state.q.trim() !== "";
}

export function isWishlistPriceEditable(currency: readonly string[]): boolean {
  return currency.length === 1;
}

export function isWishlistRangeValid(
  source: Pick<WishlistFilterValues, "currency"> & WishlistRangeSource,
): boolean {
  return [
    ...(isWishlistPriceEditable(source.currency)
      ? [{ from: source.priceMin, to: source.priceMax }]
      : []),
    { from: source.yearMin, to: source.yearMax },
    { from: source.pagesMin, to: source.pagesMax },
  ].every((range) => isRangeValid(range));
}

export function resolvePriceCurrency(
  state: Pick<WishlistQueryState, "currency" | "priceMax" | "priceMin">,
): Nullable<BooksControllerWishlistPriceCurrency> {
  const [only] = state.currency;
  if (only === undefined || state.currency.length > 1) return null;
  if (state.priceMin === null && state.priceMax === null) return null;
  if (isInvertedRange({ from: state.priceMin, to: state.priceMax })) return null;
  return only;
}

export function toWishlistParams(state: WishlistQueryState): BooksControllerWishlistParams {
  const search = toWishlistSearch(state.q);
  const flags = wishlistRangeFlags(state);
  const priceCurrency = resolvePriceCurrency(state);

  return {
    age: state.age,
    author: state.author,
    currency: state.currency,
    format: state.format,
    genre: state.genre,
    language: state.language,
    publisher: state.publisher,
    seriesPlacement: state.seriesPlacement,
    sort: state.sort,
    store: state.store,
    tag: state.tag,
    ...(search === "" ? {} : { q: search }),
    ...(state.link === null ? {} : { link: state.link }),
    ...(state.bookType === null ? {} : { bookType: state.bookType }),
    ...(state.hasCover === null ? {} : { hasCover: String(state.hasCover) }),
    ...(state.isFavorite === null ? {} : { isFavorite: String(state.isFavorite) }),
    ...(flags.year || state.yearMin === null ? {} : { yearMin: state.yearMin }),
    ...(flags.year || state.yearMax === null ? {} : { yearMax: state.yearMax }),
    ...(flags.pages || state.pagesMin === null ? {} : { pagesMin: state.pagesMin }),
    ...(flags.pages || state.pagesMax === null ? {} : { pagesMax: state.pagesMax }),
    ...(priceCurrency === null
      ? {}
      : {
          priceCurrency,
          ...(state.priceMin === null ? {} : { priceMin: state.priceMin }),
          ...(state.priceMax === null ? {} : { priceMax: state.priceMax }),
        }),
  };
}

export function toWishlistSearch(q: string): string {
  const search = q.trim();
  return search.length > WISHLIST_INPUT_LIMITS.searchMax ? "" : search;
}

export function wishlistRangeFlags(source: WishlistRangeSource): WishlistRangeFlags {
  return {
    pages: isInvertedRange({ from: source.pagesMin, to: source.pagesMax }),
    price: isInvertedRange({ from: source.priceMin, to: source.priceMax }),
    year: isInvertedRange({ from: source.yearMin, to: source.yearMax }),
  };
}
