"use client";

import type { QuoteFilter, QuotesFacetsView, QuoteSort } from "@app/shared";

import { QUOTE_INPUT_LIMITS } from "@app/shared";
import { LayoutGrid, List } from "lucide-react";
import { useTranslations } from "next-intl";

import type { ActiveFilterChip } from "@/components/catalog/active-filters";
import type { FacetOptionsStatus } from "@/components/facet-multiselect";

import { ActiveFilters } from "@/components/catalog/active-filters";
import { DebouncedSearchInput } from "@/components/debounced-search-input";
import { ChipGroup } from "@/components/ui/chip-group";
import { Segmented } from "@/components/ui/segmented";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";

import type { QuoteFilterCounts } from "../model/quote-options";
import type { QuotesAdvancedPatch, QuotesQueryState, QuotesViewMode } from "../model/quotes-query";

import { resolveQuoteFilterOptions, resolveQuoteSortOptions } from "../model/quote-options";
import { QUOTES_FILTER_DEFAULT, QUOTES_SORT_DEFAULT } from "../model/quotes-query";
import { QuotesAdvancedFilters } from "./quotes-advanced-filters";
import { QuotesSortSheet } from "./quotes-sort-sheet";

type QuotesToolbarProps = {
  chips: ActiveFilterChip[];
  counter?: string;
  counts?: QuoteFilterCounts;
  countsPending: boolean;
  facets: QuotesFacetsView | undefined;
  facetsCurrent: boolean;
  facetsStatus: FacetOptionsStatus;
  filter: QuoteFilter;
  onApplyAdvanced: (patch: QuotesAdvancedPatch) => void;
  onClearAll: () => void;
  onFilterChange: (filter: QuoteFilter) => void;
  onRetryFacets: () => void;
  onSearch: (value: string) => void;
  onSortChange: (sort: QuoteSort) => void;
  onViewChange: (view: QuotesViewMode) => void;
  search: string;
  sort: QuoteSort;
  state: QuotesQueryState;
  view: QuotesViewMode;
};

export function QuotesToolbar({
  chips,
  counter,
  counts,
  countsPending,
  facets,
  facetsCurrent,
  facetsStatus,
  filter,
  onApplyAdvanced,
  onClearAll,
  onFilterChange,
  onRetryFacets,
  onSearch,
  onSortChange,
  onViewChange,
  search,
  sort,
  state,
  view,
}: QuotesToolbarProps) {
  const t = useTranslations("quotes.toolbar");
  const tCommon = useTranslations("common");
  const tFilter = useTranslations("quotes.filter");
  const tSort = useTranslations("quotes.sort");
  const tView = useTranslations("quotes.view");

  const filterOptions = resolveQuoteFilterOptions(filter);
  const sortOptions = resolveQuoteSortOptions(sort);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="min-w-0 lg:flex-1">
          <DebouncedSearchInput
            clearLabel={t("searchClear")}
            label={t("searchLabel")}
            maxLength={QUOTE_INPUT_LIMITS.searchMax}
            onClear={() => onSearch("")}
            onSearch={onSearch}
            placeholder={t("searchPlaceholder")}
            value={search}
          />
        </div>

        <div className="flex items-center gap-1.5 sm:gap-3">
          <QuotesSortSheet
            className="max-w-[9.5rem] sm:hidden"
            label={t("sortLabel")}
            onChange={onSortChange}
            value={sort}
          />

          <div className="hidden sm:block sm:w-80">
            <Select
              onValueChange={(next) => {
                const match = sortOptions.find((option) => option === next);
                if (match !== undefined) onSortChange(match);
              }}
              value={sort}
            >
              <SelectTrigger
                aria-label={t("sortLabel")}
                className="w-full data-[size=default]:h-10"
                clearLabel={tCommon("clear")}
                isClearable={sort !== QUOTES_SORT_DEFAULT}
                onClear={() => onSortChange(QUOTES_SORT_DEFAULT)}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {sortOptions.map((option) => (
                  <SelectItem key={option} value={option}>
                    {tSort(`options.${option}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <QuotesAdvancedFilters
            facets={facets}
            facetsCurrent={facetsCurrent}
            facetsStatus={facetsStatus}
            onApply={onApplyAdvanced}
            onRetryFacets={onRetryFacets}
            state={state}
          />

          <Segmented
            className="ml-auto"
            label={tView("label")}
            onValueChange={(next) => onViewChange(next === "list" ? "list" : "grid")}
            options={[
              {
                icon: <LayoutGrid />,
                label: <span className="max-sm:sr-only">{tView("grid")}</span>,
                value: "grid",
              },
              {
                icon: <List />,
                label: <span className="max-sm:sr-only">{tView("list")}</span>,
                value: "list",
              },
            ]}
            size="toolbar"
            value={view}
          />
        </div>
      </div>

      <div className="-mx-1 -my-1 no-scrollbar overflow-x-auto px-1 py-1">
        <ChipGroup
          className="flex-nowrap"
          countsPending={countsPending}
          label={t("filterLabel")}
          mode="single"
          onValueChange={(next) => {
            const match = filterOptions.find((option) => option === next);
            if (match !== undefined) onFilterChange(match);
          }}
          options={filterOptions.map((option) => ({
            count: counts?.[option],
            label: tFilter(option),
            value: option,
          }))}
          size="sm"
          value={filter}
        />
      </div>

      <ActiveFilters chips={chips} onClearAll={onClearAll} />

      {counter === undefined ? null : (
        <p aria-live="polite" className="mt-1 text-sm text-muted-foreground">
          {counter}
        </p>
      )}
    </div>
  );
}

export function QuotesToolbarSkeleton() {
  return (
    <div aria-busy className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <Skeleton className="h-10 min-w-0 rounded-md lg:flex-1" />
        <div className="flex items-center gap-1.5 sm:gap-3">
          <Skeleton className="h-10 w-[9.5rem] shrink-0 rounded-md sm:hidden" />
          <Skeleton className="hidden h-10 rounded-md sm:block sm:w-80" />
          <Skeleton className="h-10 w-10 shrink-0 rounded-md sm:w-28" />
          <Skeleton className="ml-auto h-10 w-20 shrink-0 rounded-full sm:w-40" />
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {Array.from(
          { length: resolveQuoteFilterOptions(QUOTES_FILTER_DEFAULT).length },
          (_, index) => (
            <Skeleton className="h-8 w-24 rounded-full" key={index} />
          ),
        )}
      </div>
    </div>
  );
}
