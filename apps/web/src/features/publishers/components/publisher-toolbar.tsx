"use client";

import type { LibraryPublishersQuickCounts, Nullable } from "@app/shared";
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

import type { PublishersSort } from "../model/publisher-query";
import type { UsePublisherQueryResult } from "../model/use-publisher-query";

import { PUBLISHERS_QUERY_DEFAULTS, PUBLISHERS_SORTS } from "../model/publisher-query";
import { PublisherAdvancedFilters } from "./publisher-advanced-filters";
import { PublisherQuickFilters } from "./publisher-quick-filters";

type SortGroupKey = "books" | "name" | "rating" | "read" | "recent" | "to_buy";

const SORT_GROUP_BY_VALUE: Record<PublishersSort, SortGroupKey> = {
  books_asc: "books",
  books_desc: "books",
  name_asc: "name",
  name_desc: "name",
  rating_asc: "rating",
  rating_desc: "rating",
  read_asc: "read",
  read_desc: "read",
  recent_asc: "recent",
  recent_desc: "recent",
  to_buy_asc: "to_buy",
  to_buy_desc: "to_buy",
};

export type PublisherResults = {
  counts: CollectionResultCounts;
  status: CollectionResultsStatusKind;
};

type PublisherToolbarProps = {
  filterChips: ActiveFilterChip[];
  focusFallbackRef: RefObject<Nullable<HTMLElement>>;
  onClearAll: () => void;
  query: UsePublisherQueryResult;
  quickCounts: { data: LibraryPublishersQuickCounts | undefined; isPending: boolean };
  results: PublisherResults;
  searchInputRef: RefObject<Nullable<HTMLInputElement>>;
  searchResetKey: number;
};

export function PublisherToolbar({
  filterChips,
  focusFallbackRef,
  onClearAll,
  query,
  quickCounts,
  results,
  searchInputRef,
  searchResetKey,
}: PublisherToolbarProps) {
  const t = useTranslations("publishers.toolbar");
  const tResults = useTranslations("publishers.results");
  const tFilters = useTranslations("common.filters");
  const { state } = query;
  const hasUnchippedCriteria =
    filterChips.length === 0 && query.hasActiveSearch && query.hasActiveFilters;

  const sortOptions: CollectionSortOption<PublishersSort>[] = PUBLISHERS_SORTS.map((value) => {
    const group = SORT_GROUP_BY_VALUE[value];
    return {
      groupKey: group,
      groupLabel: t(`sortMobile.groups.${group}`),
      label: t(`sort.${value}`),
      triggerLabel: t(`sortMobile.trigger.${value}`),
      value,
    };
  });

  function clearAllFromResults() {
    onClearAll();
    searchInputRef.current?.focus();
  }

  return (
    <CollectionToolbar
      activeFilters={<ActiveFilters chips={filterChips} onClearAll={onClearAll} />}
      filters={
        <PublisherAdvancedFilters
          filters={query.advancedFilters}
          onApply={query.applyAdvancedFilters}
        />
      }
      focusFallbackRef={focusFallbackRef}
      quickFilters={
        <QuickFiltersRow>
          <PublisherQuickFilters
            counts={quickCounts.data}
            countsPending={quickCounts.isPending}
            onChange={query.setQuickFilter}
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
          onClear={query.clearSearch}
          onSearch={query.setSearch}
          placeholder={t("searchPlaceholder")}
          resetKey={searchResetKey}
          size="collection"
          value={state.q}
        />
      }
      sort={
        <ResponsiveSortControl
          defaultValue={PUBLISHERS_QUERY_DEFAULTS.sort}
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
