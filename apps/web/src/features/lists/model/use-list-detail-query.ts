"use client";

import type { Nullable } from "@app/shared";

import { useQueryStates } from "nuqs";

import type { ListBookSortOption } from "./list-book-sort";
import type {
  ListDetailBooksParams,
  ListDetailEmptyReason,
  ListDetailQueryState,
  ListDetailViewMode,
} from "./list-detail-query";
import type { ListQuickFilterKey } from "./list-quick-filters";

import {
  hasActiveListDetailCriteria,
  hasActiveListDetailSearch,
  LIST_DETAIL_CRITERIA_RESET,
  listDetailEmptyReason,
  listDetailQueryParsers,
  toListDetailParams,
} from "./list-detail-query";
import { activeListQuickFilter, listQuickFilterPatch } from "./list-quick-filters";

export type UseListDetailQueryResult = {
  clearAll: () => void;
  clearSearch: () => void;
  emptyReason: ListDetailEmptyReason;
  hasActiveCriteria: boolean;
  hasActiveSearch: boolean;
  params: ListDetailBooksParams;
  quickFilter: Nullable<ListQuickFilterKey>;
  selectQuickFilter: (key: ListQuickFilterKey) => void;
  setSearch: (value: string) => void;
  setSort: (value: ListBookSortOption) => void;
  setState: ReturnType<typeof useQueryStates<typeof listDetailQueryParsers>>[1];
  setView: (value: ListDetailViewMode) => void;
  state: ListDetailQueryState;
};

export function useListDetailQuery(): UseListDetailQueryResult {
  const [state, setState] = useQueryStates(listDetailQueryParsers);

  return {
    clearAll: () => void setState(LIST_DETAIL_CRITERIA_RESET),
    clearSearch: () => void setState({ q: null }),
    emptyReason: listDetailEmptyReason(state),
    hasActiveCriteria: hasActiveListDetailCriteria(state),
    hasActiveSearch: hasActiveListDetailSearch(state),
    params: toListDetailParams(state),
    quickFilter: activeListQuickFilter(state),
    selectQuickFilter: (key) => void setState(listQuickFilterPatch(key)),
    setSearch: (value) => void setState({ q: value === "" ? null : value }),
    setSort: (value) => void setState({ sort: value }),
    setState,
    setView: (value) => void setState({ view: value }),
    state,
  };
}
