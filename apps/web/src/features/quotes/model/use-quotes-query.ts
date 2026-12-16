"use client";

import type { QuoteFilter, QuoteSort } from "@app/shared";

import { useQueryStates } from "nuqs";

import type {
  QuotesAdvancedPatch,
  QuotesFacetsParams,
  QuotesListParams,
  QuotesQueryState,
  QuotesViewMode,
} from "./quotes-query";

import {
  hasActiveQuotesFilters,
  hasActiveQuotesSearch,
  hasQuotesFiltersBesidesSearch,
  QUOTES_FILTERS_RESET,
  quotesQueryParsers,
  toQuotesFacetsParams,
  toQuotesListParams,
} from "./quotes-query";

export type UseQuotesQueryResult = {
  applyAdvanced: (patch: QuotesAdvancedPatch) => void;
  clearFilters: () => void;
  facetsParams: QuotesFacetsParams;
  hasActiveFilters: boolean;
  hasActiveSearch: boolean;
  hasFiltersBesidesSearch: boolean;
  listParams: QuotesListParams;
  setFilter: (value: QuoteFilter) => void;
  setSearch: (value: string) => void;
  setSort: (value: QuoteSort) => void;
  setView: (value: QuotesViewMode) => void;
  showBookOnly: (bookId: string) => void;
  state: QuotesQueryState;
};

export function useQuotesQuery(): UseQuotesQueryResult {
  const [state, setState] = useQueryStates(quotesQueryParsers);

  return {
    applyAdvanced: ({ author, book, createdFrom, createdTo }) =>
      void setState({
        author: author.length === 0 ? null : author,
        book: book.length === 0 ? null : book,
        bookId: null,
        createdFrom,
        createdTo,
      }),
    clearFilters: () => void setState(QUOTES_FILTERS_RESET),
    facetsParams: toQuotesFacetsParams(state),
    hasActiveFilters: hasActiveQuotesFilters(state),
    hasActiveSearch: hasActiveQuotesSearch(state),
    hasFiltersBesidesSearch: hasQuotesFiltersBesidesSearch(state),
    listParams: toQuotesListParams(state),
    setFilter: (filter) => void setState({ filter }),
    setSearch: (q) => void setState({ q }),
    setSort: (sort) => void setState({ sort }),
    setView: (view) => void setState({ view }),
    showBookOnly: (bookId) => void setState({ ...QUOTES_FILTERS_RESET, book: [bookId] }),
    state,
  };
}
