"use client";

import type { Nullable, QuotesFacetsView } from "@app/shared";
import type { RefObject } from "react";

import { QUOTE_INPUT_LIMITS } from "@app/shared";
import { useTranslations } from "next-intl";

import { ActiveFiltersClearAll } from "@/components/catalog/active-filters";
import { CollectionResultsStatus } from "@/components/catalog/collection-results-status";
import { CollectionToolbar } from "@/components/catalog/collection-toolbar";
import { QuickFiltersRow } from "@/components/catalog/quick-filters-row";
import { ResponsiveSortControl } from "@/components/catalog/responsive-sort-control";
import { DebouncedSearchInput } from "@/components/debounced-search-input";

import type { UseBookQuotesTabQueryResult } from "../model/use-book-quotes-tab-query";
import type { QuotesResults } from "./quotes-toolbar";

import { useQuoteSortOptions } from "../hooks/use-quote-sort-options";
import { BOOK_QUOTES_TAB } from "../model/book-quotes-tab-query";
import { quoteFilterCounts } from "../model/quote-options";
import { QuotesQuickFilters } from "./quotes-quick-filters";

type BookQuotesToolbarProps = {
  facets: QuotesFacetsView | undefined;
  facetsPending: boolean;
  onClearAll: () => void;
  query: Pick<
    UseBookQuotesTabQueryResult,
    | "clearSearch"
    | "hasActiveFilters"
    | "hasActiveSearch"
    | "setFilter"
    | "setSearch"
    | "setSort"
    | "state"
  >;
  results: QuotesResults;
  searchInputRef: RefObject<Nullable<HTMLInputElement>>;
  searchResetKey: number;
};

export function BookQuotesToolbar({
  facets,
  facetsPending,
  onClearAll,
  query,
  results,
  searchInputRef,
  searchResetKey,
}: BookQuotesToolbarProps) {
  const t = useTranslations("quotes");
  const tFilters = useTranslations("common.filters");
  const sortOptions = useQuoteSortOptions(BOOK_QUOTES_TAB.sortOptions);
  const hasCriteria = query.hasActiveSearch || query.hasActiveFilters;
  const needsResultsReset = query.hasActiveSearch && query.hasActiveFilters;

  function clearAllFromResults() {
    onClearAll();
    searchInputRef.current?.focus();
  }

  return (
    <CollectionToolbar
      quickFilters={
        <QuickFiltersRow>
          <QuotesQuickFilters
            counts={facets === undefined ? undefined : quoteFilterCounts(facets)}
            countsPending={facetsPending}
            onChange={query.setFilter}
            value={query.state.quoteFilter}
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
          hasCriteria={hasCriteria}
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
          label={t("bookTab.searchLabel")}
          maxLength={QUOTE_INPUT_LIMITS.searchMax}
          onClear={query.clearSearch}
          onSearch={query.setSearch}
          placeholder={t("bookTab.searchPlaceholder")}
          resetKey={searchResetKey}
          size="collection"
          value={query.state.quoteQ}
        />
      }
      sort={
        <ResponsiveSortControl
          defaultValue={BOOK_QUOTES_TAB.sortDefault}
          onChange={query.setSort}
          options={sortOptions}
          value={query.state.quoteSort}
        />
      }
      variant="detail"
    />
  );
}

function alwaysCommittable(): boolean {
  return true;
}
