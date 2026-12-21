"use client";

import type { Nullable, QuotesFacetsView } from "@app/shared";
import type { RefObject } from "react";

import { QUOTE_INPUT_LIMITS } from "@app/shared";
import { useTranslations } from "next-intl";

import type { CollectionResultCounts } from "@/components/catalog/collection-results-status";
import type { FacetOptionsStatus } from "@/components/facet-multiselect";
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

import type { QuoteFilterCounts } from "../model/quote-options";
import type { UseQuotesQueryResult } from "../model/use-quotes-query";

import { useQuoteSortOptions } from "../hooks/use-quote-sort-options";
import { resolveQuoteSortOptions } from "../model/quote-options";
import { QUOTES_FILTER_DEFAULT, QUOTES_SORT_DEFAULT } from "../model/quotes-query";
import { QuotesAdvancedFilters } from "./quotes-advanced-filters";
import { QuotesQuickFilters } from "./quotes-quick-filters";

export type QuotesResults = {
  counts: CollectionResultCounts;
  status: CollectionResultsStatusKind;
};

type QuotesToolbarProps = {
  chips: ActiveFilterChip[];
  facets: {
    counts: QuoteFilterCounts | undefined;
    current: boolean;
    data: QuotesFacetsView | undefined;
    onRetry: () => void;
    pending: boolean;
    status: FacetOptionsStatus;
  };
  focusFallbackRef: RefObject<Nullable<HTMLElement>>;
  onClearAll: () => void;
  query: UseQuotesQueryResult;
  results: QuotesResults;
  searchInputRef: RefObject<Nullable<HTMLInputElement>>;
  searchResetKey: number;
};

export function QuotesToolbar({
  chips,
  facets,
  focusFallbackRef,
  onClearAll,
  query,
  results,
  searchInputRef,
  searchResetKey,
}: QuotesToolbarProps) {
  const t = useTranslations("quotes");
  const tFilters = useTranslations("common.filters");
  const { state } = query;
  const sortOptions = useQuoteSortOptions(resolveQuoteSortOptions(state.sort));
  const needsResultsReset =
    chips.length === 0 && query.hasActiveSearch && state.filter !== QUOTES_FILTER_DEFAULT;

  function clearAllFromResults() {
    onClearAll();
    searchInputRef.current?.focus();
  }

  return (
    <CollectionToolbar
      activeFilters={<ActiveFilters chips={chips} onClearAll={onClearAll} />}
      filters={
        <QuotesAdvancedFilters
          facets={facets.data}
          facetsCurrent={facets.current}
          facetsStatus={facets.status}
          hiddenSearch={query.hiddenSearch}
          onApply={query.applyAdvanced}
          onRetryFacets={facets.onRetry}
          state={state}
        />
      }
      focusFallbackRef={focusFallbackRef}
      quickFilters={
        <QuickFiltersRow>
          <QuotesQuickFilters
            counts={facets.counts}
            countsPending={facets.pending}
            onChange={query.setFilter}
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
          label={t("toolbar.searchLabel")}
          maxLength={QUOTE_INPUT_LIMITS.searchMax}
          onClear={() => query.setSearch("")}
          onSearch={query.setSearch}
          placeholder={t("toolbar.searchPlaceholder")}
          resetKey={searchResetKey}
          size="collection"
          value={state.q}
        />
      }
      sort={
        <ResponsiveSortControl
          defaultValue={QUOTES_SORT_DEFAULT}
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
