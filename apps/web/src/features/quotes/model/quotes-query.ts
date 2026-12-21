import type { Nullable, QuoteSearchScope, QuotesFacetsQuery, QuotesQuery } from "@app/shared";

import { QUOTE_INPUT_LIMITS } from "@app/shared";
import {
  type inferParserType,
  parseAsArrayOf,
  parseAsString,
  parseAsStringLiteral,
} from "nuqs/server";

import type { FilterDimension } from "@/lib/filters/count-active-dimensions";

import { isInvertedDayRange, storableDay } from "@/lib/filter-chips";
import {
  countActiveDimensions,
  filterFieldsDimension,
} from "@/lib/filters/count-active-dimensions";
import { isRangeValid, parseRangeDay } from "@/lib/filters/range-validation";

import { QUOTE_FILTER_VALUES, QUOTE_SORT_VALUES } from "./quote-options";

export type QuotesAdvancedPatch = {
  author: string[];
  book: string[];
  createdFrom: Nullable<string>;
  createdTo: Nullable<string>;
};

export type QuotesFacetsParams = Omit<QuotesFacetsQuery, WireKey> & WireParams;

export type QuotesHiddenSearch = {
  applied: boolean;
  setApplied: (applied: boolean) => void;
};

export type QuotesListParams = Omit<QuotesQuery, "pageNumber" | WireKey> & WireParams;
type WireKey = keyof WireParams;
type WireParams = { includeHiddenSearch?: "true"; searchIn?: QuoteSearchScope };

export const QUOTES_PAGE_SIZE = 12;
export const QUOTES_FILTER_DEFAULT = "all";
export const QUOTES_SORT_DEFAULT = "newest";

export const QUOTE_VIEW_MODES = ["grid", "list"] as const;
export type QuotesViewMode = (typeof QUOTE_VIEW_MODES)[number];
export const QUOTES_VIEW_DEFAULT: QuotesViewMode = "grid";

export const quotesQueryParsers = {
  author: parseAsArrayOf(parseAsString).withDefault([]),
  book: parseAsArrayOf(parseAsString).withDefault([]),
  bookId: parseAsString,
  createdFrom: parseAsString,
  createdTo: parseAsString,
  filter: parseAsStringLiteral(QUOTE_FILTER_VALUES).withDefault(QUOTES_FILTER_DEFAULT),
  q: parseAsString.withDefault(""),
  sort: parseAsStringLiteral(QUOTE_SORT_VALUES).withDefault(QUOTES_SORT_DEFAULT),
  view: parseAsStringLiteral(QUOTE_VIEW_MODES).withDefault(QUOTES_VIEW_DEFAULT),
};

export type QuotesQueryState = inferParserType<typeof quotesQueryParsers>;

export const QUOTES_FILTERS_RESET = {
  author: null,
  book: null,
  bookId: null,
  createdFrom: null,
  createdTo: null,
  filter: null,
  q: null,
} satisfies Partial<Record<keyof QuotesQueryState, null>>;

export const QUOTES_ADVANCED_DEFAULTS: QuotesAdvancedPatch = {
  author: [],
  book: [],
  createdFrom: null,
  createdTo: null,
};

const QUOTES_ADVANCED_DIMENSIONS: readonly FilterDimension<QuotesAdvancedPatch>[] = [
  filterFieldsDimension<QuotesAdvancedPatch>({ id: "book", keys: ["book"] }),
  filterFieldsDimension<QuotesAdvancedPatch>({ id: "author", keys: ["author"] }),
  { id: "created", isActive: (values) => quoteCreatedRange(values) !== null },
];

export function activeQuoteFilterCount(state: QuotesQueryState): number {
  return countActiveDimensions(
    quotesAdvancedValuesOf(state),
    QUOTES_ADVANCED_DEFAULTS,
    QUOTES_ADVANCED_DIMENSIONS,
  );
}

export function hasActiveQuotesFilters(state: QuotesQueryState): boolean {
  return hasActiveQuotesSearch(state) || hasQuotesFiltersBesidesSearch(state);
}

export function hasActiveQuotesSearch(state: QuotesQueryState): boolean {
  return state.q.trim() !== "";
}

export function hasQuotesFiltersBesidesSearch(state: QuotesQueryState): boolean {
  return state.filter !== QUOTES_FILTER_DEFAULT || activeQuoteFilterCount(state) > 0;
}

export function isQuotesAdvancedValid(values: QuotesAdvancedPatch): boolean {
  return isRangeValid({
    from: parseRangeDay(values.createdFrom),
    to: parseRangeDay(values.createdTo),
  });
}

export function quoteBookIds(state: Pick<QuotesQueryState, "book" | "bookId">): string[] {
  return [...new Set([...state.book, ...(state.bookId === null ? [] : [state.bookId])])];
}

export function quoteCreatedRange(state: {
  createdFrom: Nullable<string>;
  createdTo: Nullable<string>;
}): Nullable<{ from: Nullable<string>; to: Nullable<string> }> {
  if (hasInvalidQuotesRange(state)) {
    return null;
  }
  const from = storableDay(state.createdFrom);
  const to = storableDay(state.createdTo);
  return from === null && to === null ? null : { from, to };
}

export function quotesAdvancedValuesOf(
  state: Pick<QuotesQueryState, "author" | "book" | "bookId" | "createdFrom" | "createdTo">,
): QuotesAdvancedPatch {
  return {
    author: state.author,
    book: quoteBookIds(state),
    createdFrom: storableDay(state.createdFrom),
    createdTo: storableDay(state.createdTo),
  };
}

export function quotesListIdentity(params: QuotesListParams): string {
  return [
    params.q ?? "",
    (params.book ?? []).join(","),
    (params.author ?? []).join(","),
    params.createdFrom ?? "",
    params.createdTo ?? "",
    params.filter,
    params.sort,
    params.includeHiddenSearch ?? "",
  ].join("|");
}

export function toQuotesFacetsParams(state: QuotesQueryState): QuotesFacetsParams {
  const search = toQuotesSearch(state.q);
  const books = quoteBookIds(state);
  const range = quoteCreatedRange(state);
  const from = range === null ? null : range.from;
  const to = range === null ? null : range.to;

  return {
    ...(search === "" ? {} : { q: search }),
    ...(books.length === 0 ? {} : { book: books }),
    ...(state.author.length === 0 ? {} : { author: state.author }),
    ...(from === null ? {} : { createdFrom: from }),
    ...(to === null ? {} : { createdTo: to }),
  };
}

export function toQuotesListParams(state: QuotesQueryState): QuotesListParams {
  return {
    ...toQuotesFacetsParams(state),
    filter: state.filter,
    pageSize: QUOTES_PAGE_SIZE,
    sort: state.sort,
  };
}

export function toQuotesSearch(q: string): string {
  const search = q.trim();
  return search.length > QUOTE_INPUT_LIMITS.searchMax ? "" : search;
}

export function withQuotesHiddenSearch<TParams extends QuotesFacetsParams>({
  applied,
  params,
}: {
  applied: boolean;
  params: TParams;
}): TParams {
  return applied && params.q !== undefined ? { ...params, includeHiddenSearch: "true" } : params;
}

function hasInvalidQuotesRange(state: {
  createdFrom: Nullable<string>;
  createdTo: Nullable<string>;
}): boolean {
  return isInvertedDayRange(state.createdFrom, state.createdTo);
}
