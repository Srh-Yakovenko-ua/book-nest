"use client";

import type { Nullable } from "@app/shared";
import type { RefObject } from "react";

import { useTranslations } from "next-intl";

import type { CollectionResultCounts } from "@/components/catalog/collection-results-status";
import type { CollectionSortOption } from "@/components/catalog/responsive-sort-control";
import type { CollectionResultsStatusKind } from "@/lib/collection-results";
import type {
  DeliveryReadControllerInTransitListFilter,
  DeliveryReadControllerInTransitListSort,
} from "@/shared/api/generated/model";

import { ActiveFilters, ActiveFiltersClearAll } from "@/components/catalog/active-filters";
import { CollectionResultsStatus } from "@/components/catalog/collection-results-status";
import { CollectionToolbar } from "@/components/catalog/collection-toolbar";
import { QuickFiltersRow } from "@/components/catalog/quick-filters-row";
import { ResponsiveSortControl } from "@/components/catalog/responsive-sort-control";
import { DebouncedSearchInput } from "@/components/debounced-search-input";
import { SelectionModeToggle } from "@/components/selection-mode-toggle";
import { ChipGroup } from "@/components/ui/chip-group";

import type { DeliveryAdvancedState, DeliveryFilterCounts } from "../model/in-transit-params";

import {
  canSortByOrderTotal,
  DELIVERY_FILTER_DEFAULT,
  DELIVERY_PRIMARY_FILTERS,
  DELIVERY_SORT_DEFAULT,
  DELIVERY_SORT_ORDER,
  isDeliveryPrimaryFilter,
} from "../model/in-transit-params";
import { useInTransitFilterChips } from "../model/use-in-transit-filter-chips";
import { DeliveryAdvancedFilters } from "./delivery-advanced-filters";

type DeliveryResults = {
  counts: CollectionResultCounts;
  hasCriteria: boolean;
  loadedOrders: number;
  status: CollectionResultsStatusKind;
};

type DeliverySelectionToggle = { isSelecting: boolean; onToggle: () => void };

type DeliveryToolbarProps = {
  advanced: DeliveryAdvancedState;
  advancedCount: number;
  filter: DeliveryReadControllerInTransitListFilter;
  filterCounts?: DeliveryFilterCounts;
  filterCountsPending?: boolean;
  onApplyAdvanced: (draft: DeliveryAdvancedState) => void;
  onClearAll: () => void;
  onClearSearch: () => void;
  onFilterChange: (value: DeliveryReadControllerInTransitListFilter) => void;
  onSearch: (value: string) => void;
  onSortChange: (value: DeliveryReadControllerInTransitListSort) => void;
  results: DeliveryResults;
  searchInputRef: RefObject<Nullable<HTMLInputElement>>;
  searchResetKey: number;
  searchValue: string;
  selection?: DeliverySelectionToggle;
  sort: DeliveryReadControllerInTransitListSort;
};

const DELIVERY_SORT_GROUP = {
  author: "author",
  closest_delivery: "delivery_date",
  delayed_first: "status",
  newest_orders: "order_date",
  oldest_orders: "order_date",
  price: "price",
  service: "service",
  store: "store",
  title: "title",
} as const satisfies Record<DeliveryReadControllerInTransitListSort, string>;

export function DeliveryToolbar({
  advanced,
  advancedCount,
  filter,
  filterCounts,
  filterCountsPending,
  onApplyAdvanced,
  onClearAll,
  onClearSearch,
  onFilterChange,
  onSearch,
  onSortChange,
  results,
  searchInputRef,
  searchResetKey,
  searchValue,
  selection,
  sort,
}: DeliveryToolbarProps) {
  const tActions = useTranslations("delivery.actions");
  const tFilters = useTranslations("delivery.filters");
  const tCommonFilters = useTranslations("common.filters");
  const tResults = useTranslations("delivery.results");
  const tSearch = useTranslations("delivery.search");
  const tSort = useTranslations("delivery.sort");

  const activeFilterChips = useInTransitFilterChips({
    filter,
    onApplyAdvanced,
    onFilterChange,
    state: advanced,
  });

  const filterOptions = DELIVERY_PRIMARY_FILTERS.map((value) => ({
    count: filterCounts?.[value],
    label: tFilters(value),
    value,
  }));

  const priceSortHint = canSortByOrderTotal(advanced) ? undefined : tSort("pickOneCurrency");
  const sortOptions: CollectionSortOption<DeliveryReadControllerInTransitListSort>[] =
    DELIVERY_SORT_ORDER.map((value) => ({
      disabledHint: value === "price" ? priceSortHint : undefined,
      groupKey: DELIVERY_SORT_GROUP[value],
      groupLabel: tSort(`mobile.groups.${DELIVERY_SORT_GROUP[value]}`),
      label: tSort(`options.${value}`),
      mobileLabel: tSort(`mobile.options.${value}`),
      triggerLabel: tSort(`mobile.trigger.${value}`),
      value,
    }));

  const hasChiplessSearchAndQuickFilter =
    activeFilterChips.length === 0 &&
    searchValue.trim() !== "" &&
    filter !== DELIVERY_FILTER_DEFAULT &&
    isDeliveryPrimaryFilter(filter);
  const showsLoadedOrders =
    results.status !== "loading" &&
    results.status !== "paused" &&
    results.status !== "updating" &&
    results.loadedOrders > 0;

  function clearAllFromResults() {
    onClearAll();
    searchInputRef.current?.focus();
  }

  return (
    <CollectionToolbar
      actions={
        selection === undefined ? undefined : (
          <SelectionModeToggle
            enterLabel={tActions("select")}
            exitLabel={tActions("doneSelecting")}
            isSelecting={selection.isSelecting}
            onToggle={selection.onToggle}
          />
        )
      }
      activeFilters={<ActiveFilters chips={activeFilterChips} onClearAll={onClearAll} />}
      filters={
        <DeliveryAdvancedFilters
          activeCount={advancedCount}
          onApply={onApplyAdvanced}
          state={advanced}
        />
      }
      quickFilters={
        <QuickFiltersRow>
          <ChipGroup
            countsPending={filterCountsPending}
            label={tFilters("label")}
            mode="single"
            onValueChange={(next) => {
              const match = filterOptions.find((option) => option.value === next);
              if (match !== undefined) onFilterChange(match.value);
            }}
            options={filterOptions}
            size="sm"
            value={filter}
          />
        </QuickFiltersRow>
      }
      results={
        <CollectionResultsStatus
          action={
            hasChiplessSearchAndQuickFilter ? (
              <ActiveFiltersClearAll onClick={clearAllFromResults}>
                {tCommonFilters("clearAll")}
              </ActiveFiltersClearAll>
            ) : undefined
          }
          counts={results.counts}
          hasCriteria={results.hasCriteria}
          labels={{
            found: (count) => tResults("found", { count }),
            foundPartial: ({ loaded, total }) => tResults("foundPartial", { loaded, total }),
            partial: ({ loaded, total }) => tResults("partial", { loaded, total }),
            total: (count) => tResults("total", { count }),
          }}
          secondaryStatus={
            showsLoadedOrders ? (
              <span>{tResults("orders", { count: results.loadedOrders })}</span>
            ) : undefined
          }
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
          defaultValue={DELIVERY_SORT_DEFAULT}
          onChange={onSortChange}
          options={sortOptions}
          value={sort}
        />
      }
      variant="full"
    />
  );
}
