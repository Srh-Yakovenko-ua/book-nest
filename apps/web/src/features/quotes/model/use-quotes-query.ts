"use client";

import type { QuoteFilter, QuoteSort } from "@app/shared";

import { useQueryStates } from "nuqs";
import { useState } from "react";

import type {
  QuotesAdvancedPatch,
  QuotesFacetsParams,
  QuotesHiddenSearch,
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
  withQuotesHiddenSearch,
} from "./quotes-query";

export type UseQuotesQueryResult = {
  applyAdvanced: (patch: QuotesAdvancedPatch) => void;
  clearFilters: () => void;
  facetsParams: QuotesFacetsParams;
  hasActiveFilters: boolean;
  hasActiveSearch: boolean;
  hasFiltersBesidesSearch: boolean;
  hiddenSearch: QuotesHiddenSearch;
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
  const [hiddenSearchApplied, setHiddenSearchApplied] = useState(false);

  return {
    applyAdvanced: ({ author, book, createdFrom, createdTo }) =>
      void setState({
        author: author.length === 0 ? null : author,
        book: book.length === 0 ? null : book,
        bookId: null,
        createdFrom,
        createdTo,
      }),
    clearFilters: () => {
      void setState(QUOTES_FILTERS_RESET);
      setHiddenSearchApplied(false);
    },
    facetsParams: withQuotesHiddenSearch({
      applied: hiddenSearchApplied,
      params: toQuotesFacetsParams(state),
    }),
    hasActiveFilters: hasActiveQuotesFilters(state),
    hasActiveSearch: hasActiveQuotesSearch(state),
    hasFiltersBesidesSearch: hasQuotesFiltersBesidesSearch(state),
    hiddenSearch: { applied: hiddenSearchApplied, setApplied: setHiddenSearchApplied },
    listParams: withQuotesHiddenSearch({
      applied: hiddenSearchApplied,
      params: toQuotesListParams(state),
    }),
    setFilter: (filter) => void setState({ filter }),
    setSearch: (q) => void setState({ q }),
    setSort: (sort) => void setState({ sort }),
    setView: (view) => void setState({ view }),
    showBookOnly: (bookId) => {
      void setState({ ...QUOTES_FILTERS_RESET, book: [bookId] });
      setHiddenSearchApplied(false);
    },
    state,
  };
}
