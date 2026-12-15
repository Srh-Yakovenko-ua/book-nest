"use client";

import type { LoanContactCounts } from "@app/shared";

import { useTranslations } from "next-intl";

import { ActiveFilters } from "@/components/catalog/active-filters";
import { DebouncedSearchInput } from "@/components/debounced-search-input";

import type { UseLoanContactsQueryResult } from "../../model/use-loan-contacts-query";

import { useLoanContactsFilterChips } from "../../model/use-loan-contacts-filter-chips";
import { LoanContactsAdvancedFilters } from "./loan-contacts-advanced-filters";

type LoanContactsToolbarProps = {
  counts?: LoanContactCounts;
  countsPending?: boolean;
  query: UseLoanContactsQueryResult;
};

export function LoanContactsToolbar({ counts, countsPending, query }: LoanContactsToolbarProps) {
  const t = useTranslations("loans.contactsPage.toolbar");
  const chips = useLoanContactsFilterChips({ setState: query.setState, state: query.state });

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2 sm:gap-3">
        <div className="min-w-0 flex-1">
          <DebouncedSearchInput
            clearLabel={t("searchClear")}
            label={t("searchLabel")}
            onClear={() => query.setSearch("")}
            onSearch={query.setSearch}
            placeholder={t("searchPlaceholder")}
            value={query.state.q}
          />
        </div>

        <LoanContactsAdvancedFilters
          activeCount={query.activeFilterCount}
          counts={counts}
          countsPending={countsPending}
          setState={query.setState}
          status={query.status}
        />
      </div>

      <ActiveFilters chips={chips} onClearAll={query.clearQuery} />
    </div>
  );
}
