"use client";

import type { Nullable } from "@app/shared";
import type { RefObject } from "react";

import { useTranslations } from "next-intl";

import type { CollectionResultCounts } from "@/components/catalog/collection-results-status";
import type { CollectionSortOption } from "@/components/catalog/responsive-sort-control";
import type { CollectionResultsStatusKind } from "@/lib/collection-results";

import { ActiveFilters } from "@/components/catalog/active-filters";
import { CollectionResultsStatus } from "@/components/catalog/collection-results-status";
import { CollectionToolbar } from "@/components/catalog/collection-toolbar";
import { CollectionViewSwitch } from "@/components/catalog/collection-view-switch";
import { ResponsiveSortControl } from "@/components/catalog/responsive-sort-control";
import { DebouncedSearchInput } from "@/components/debounced-search-input";

import type { ListSort } from "../model/lists-query";
import type { UseListsQueryResult } from "../model/use-lists-query";

import { LIST_SORT_DEFAULT, LIST_SORT_OPTIONS } from "../model/lists-query";
import { useListsFilterChips } from "../model/use-lists-filter-chips";
import { ListsAdvancedFilters } from "./lists-advanced-filters";

export type ListsResults = {
  counts: CollectionResultCounts;
  status: CollectionResultsStatusKind;
};

type ListsToolbarProps = {
  onClearAll: () => void;
  query: UseListsQueryResult;
  results: ListsResults;
  searchInputRef: RefObject<Nullable<HTMLInputElement>>;
  searchResetKey: number;
};

const LIST_SORT_GROUP = {
  books_count_asc: "books_count",
  books_count_desc: "books_count",
  created_asc: "date",
  created_desc: "date",
  title_asc: "title",
  title_desc: "title",
  updated_desc: "date",
} as const satisfies Record<ListSort, string>;

export function ListsToolbar({
  onClearAll,
  query,
  results,
  searchInputRef,
  searchResetKey,
}: ListsToolbarProps) {
  const t = useTranslations("lists.catalog");
  const chips = useListsFilterChips({ setState: query.setState, state: query.state });

  const sortOptions: CollectionSortOption<ListSort>[] = LIST_SORT_OPTIONS.map((value) => ({
    groupKey: LIST_SORT_GROUP[value],
    groupLabel: t(`sort.mobile.groups.${LIST_SORT_GROUP[value]}`),
    label: t(`sort.${value}`),
    mobileLabel: t(`sort.mobile.options.${value}`),
    triggerLabel: t(`sort.mobile.trigger.${value}`),
    value,
  }));

  return (
    <CollectionToolbar
      activeFilters={<ActiveFilters chips={chips} onClearAll={onClearAll} />}
      filters={<ListsAdvancedFilters setState={query.setState} state={query.state} />}
      results={
        <CollectionResultsStatus
          counts={results.counts}
          hasCriteria={query.hasActiveCriteria}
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
          label={t("search.label")}
          onClear={() => query.setSearch("")}
          onSearch={query.setSearch}
          placeholder={t("search.placeholder")}
          resetKey={searchResetKey}
          size="collection"
          value={query.state.q}
        />
      }
      sort={
        <ResponsiveSortControl
          defaultValue={LIST_SORT_DEFAULT}
          onChange={query.setSort}
          options={sortOptions}
          value={query.state.sort}
        />
      }
      variant="full"
      view={<CollectionViewSwitch onChange={query.setView} value={query.state.view} />}
    />
  );
}
