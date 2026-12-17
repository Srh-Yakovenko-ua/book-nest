"use client";

import type { LoanContactCounts, Nullable } from "@app/shared";
import type { RefObject } from "react";

import { useTranslations } from "next-intl";

import type { CollectionResultCounts } from "@/components/catalog/collection-results-status";
import type { CollectionResultsStatusKind } from "@/lib/collection-results";

import { ActiveFilters } from "@/components/catalog/active-filters";
import { CollectionResultsStatus } from "@/components/catalog/collection-results-status";
import { CollectionToolbar } from "@/components/catalog/collection-toolbar";
import { DebouncedSearchInput } from "@/components/debounced-search-input";

import type { UseLoanContactsQueryResult } from "../../model/use-loan-contacts-query";

import { useLoanContactsFilterChips } from "../../model/use-loan-contacts-filter-chips";
import { LoanContactsAdvancedFilters } from "./loan-contacts-advanced-filters";

type LoanContactsResults = {
  counts: CollectionResultCounts;
  status: CollectionResultsStatusKind;
};

type LoanContactsToolbarProps = {
  counts?: LoanContactCounts;
  countsPending?: boolean;
  focusFallbackRef: RefObject<Nullable<HTMLElement>>;
  onClearAll: () => void;
  query: UseLoanContactsQueryResult;
  results: LoanContactsResults;
  searchInputRef: RefObject<Nullable<HTMLInputElement>>;
  searchResetKey: number;
};

export function LoanContactsToolbar({
  counts,
  countsPending,
  focusFallbackRef,
  onClearAll,
  query,
  results,
  searchInputRef,
  searchResetKey,
}: LoanContactsToolbarProps) {
  const t = useTranslations("loans.contactsPage.toolbar");
  const tResults = useTranslations("loans.contactsPage.results");
  const chips = useLoanContactsFilterChips({ setState: query.setState, state: query.state });

  return (
    <CollectionToolbar
      activeFilters={<ActiveFilters chips={chips} onClearAll={onClearAll} />}
      filters={
        <LoanContactsAdvancedFilters
          activeCount={query.activeFilterCount}
          counts={counts}
          countsPending={countsPending}
          setState={query.setState}
          status={query.status}
        />
      }
      focusFallbackRef={focusFallbackRef}
      results={
        <CollectionResultsStatus
          counts={results.counts}
          hasCriteria={query.hasActiveQuery}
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
          value={query.state.q}
        />
      }
      variant="full"
    />
  );
}
