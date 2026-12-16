"use client";

import type { CharacterOverviewView, Nullable } from "@app/shared";
import type { RefObject } from "react";

import { useTranslations } from "next-intl";

import type { CollectionResultCounts } from "@/components/catalog/collection-results-status";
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

import type { CharactersCatalogQuickFilter } from "../model/characters-catalog-query";
import type { CatalogSpeciesNames } from "../model/use-catalog-species-names";
import type { UseCharactersCatalogQueryResult } from "../model/use-characters-catalog-query";

import {
  CHARACTERS_CATALOG_QUICK_FILTERS,
  charactersCatalogParsers,
} from "../model/characters-catalog-query";
import { useCharactersCatalogSortOptions } from "../model/use-characters-catalog-sort-options";
import { CharactersCatalogFilters } from "./characters-catalog-filters";

type CharactersCatalogToolbarProps = {
  filterChips: ActiveFilterChip[];
  onClearAll: () => void;
  overview: { data: CharacterOverviewView | undefined; isPending: boolean };
  query: UseCharactersCatalogQueryResult;
  results: { counts: CollectionResultCounts; status: CollectionResultsStatusKind };
  searchInputRef: RefObject<Nullable<HTMLInputElement>>;
  searchResetKey: number;
  speciesNames: CatalogSpeciesNames;
};

const QUICK_FILTER_LABEL_KEY = {
  all: "all",
  favorites: "favorites",
  multiple_books: "multipleBooks",
  with_impression: "withImpression",
} as const satisfies Record<CharactersCatalogQuickFilter, string>;

export function CharactersCatalogToolbar({
  filterChips,
  onClearAll,
  overview,
  query,
  results,
  searchInputRef,
  searchResetKey,
  speciesNames,
}: CharactersCatalogToolbarProps) {
  const t = useTranslations("characters.catalog");
  const tResults = useTranslations("characters.results");
  const tFilters = useTranslations("common.filters");
  const sortOptions = useCharactersCatalogSortOptions();
  const { state } = query;
  const quickCounts = {
    all: overview.data?.totalCount,
    favorites: overview.data?.favoriteCount,
    multiple_books: overview.data?.multipleBooksCount,
    with_impression: overview.data?.withPersonalImpressionCount,
  } satisfies Record<CharactersCatalogQuickFilter, number | undefined>;
  const needsResultsReset =
    filterChips.length === 0 && state.q.trim() !== "" && state.filter !== "all";

  function clearAllFromResults() {
    onClearAll();
    searchInputRef.current?.focus();
  }

  return (
    <CollectionToolbar
      activeFilters={<ActiveFilters chips={filterChips} onClearAll={onClearAll} />}
      filters={
        <CharactersCatalogFilters
          activeCount={query.activeAdvancedCount}
          onApply={query.applyAdvanced}
          speciesNames={speciesNames}
          state={state}
        />
      }
      quickFilters={
        <QuickFiltersRow>
          <ChipGroup
            countsPending={overview.isPending}
            label={t("quickLabel")}
            mode="single"
            onValueChange={(next) => {
              const filter = CHARACTERS_CATALOG_QUICK_FILTERS.find((option) => option === next);
              if (filter !== undefined) query.setFilter(filter);
            }}
            options={CHARACTERS_CATALOG_QUICK_FILTERS.map((filter) => ({
              count: quickCounts[filter],
              label: t(`quick.${QUICK_FILTER_LABEL_KEY[filter]}`),
              value: filter,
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
          onClear={() => query.setSearch("")}
          onSearch={query.setSearch}
          placeholder={t("searchPlaceholder")}
          resetKey={searchResetKey}
          size="collection"
          value={state.q}
        />
      }
      sort={
        <ResponsiveSortControl
          defaultValue={charactersCatalogParsers.sort.defaultValue}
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
