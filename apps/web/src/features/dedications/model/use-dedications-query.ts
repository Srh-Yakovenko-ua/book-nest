"use client";

import type { DedicationFilter, DedicationSort } from "@app/shared";

import { useQueryStates } from "nuqs";

import type {
  DedicationsListParams,
  DedicationsQueryState,
  DedicationView,
} from "./dedications-query";

import {
  DEDICATIONS_FILTERS_RESET,
  dedicationsQueryParsers,
  hasActiveDedicationFilters,
  hasActiveDedicationSearch,
  hasDedicationFiltersBesidesSearch,
  toDedicationsParams,
} from "./dedications-query";

export type UseDedicationsQueryResult = {
  clearAll: () => void;
  hasActiveFilters: boolean;
  hasActiveSearch: boolean;
  hasFiltersBesidesSearch: boolean;
  listParams: DedicationsListParams;
  setFilter: (value: DedicationFilter) => void;
  setGenre: (value: string) => void;
  setSearch: (value: string) => void;
  setSort: (value: DedicationSort) => void;
  setView: (value: DedicationView) => void;
  state: DedicationsQueryState;
};

export function useDedicationsQuery(): UseDedicationsQueryResult {
  const [state, setState] = useQueryStates(dedicationsQueryParsers);

  return {
    clearAll: () => void setState(DEDICATIONS_FILTERS_RESET),
    hasActiveFilters: hasActiveDedicationFilters(state),
    hasActiveSearch: hasActiveDedicationSearch(state),
    hasFiltersBesidesSearch: hasDedicationFiltersBesidesSearch(state),
    listParams: toDedicationsParams(state),
    setFilter: (value) => void setState({ filter: value }),
    setGenre: (value) => void setState({ genre: value === "" ? null : value }),
    setSearch: (value) => void setState({ search: value }),
    setSort: (value) => void setState({ sort: value }),
    setView: (value) => void setState({ view: value }),
    state,
  };
}
