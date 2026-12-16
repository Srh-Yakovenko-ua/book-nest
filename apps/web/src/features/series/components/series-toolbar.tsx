"use client";

import type { Nullable } from "@app/shared";
import type { RefObject } from "react";

import { useTranslations } from "next-intl";

import type { CollectionResultCounts } from "@/components/catalog/collection-results-status";
import type { CollectionSortOption } from "@/components/catalog/responsive-sort-control";
import type { CollectionResultsStatusKind } from "@/lib/collection-results";

import { type ActiveFilterChip, ActiveFilters } from "@/components/catalog/active-filters";
import { CollectionResultsStatus } from "@/components/catalog/collection-results-status";
import { CollectionToolbar } from "@/components/catalog/collection-toolbar";
import { CollectionViewSwitch } from "@/components/catalog/collection-view-switch";
import { ResponsiveSortControl } from "@/components/catalog/responsive-sort-control";
import { DebouncedSearchInput } from "@/components/debounced-search-input";

import type {
  SeriesAdvancedFilters as SeriesAdvancedFiltersValue,
  SeriesListLayout,
  SeriesSort,
} from "../model/series-derive";

import { SERIES_SORT_DEFAULT, SERIES_SORT_OPTIONS } from "../model/series-derive";
import { SeriesAdvancedFilters } from "./series-advanced-filters";

export type SeriesResults = {
  counts: CollectionResultCounts;
  hasCriteria: boolean;
  status: CollectionResultsStatusKind;
};

type SeriesToolbarProps = {
  advancedFilters: SeriesAdvancedFiltersValue;
  filterChips: ActiveFilterChip[];
  onAdvancedApply: (next: SeriesAdvancedFiltersValue) => void;
  onClearAll: () => void;
  onRememberAuthor: (id: string, name: string) => void;
  onSearchChange: (value: string) => void;
  onSearchClear: () => void;
  onSortChange: (value: SeriesSort) => void;
  onViewChange: (value: SeriesListLayout) => void;
  resolveAuthorName: (id: string) => string | undefined;
  results: SeriesResults;
  search: string;
  searchInputRef: RefObject<Nullable<HTMLInputElement>>;
  searchResetKey: number;
  sort: SeriesSort;
  view: SeriesListLayout;
};

export function SeriesToolbar({
  advancedFilters,
  filterChips,
  onAdvancedApply,
  onClearAll,
  onRememberAuthor,
  onSearchChange,
  onSearchClear,
  onSortChange,
  onViewChange,
  resolveAuthorName,
  results,
  search,
  searchInputRef,
  searchResetKey,
  sort,
  view,
}: SeriesToolbarProps) {
  const t = useTranslations("series.toolbar");
  const tResults = useTranslations("series.results");
  const tSort = useTranslations("series.sort");

  const sortOptions: CollectionSortOption<SeriesSort>[] = SERIES_SORT_OPTIONS.map((value) => ({
    label: tSort(value),
    triggerLabel: tSort(`mobile.trigger.${value}`),
    value,
  }));

  return (
    <CollectionToolbar
      activeFilters={<ActiveFilters chips={filterChips} onClearAll={onClearAll} />}
      filters={
        <SeriesAdvancedFilters
          filters={advancedFilters}
          onApply={onAdvancedApply}
          onRememberAuthor={onRememberAuthor}
          resolveAuthorName={resolveAuthorName}
        />
      }
      results={
        <CollectionResultsStatus
          counts={results.counts}
          hasCriteria={results.hasCriteria}
          labels={{
            found: (count) => tResults("found", { count }),
            foundPartial: ({ loaded, total }) => tResults("foundPartial", { loaded, total }),
            partial: ({ loaded, total }) => tResults("partial", { loaded, total }),
            total: (count) => tResults("total", { count }),
          }}
          status={results.status}
        />
      }
      search={
        <DebouncedSearchInput
          inputRef={searchInputRef}
          label={t("searchLabel")}
          onClear={onSearchClear}
          onSearch={onSearchChange}
          placeholder={t("searchPlaceholder")}
          resetKey={searchResetKey}
          size="collection"
          value={search}
        />
      }
      sort={
        <ResponsiveSortControl
          defaultValue={SERIES_SORT_DEFAULT}
          onChange={onSortChange}
          options={sortOptions}
          value={sort}
        />
      }
      variant="full"
      view={<CollectionViewSwitch onChange={onViewChange} value={view} />}
    />
  );
}
