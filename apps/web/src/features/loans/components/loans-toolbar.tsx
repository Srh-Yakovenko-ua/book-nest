"use client";

import type { LoansQuickCounts, Nullable } from "@app/shared";
import type { RefObject } from "react";

import { useTranslations } from "next-intl";

import type { CollectionResultCounts } from "@/components/catalog/collection-results-status";
import type { CollectionSortOption } from "@/components/catalog/responsive-sort-control";
import type { CollectionResultsStatusKind } from "@/lib/collection-results";
import type {
  LoansControllerListFilter,
  LoansControllerListSort,
} from "@/shared/api/generated/model";

import { ActiveFilters, ActiveFiltersClearAll } from "@/components/catalog/active-filters";
import { CollectionResultsStatus } from "@/components/catalog/collection-results-status";
import { CollectionToolbar } from "@/components/catalog/collection-toolbar";
import { QuickFiltersRow } from "@/components/catalog/quick-filters-row";
import { ResponsiveSortControl } from "@/components/catalog/responsive-sort-control";
import { DebouncedSearchInput } from "@/components/debounced-search-input";
import { ChipGroup } from "@/components/ui/chip-group";

import type { LoanDirection } from "../model/loan-pages";
import type { LoansAdvancedState } from "../model/loans-query";
import type { LoansQuickFilterKey } from "../model/loans-quick-filters";

import { LOANS_FILTER_DEFAULT, LOANS_SORT_DEFAULT, LOANS_SORT_VALUES } from "../model/loans-query";
import { LOANS_QUICK_FILTER_KEYS } from "../model/loans-quick-filters";
import { useLoansFilterChips } from "../model/use-loans-filter-chips";
import { LoansAdvancedFilters } from "./loans-advanced-filters";

type LoansQuickFilterCounts = {
  counts?: LoansQuickCounts;
  isPending: boolean;
};

type LoansResults = {
  counts: CollectionResultCounts;
  hasCriteria: boolean;
  status: CollectionResultsStatusKind;
};

type LoansToolbarProps = {
  advanced: LoansAdvancedState;
  advancedCount: number;
  contactName: Nullable<string>;
  direction: LoanDirection;
  filter: LoansControllerListFilter;
  focusFallbackRef: RefObject<Nullable<HTMLElement>>;
  onApplyAdvanced: (draft: LoansAdvancedState) => void;
  onClearAll: () => void;
  onClearSearch: () => void;
  onFilterChange: (value: LoansQuickFilterKey) => void;
  onSearch: (value: string) => void;
  onSortChange: (value: LoansControllerListSort) => void;
  quickCounts: LoansQuickFilterCounts;
  results: LoansResults;
  searchInputRef: RefObject<Nullable<HTMLInputElement>>;
  searchResetKey: number;
  searchValue: string;
  sort: LoansControllerListSort;
};

const LOANS_SORT_GROUP = {
  author: "book",
  loan_date: "date",
  overdue_first: "urgency",
  person: "person",
  return_date: "date",
  title: "book",
} as const satisfies Record<LoansControllerListSort, string>;

export function LoansToolbar({
  advanced,
  advancedCount,
  contactName,
  direction,
  filter,
  focusFallbackRef,
  onApplyAdvanced,
  onClearAll,
  onClearSearch,
  onFilterChange,
  onSearch,
  onSortChange,
  quickCounts,
  results,
  searchInputRef,
  searchResetKey,
  searchValue,
  sort,
}: LoansToolbarProps) {
  const t = useTranslations("loans.toolbar");
  const tCommonFilters = useTranslations("common.filters");
  const tQuickFilters = useTranslations("loans.quickFilters");
  const tResults = useTranslations("loans.results");
  const tSort = useTranslations("loans.sort.mobile");
  const tSortOptions = useTranslations(`loans.sort.${direction}`);

  const activeFilterChips = useLoansFilterChips({
    contactName,
    direction,
    onApplyAdvanced,
    state: advanced,
  });

  const sortOptions: CollectionSortOption<LoansControllerListSort>[] = LOANS_SORT_VALUES.map(
    (value) => ({
      groupKey: LOANS_SORT_GROUP[value],
      groupLabel: tSort(`groups.${LOANS_SORT_GROUP[value]}`),
      label: tSortOptions(value),
      triggerLabel: tSort(`trigger.${direction}.${value}`),
      value,
    }),
  );

  const quickFilterOptions = LOANS_QUICK_FILTER_KEYS.map((key) => ({
    count: quickCounts.counts?.[key],
    label: tQuickFilters(key),
    value: key,
  }));

  const hasChiplessSearchAndQuickFilter =
    activeFilterChips.length === 0 && searchValue.trim() !== "" && filter !== LOANS_FILTER_DEFAULT;

  function clearAllFromResults() {
    onClearAll();
    searchInputRef.current?.focus();
  }

  return (
    <CollectionToolbar
      activeFilters={<ActiveFilters chips={activeFilterChips} onClearAll={onClearAll} />}
      filters={
        <LoansAdvancedFilters
          activeCount={advancedCount}
          contactName={contactName}
          direction={direction}
          onApply={onApplyAdvanced}
          state={advanced}
        />
      }
      focusFallbackRef={focusFallbackRef}
      quickFilters={
        <QuickFiltersRow>
          <ChipGroup
            countsPending={quickCounts.isPending}
            label={tQuickFilters("label")}
            mode="single"
            onValueChange={(next) => {
              const match = LOANS_QUICK_FILTER_KEYS.find((key) => key === next);
              if (match !== undefined) onFilterChange(match);
            }}
            options={quickFilterOptions}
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
          status={results.status}
        />
      }
      search={
        <DebouncedSearchInput
          inputRef={searchInputRef}
          label={t(`searchLabel.${direction}`)}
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
          defaultValue={LOANS_SORT_DEFAULT}
          onChange={onSortChange}
          options={sortOptions}
          value={sort}
        />
      }
      variant="full"
    />
  );
}
