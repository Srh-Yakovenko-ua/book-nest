"use client";

import type { LoanHistoryResultCounts, Nullable } from "@app/shared";
import type { RefObject } from "react";

import { useTranslations } from "next-intl";

import type { CollectionResultCounts } from "@/components/catalog/collection-results-status";
import type { CollectionSortOption } from "@/components/catalog/responsive-sort-control";
import type { CollectionResultsStatusKind } from "@/lib/collection-results";
import type {
  LoanHistoryControllerListResult,
  LoanHistoryControllerListSort,
} from "@/shared/api/generated/model";

import { ActiveFilters, ActiveFiltersClearAll } from "@/components/catalog/active-filters";
import { CollectionResultsStatus } from "@/components/catalog/collection-results-status";
import { CollectionToolbar } from "@/components/catalog/collection-toolbar";
import { QuickFiltersRow } from "@/components/catalog/quick-filters-row";
import { ResponsiveSortControl } from "@/components/catalog/responsive-sort-control";
import { DebouncedSearchInput } from "@/components/debounced-search-input";
import { ChipGroup } from "@/components/ui/chip-group";

import type { LoanHistoryAdvancedState } from "../../model/loan-history-query";
import type { LoanHistoryQuickFilterKey } from "../../model/loan-history-quick-filters";

import {
  LOAN_HISTORY_RESULT_DEFAULT,
  LOAN_HISTORY_SORT_DEFAULT,
  LOAN_HISTORY_SORT_VALUES,
} from "../../model/loan-history-query";
import { LOAN_HISTORY_QUICK_FILTER_KEYS } from "../../model/loan-history-quick-filters";
import { useLoanHistoryFilterChips } from "../../model/use-loan-history-filter-chips";
import { LoanHistoryAdvancedFilters } from "./loan-history-advanced-filters";

type LoanHistoryResultFilterCounts = {
  counts?: LoanHistoryResultCounts;
  isPending: boolean;
};

type LoanHistoryResults = {
  counts: CollectionResultCounts;
  hasCriteria: boolean;
  status: CollectionResultsStatusKind;
};

type LoanHistoryToolbarProps = {
  advanced: LoanHistoryAdvancedState;
  advancedCount: number;
  focusFallbackRef: RefObject<Nullable<HTMLElement>>;
  onApplyAdvanced: (draft: LoanHistoryAdvancedState) => void;
  onClearAll: () => void;
  onClearSearch: () => void;
  onResultChange: (value: LoanHistoryQuickFilterKey) => void;
  onSearch: (value: string) => void;
  onSortChange: (value: LoanHistoryControllerListSort) => void;
  result: LoanHistoryControllerListResult;
  resultCounts: LoanHistoryResultFilterCounts;
  results: LoanHistoryResults;
  searchInputRef: RefObject<Nullable<HTMLInputElement>>;
  searchResetKey: number;
  searchValue: string;
  sort: LoanHistoryControllerListSort;
};

const LOAN_HISTORY_SORT_GROUP = {
  duration_desc: "duration",
  loan_date_desc: "loan",
  person_asc: "person",
  returned_asc: "returned",
  returned_desc: "returned",
  title_asc: "book",
} as const satisfies Record<LoanHistoryControllerListSort, string>;

export function LoanHistoryToolbar({
  advanced,
  advancedCount,
  focusFallbackRef,
  onApplyAdvanced,
  onClearAll,
  onClearSearch,
  onResultChange,
  onSearch,
  onSortChange,
  result,
  resultCounts,
  results,
  searchInputRef,
  searchResetKey,
  searchValue,
  sort,
}: LoanHistoryToolbarProps) {
  const t = useTranslations("loans.history.toolbar");
  const tCommonFilters = useTranslations("common.filters");
  const tQuickFilters = useTranslations("loans.history.quickFilters");
  const tResults = useTranslations("loans.history.results");
  const tSort = useTranslations("loans.history.sort.mobile");
  const sortDirection = advanced.type ?? "all";
  const tSortOptions = useTranslations(`loans.history.sort.options.${sortDirection}`);

  const activeFilterChips = useLoanHistoryFilterChips({ onApplyAdvanced, state: advanced });

  const sortOptions: CollectionSortOption<LoanHistoryControllerListSort>[] =
    LOAN_HISTORY_SORT_VALUES.map((value) => ({
      groupKey: LOAN_HISTORY_SORT_GROUP[value],
      groupLabel: tSort(`groups.${LOAN_HISTORY_SORT_GROUP[value]}`),
      label: tSortOptions(value),
      triggerLabel: tSort(`trigger.${value}`),
      value,
    }));

  const resultOptions = LOAN_HISTORY_QUICK_FILTER_KEYS.map((key) => ({
    count: resultCounts.counts?.[key],
    label: tQuickFilters(key),
    value: key,
  }));

  const hasChiplessSearchAndResult =
    activeFilterChips.length === 0 &&
    searchValue.trim() !== "" &&
    result !== LOAN_HISTORY_RESULT_DEFAULT;

  function clearAllFromResults() {
    onClearAll();
    searchInputRef.current?.focus();
  }

  return (
    <CollectionToolbar
      activeFilters={<ActiveFilters chips={activeFilterChips} onClearAll={onClearAll} />}
      filters={
        <LoanHistoryAdvancedFilters
          activeCount={advancedCount}
          onApply={onApplyAdvanced}
          state={advanced}
        />
      }
      focusFallbackRef={focusFallbackRef}
      quickFilters={
        <QuickFiltersRow>
          <ChipGroup
            countsPending={resultCounts.isPending}
            label={tQuickFilters("label")}
            mode="single"
            onValueChange={(next) => {
              const match = LOAN_HISTORY_QUICK_FILTER_KEYS.find((key) => key === next);
              if (match !== undefined) onResultChange(match);
            }}
            options={resultOptions}
            size="sm"
            value={result}
          />
        </QuickFiltersRow>
      }
      results={
        <CollectionResultsStatus
          action={
            hasChiplessSearchAndResult ? (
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
          status={results.status}
        />
      }
      search={
        <DebouncedSearchInput
          inputRef={searchInputRef}
          label={t("searchLabel")}
          onClear={onClearSearch}
          onSearch={onSearch}
          placeholder={t("searchPlaceholder")}
          resetKey={searchResetKey}
          size="collection"
          value={searchValue}
        />
      }
      sort={
        <ResponsiveSortControl
          defaultValue={LOAN_HISTORY_SORT_DEFAULT}
          onChange={onSortChange}
          options={sortOptions}
          value={sort}
        />
      }
      variant="full"
    />
  );
}
