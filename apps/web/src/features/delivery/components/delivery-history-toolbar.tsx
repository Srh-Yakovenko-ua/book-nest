"use client";

import type { Nullable } from "@app/shared";
import type { RefObject } from "react";

import { useTranslations } from "next-intl";

import type { CollectionResultCounts } from "@/components/catalog/collection-results-status";
import type { CollectionSortOption } from "@/components/catalog/responsive-sort-control";
import type { CollectionResultsStatusKind } from "@/lib/collection-results";
import type { DeliveryReadControllerHistoryListSort } from "@/shared/api/generated/model";

import { ActiveFilters } from "@/components/catalog/active-filters";
import { CollectionResultsStatus } from "@/components/catalog/collection-results-status";
import { CollectionToolbar } from "@/components/catalog/collection-toolbar";
import { ResponsiveSortControl } from "@/components/catalog/responsive-sort-control";
import { DebouncedSearchInput } from "@/components/debounced-search-input";

import type { DeliveryHistoryAdvancedState, DeliveryHistoryTab } from "../model/history-params";

import {
  comparesHistoryPrices,
  DELIVERY_HISTORY_SORT_DEFAULT,
  DELIVERY_HISTORY_SORT_ORDER,
} from "../model/history-params";
import { useHistoryFilterChips } from "../model/use-history-filter-chips";
import { DeliveryHistoryAdvancedFilters } from "./delivery-history-advanced-filters";

type DeliveryHistoryToolbarProps = {
  advanced: DeliveryHistoryAdvancedState;
  advancedCount: number;
  canSortByPrice: boolean;
  onApplyAdvanced: (draft: DeliveryHistoryAdvancedState) => void;
  onClearAll: () => void;
  onClearSearch: () => void;
  onSearch: (value: string) => void;
  onSortChange: (value: DeliveryReadControllerHistoryListSort) => void;
  results: HistoryResults;
  searchInputRef: RefObject<Nullable<HTMLInputElement>>;
  searchResetKey: number;
  searchValue: string;
  sort: DeliveryReadControllerHistoryListSort;
  tab: DeliveryHistoryTab;
};

type HistoryResults = {
  counts: CollectionResultCounts;
  hasCriteria: boolean;
  status: CollectionResultsStatusKind;
  totalBooks?: number;
};

const HISTORY_SORT_GROUP = {
  newest_orders: "order_date",
  oldest_orders: "order_date",
  price_asc: "price",
  price_desc: "price",
  recently_updated: "updated",
  store: "store",
} as const satisfies Record<DeliveryReadControllerHistoryListSort, string>;

export function DeliveryHistoryToolbar({
  advanced,
  advancedCount,
  canSortByPrice,
  onApplyAdvanced,
  onClearAll,
  onClearSearch,
  onSearch,
  onSortChange,
  results,
  searchInputRef,
  searchResetKey,
  searchValue,
  sort,
  tab,
}: DeliveryHistoryToolbarProps) {
  const tResults = useTranslations("delivery.history.results");
  const tSearch = useTranslations("delivery.search");
  const tSort = useTranslations("delivery.history.sort");

  const priceSortHint = canSortByPrice ? undefined : tSort("pickOneCurrency");
  const sortOptions: CollectionSortOption<DeliveryReadControllerHistoryListSort>[] =
    DELIVERY_HISTORY_SORT_ORDER.map((value) => ({
      disabledHint: comparesHistoryPrices(value) ? priceSortHint : undefined,
      groupKey: HISTORY_SORT_GROUP[value],
      groupLabel: tSort(`mobile.groups.${HISTORY_SORT_GROUP[value]}`),
      label: tSort(`options.${value}`),
      mobileLabel: tSort(`mobile.options.${value}`),
      triggerLabel: tSort(`mobile.trigger.${value}`),
      value,
    }));

  const activeFilterChips = useHistoryFilterChips({
    onApplyAdvanced,
    state: advanced,
    tab,
  });

  const { totalBooks } = results;
  const totalBooksStatus =
    totalBooks === undefined ||
    totalBooks === 0 ||
    results.status === "loading" ||
    results.status === "paused" ||
    results.status === "updating" ? undefined : (
      <>
        <span aria-hidden>·</span>
        <span>{tResults("books", { count: totalBooks })}</span>
      </>
    );

  return (
    <CollectionToolbar
      activeFilters={<ActiveFilters chips={activeFilterChips} onClearAll={onClearAll} />}
      filters={
        <DeliveryHistoryAdvancedFilters
          activeCount={advancedCount}
          onApply={onApplyAdvanced}
          state={advanced}
          tab={tab}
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
          secondaryStatus={totalBooksStatus}
          status={results.status}
        />
      }
      search={
        <DebouncedSearchInput
          inputRef={searchInputRef}
          label={tSearch("label")}
          onClear={onClearSearch}
          onSearch={onSearch}
          placeholder={tSearch("placeholder")}
          resetKey={searchResetKey}
          size="collection"
          value={searchValue}
        />
      }
      sort={
        <ResponsiveSortControl
          defaultValue={DELIVERY_HISTORY_SORT_DEFAULT}
          onChange={onSortChange}
          options={sortOptions}
          value={sort}
        />
      }
      variant="full"
    />
  );
}
