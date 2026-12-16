"use client";

import type { Nullable, WishlistSort } from "@app/shared";
import type { RefObject } from "react";

import { WISHLIST_INPUT_LIMITS } from "@app/shared";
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

import type { WishlistFilterOption } from "../model/books-to-buy-derive";
import type { UseWishlistQueryResult } from "../model/use-wishlist-query";

import { WISHLIST_SORT_DEFAULT, WISHLIST_SORT_VALUES } from "../model/wishlist-query";
import { WishlistAdvancedFilters } from "./wishlist-advanced-filters";

export type BooksToBuyResults = {
  counts: CollectionResultCounts;
  hasCriteria: boolean;
  status: CollectionResultsStatusKind;
};

type BooksToBuyToolbarProps = {
  filterChips: ActiveFilterChip[];
  onClearAll: () => void;
  onClearSearch: () => void;
  onRememberEntity: (id: string, name: string) => void;
  query: UseWishlistQueryResult;
  resolveEntityName: (id: string) => string | undefined;
  results: BooksToBuyResults;
  searchInputRef: RefObject<Nullable<HTMLInputElement>>;
  searchResetKey: number;
  storeOptions: WishlistFilterOption[];
};

const WISHLIST_SORT_GROUP = {
  added_asc: "added",
  added_desc: "added",
  author_asc: "author",
  price_asc: "price",
  price_desc: "price",
  publisher_asc: "publisher",
  stores_desc: "stores",
  title_asc: "title",
} as const satisfies Record<WishlistSort, string>;

export function BooksToBuyToolbar({
  filterChips,
  onClearAll,
  onClearSearch,
  onRememberEntity,
  query,
  resolveEntityName,
  results,
  searchInputRef,
  searchResetKey,
  storeOptions,
}: BooksToBuyToolbarProps) {
  const t = useTranslations("booksToBuy.toolbar");
  const tResults = useTranslations("booksToBuy.results");
  const tSort = useTranslations("booksToBuy.sort");
  const tSortMobile = useTranslations("booksToBuy.sortMobile");

  const sortOptions: CollectionSortOption<WishlistSort>[] = WISHLIST_SORT_VALUES.map((value) => ({
    groupKey: WISHLIST_SORT_GROUP[value],
    groupLabel: tSortMobile(`groups.${WISHLIST_SORT_GROUP[value]}`),
    label: tSort(value),
    mobileLabel: tSortMobile(`options.${value}`),
    triggerLabel: tSortMobile(`trigger.${value}`),
    value,
  }));

  return (
    <CollectionToolbar
      activeFilters={<ActiveFilters chips={filterChips} onClearAll={onClearAll} />}
      filters={
        <WishlistAdvancedFilters
          activeCount={query.activeFilterCount}
          onRememberEntity={onRememberEntity}
          resolveEntityName={resolveEntityName}
          setState={query.setState}
          state={query.state}
          storeOptions={storeOptions}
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
          isCommittable={alwaysCommittable}
          label={t("searchLabel")}
          maxLength={WISHLIST_INPUT_LIMITS.searchMax}
          onClear={onClearSearch}
          onSearch={query.setSearch}
          placeholder={t("searchPlaceholder")}
          resetKey={searchResetKey}
          size="collection"
          value={query.state.q}
        />
      }
      sort={
        <ResponsiveSortControl
          defaultValue={WISHLIST_SORT_DEFAULT}
          onChange={query.setSort}
          options={sortOptions}
          value={query.sort}
        />
      }
      variant="full"
      view={<CollectionViewSwitch onChange={query.setView} value={query.view} />}
    />
  );
}

function alwaysCommittable(): boolean {
  return true;
}
