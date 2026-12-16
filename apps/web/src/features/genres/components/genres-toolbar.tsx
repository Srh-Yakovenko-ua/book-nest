"use client";

import type { GenreFacetsView, GenreSort, Nullable } from "@app/shared";
import type { RefObject } from "react";

import { GENRE_SORT_DEFAULT } from "@app/shared";
import { useTranslations } from "next-intl";

import type { CollectionResultCounts } from "@/components/catalog/collection-results-status";
import type { CollectionSortOption } from "@/components/catalog/responsive-sort-control";
import type { CollectionResultsStatusKind } from "@/lib/collection-results";

import {
  type ActiveFilterChip,
  ActiveFilters,
  ActiveFiltersClearAll,
} from "@/components/catalog/active-filters";
import { CollectionResultsStatus } from "@/components/catalog/collection-results-status";
import { CollectionToolbar } from "@/components/catalog/collection-toolbar";
import { QuickFiltersRow } from "@/components/catalog/quick-filters-row";
import { ResponsiveSortControl } from "@/components/catalog/responsive-sort-control";
import { DebouncedSearchInput } from "@/components/debounced-search-input";
import { ChipGroup } from "@/components/ui/chip-group";

import type { UseGenresQueryResult } from "../model/use-genres-query";

import { GENRES_QUERY, isGenresSearchCommittable } from "../model/genres-query";
import { GenresAdvancedFilters } from "./genres-advanced-filters";

export type GenresResults = {
  counts: CollectionResultCounts;
  status: CollectionResultsStatusKind;
};

type GenresToolbarProps = {
  facets: { data: GenreFacetsView | undefined; isPending: boolean };
  filterChips: ActiveFilterChip[];
  focusFallbackRef: RefObject<Nullable<HTMLElement>>;
  onClearAll: () => void;
  query: UseGenresQueryResult;
  results: GenresResults;
  searchInputRef: RefObject<Nullable<HTMLInputElement>>;
  searchResetKey: number;
};

export function GenresToolbar({
  facets,
  filterChips,
  focusFallbackRef,
  onClearAll,
  query,
  results,
  searchInputRef,
  searchResetKey,
}: GenresToolbarProps) {
  const t = useTranslations("genres");
  const tFilters = useTranslations("common.filters");
  const { state } = query;
  const hasUnchippedCriteria =
    filterChips.length === 0 && query.hasActiveSearch && query.hasActiveFilters;

  const sortOptions: CollectionSortOption<GenreSort>[] = GENRES_QUERY.sortOptions.map((value) => ({
    label: t(`sort.${value}`),
    triggerLabel: t(`sortMobile.trigger.${value}`),
    value,
  }));

  function clearAllFromResults() {
    onClearAll();
    searchInputRef.current?.focus();
  }

  return (
    <CollectionToolbar
      activeFilters={<ActiveFilters chips={filterChips} onClearAll={onClearAll} />}
      filters={
        <GenresAdvancedFilters
          activeCount={query.activeAdvancedCount}
          groups={facets.data?.groups}
          onApply={query.applyAdvanced}
          value={query.advancedFilters}
        />
      }
      focusFallbackRef={focusFallbackRef}
      quickFilters={
        <QuickFiltersRow>
          <ChipGroup
            countsPending={facets.isPending}
            label={t("toolbar.quickFilterLabel")}
            mode="single"
            onValueChange={(next) => {
              const filter = GENRES_QUERY.quickFilters.find((option) => option === next);
              if (filter !== undefined) query.setFilter(filter);
            }}
            options={GENRES_QUERY.quickFilters.map((option) => ({
              count: facets.data?.quickCounts[option],
              label: t(`quickFilter.${option}`),
              value: option,
            }))}
            size="sm"
            value={state.filter}
          />
        </QuickFiltersRow>
      }
      results={
        <CollectionResultsStatus
          action={
            hasUnchippedCriteria ? (
              <ActiveFiltersClearAll onClick={clearAllFromResults}>
                {tFilters("clearAll")}
              </ActiveFiltersClearAll>
            ) : undefined
          }
          counts={results.counts}
          hasCriteria={query.hasActiveSearch || query.hasActiveFilters}
          labels={{
            found: (count) => t("results.found", { count }),
            foundPartial: ({ loaded, total }) => t("results.foundPartial", { loaded, total }),
            partial: ({ loaded, total }) => t("results.partial", { loaded, total }),
            total: (count) => t("results.total", { count }),
          }}
          status={results.status}
        />
      }
      search={
        <DebouncedSearchInput
          inputRef={searchInputRef}
          isCommittable={isGenresSearchCommittable}
          label={t("toolbar.searchLabel")}
          onClear={query.clearSearch}
          onSearch={query.setSearch}
          placeholder={t("toolbar.searchPlaceholder")}
          resetKey={searchResetKey}
          size="collection"
          value={state.q}
        />
      }
      sort={
        <ResponsiveSortControl
          defaultValue={GENRE_SORT_DEFAULT}
          onChange={query.setSort}
          options={sortOptions}
          value={state.sort}
        />
      }
      variant="full"
    />
  );
}
