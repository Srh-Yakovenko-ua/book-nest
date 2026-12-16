"use client";

import type { DedicationSort, DedicationsQuickCounts, Nullable } from "@app/shared";
import type { RefObject } from "react";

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
import { CollectionViewSwitch } from "@/components/catalog/collection-view-switch";
import { QuickFiltersRow } from "@/components/catalog/quick-filters-row";
import { ResponsiveSortControl } from "@/components/catalog/responsive-sort-control";
import { DebouncedSearchInput } from "@/components/debounced-search-input";
import { ChipGroup } from "@/components/ui/chip-group";

import type { UseDedicationsQueryResult } from "../model/use-dedications-query";

import {
  DEDICATION_CHIP_FILTERS,
  DEDICATION_FILTER_DEFAULT,
  DEDICATION_SORT_DEFAULT,
  DEDICATION_SORT_OPTIONS,
} from "../model/dedications-query";
import {
  type DedicationGenreSource,
  DedicationsAdvancedFilters,
} from "./dedications-advanced-filters";

type DedicationsResults = {
  counts: CollectionResultCounts;
  status: CollectionResultsStatusKind;
};

type DedicationsToolbarProps = {
  genres: DedicationGenreSource;
  onClearAll: () => void;
  query: UseDedicationsQueryResult;
  quickCounts: { counts: DedicationsQuickCounts | undefined; pending: boolean };
  results: DedicationsResults;
  searchInputRef: RefObject<Nullable<HTMLInputElement>>;
  searchResetKey: number;
};

export function DedicationsToolbar({
  genres,
  onClearAll,
  query,
  quickCounts,
  results,
  searchInputRef,
  searchResetKey,
}: DedicationsToolbarProps) {
  const t = useTranslations("dedications");
  const tFilters = useTranslations("common.filters");
  const { state } = query;

  const sortOptions: CollectionSortOption<DedicationSort>[] = DEDICATION_SORT_OPTIONS.map(
    (value) => ({
      label: t(`sort.${value}`),
      triggerLabel: t(`sort.mobile.trigger.${value}`),
      value,
    }),
  );

  const filterChips: ActiveFilterChip[] =
    state.genre === ""
      ? []
      : [
          {
            key: `genre:${state.genre}`,
            label: t("toolbar.genreChip", { name: genres.name(state.genre) }),
            onRemove: () => query.setGenre(""),
          },
        ];

  const needsResultsReset =
    filterChips.length === 0 && query.hasActiveSearch && state.filter !== DEDICATION_FILTER_DEFAULT;

  function clearAllFromResults() {
    onClearAll();
    searchInputRef.current?.focus();
  }

  return (
    <CollectionToolbar
      activeFilters={<ActiveFilters chips={filterChips} onClearAll={onClearAll} />}
      filters={
        <DedicationsAdvancedFilters
          genre={state.genre}
          genres={genres}
          onApply={(next) => query.setGenre(next.genre)}
        />
      }
      quickFilters={
        <QuickFiltersRow>
          <ChipGroup
            countsPending={quickCounts.pending}
            label={t("toolbar.filterLabel")}
            mode="single"
            onValueChange={(next) => {
              const match = DEDICATION_CHIP_FILTERS.find((option) => option === next);
              if (match !== undefined) query.setFilter(match);
            }}
            options={DEDICATION_CHIP_FILTERS.map((option) => ({
              count: quickCounts.counts?.[option],
              label: t(`filter.${option}`),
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
            needsResultsReset ? (
              <ActiveFiltersClearAll onClick={clearAllFromResults}>
                {tFilters("clearAll")}
              </ActiveFiltersClearAll>
            ) : undefined
          }
          counts={results.counts}
          hasCriteria={query.hasActiveFilters}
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
          isCommittable={alwaysCommittable}
          label={t("toolbar.searchLabel")}
          onClear={() => query.setSearch("")}
          onSearch={query.setSearch}
          placeholder={t("toolbar.searchPlaceholder")}
          resetKey={searchResetKey}
          size="collection"
          value={state.search}
        />
      }
      sort={
        <ResponsiveSortControl
          defaultValue={DEDICATION_SORT_DEFAULT}
          onChange={query.setSort}
          options={sortOptions}
          value={state.sort}
        />
      }
      variant="full"
      view={<CollectionViewSwitch onChange={query.setView} value={state.view} />}
    />
  );
}

function alwaysCommittable(): boolean {
  return true;
}
