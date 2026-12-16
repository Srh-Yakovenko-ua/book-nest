"use client";

import type { Nullable, RelationshipCategory, RelationshipCategoryCounts } from "@app/shared";
import type { RefObject } from "react";

import { CHARACTER_RELATIONSHIP_LIST_LIMITS, RelationshipCategorySchema } from "@app/shared";
import { useTranslations } from "next-intl";

import { ActiveFilters, ActiveFiltersClearAll } from "@/components/catalog/active-filters";
import { CollectionToolbar } from "@/components/catalog/collection-toolbar";
import { QuickFiltersRow } from "@/components/catalog/quick-filters-row";
import { ResponsiveSortControl } from "@/components/catalog/responsive-sort-control";
import { DebouncedSearchInput } from "@/components/debounced-search-input";
import { ChipGroup } from "@/components/ui/chip-group";

import type { RelationshipBookOption } from "../model/relationship-adapter";
import type { UseRelationshipListQueryResult } from "../model/use-relationship-list-query";
import type { RelationshipListResults } from "./relationship-list-results";

import {
  needsRelationshipResultsReset,
  RELATIONSHIP_LIST_QUERY,
  toRelationshipAdvancedFilters,
} from "../model/relationship-list-query";
import { useRelationshipFilterChips } from "../model/use-relationship-filter-chips";
import { useRelationshipLabels } from "../model/use-relationship-labels";
import { RelationshipFilters } from "./relationship-filters";
import { RelationshipListResultsStatus } from "./relationship-list-results";

const RELATIONSHIP_CATEGORY_ALL = "all";

type RelationshipCategoryChips = {
  allLabel: string;
  counts: Nullable<RelationshipCategoryCounts>;
  visibleCategories: readonly RelationshipCategory[];
};

type RelationshipListToolbarProps = {
  bookOptions: Nullable<readonly RelationshipBookOption[]>;
  categoryChips?: RelationshipCategoryChips;
  onClearCriteria: () => void;
  query: UseRelationshipListQueryResult;
  results: RelationshipListResults;
  searchInputRef: RefObject<Nullable<HTMLInputElement>>;
  searchResetKey: number;
};

export function RelationshipListToolbar({
  bookOptions,
  categoryChips,
  onClearCriteria,
  query,
  results,
  searchInputRef,
  searchResetKey,
}: RelationshipListToolbarProps) {
  const t = useTranslations("relationships.toolbar");
  const tSort = useTranslations("relationships.sort");
  const tFilters = useTranslations("common.filters");
  const labels = useRelationshipLabels();
  const filterChips = useRelationshipFilterChips({ bookOptions, query });
  const { state } = query;
  const isAllCategoriesSelected = categoryChips !== undefined && state.relCat.length === 0;
  const needsResultsReset = needsRelationshipResultsReset({
    categoriesHaveAllChip: categoryChips !== undefined,
    state,
  });
  const categoryOptions =
    categoryChips === undefined
      ? RelationshipCategorySchema.options.map((category) => ({
          label: labels.category(category),
          value: category,
        }))
      : [
          {
            count: categoryChips.counts?.all,
            label: categoryChips.allLabel,
            value: RELATIONSHIP_CATEGORY_ALL,
          },
          ...categoryChips.visibleCategories.map((category) => ({
            count: categoryChips.counts?.byCategory[category],
            label: labels.category(category),
            value: category,
          })),
        ];

  function selectCategories(next: string[]) {
    if (next.includes(RELATIONSHIP_CATEGORY_ALL) && !isAllCategoriesSelected) {
      query.setCategories([]);
      return;
    }
    query.setCategories(
      RelationshipCategorySchema.options.filter((category) => next.includes(category)),
    );
  }

  function clearCriteriaFromResults() {
    onClearCriteria();
    searchInputRef.current?.focus();
  }

  return (
    <CollectionToolbar
      activeFilters={<ActiveFilters chips={filterChips} onClearAll={onClearCriteria} />}
      filters={
        <RelationshipFilters
          onApply={query.setAdvancedFilters}
          values={toRelationshipAdvancedFilters(state)}
        />
      }
      quickFilters={
        <QuickFiltersRow>
          <ChipGroup
            countsPending={categoryChips !== undefined && categoryChips.counts === null}
            label={t("categoriesLabel")}
            mode="multi"
            onValueChange={selectCategories}
            options={categoryOptions}
            size="sm"
            value={isAllCategoriesSelected ? [RELATIONSHIP_CATEGORY_ALL] : state.relCat}
          />
        </QuickFiltersRow>
      }
      results={
        <RelationshipListResultsStatus
          action={
            needsResultsReset ? (
              <ActiveFiltersClearAll onClick={clearCriteriaFromResults}>
                {tFilters("clearAll")}
              </ActiveFiltersClearAll>
            ) : undefined
          }
          hasCriteria={query.hasActiveCriteria}
          results={results}
          searchHint={
            query.isSearchTooShort
              ? t("searchTooShort", { min: CHARACTER_RELATIONSHIP_LIST_LIMITS.searchMin })
              : null
          }
        />
      }
      search={
        <DebouncedSearchInput
          inputRef={searchInputRef}
          isCommittable={alwaysCommittable}
          label={t("searchLabel")}
          maxLength={CHARACTER_RELATIONSHIP_LIST_LIMITS.searchMax}
          onClear={() => query.setSearch("")}
          onSearch={query.setSearch}
          placeholder={t("searchPlaceholder")}
          resetKey={searchResetKey}
          size="collection"
          value={state.relQ}
        />
      }
      sort={
        <ResponsiveSortControl
          defaultValue={RELATIONSHIP_LIST_QUERY.sortDefault}
          onChange={query.setSort}
          options={RELATIONSHIP_LIST_QUERY.sortOptions.map((value) => ({
            label: tSort(`options.${value}`),
            value,
          }))}
          value={state.relSort}
        />
      }
      variant="detail"
    />
  );
}

function alwaysCommittable(): boolean {
  return true;
}
