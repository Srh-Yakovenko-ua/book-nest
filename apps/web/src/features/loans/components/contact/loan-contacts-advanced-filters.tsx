"use client";

import type { LoanContactCounts } from "@app/shared";

import { useTranslations } from "next-intl";

import { FilterSection } from "@/components/filters/filter-section";
import { FilterSheet } from "@/components/filters/filter-sheet";
import { ChipGroup } from "@/components/ui/chip-group";
import { useFilterDraft } from "@/hooks/use-filter-draft";
import { areFilterValuesEqual } from "@/lib/filters/filter-equality";

import type { UseLoanContactsQueryResult } from "../../model/use-loan-contacts-query";

import {
  LOAN_CONTACTS_STATUS_DEFAULT,
  LOAN_CONTACTS_STATUS_VALUES,
} from "../../model/loan-contacts-query";

type LoanContactsAdvancedFiltersProps = {
  activeCount: number;
  counts?: LoanContactCounts;
  countsPending?: boolean;
  setState: UseLoanContactsQueryResult["setState"];
  status: UseLoanContactsQueryResult["status"];
};

type LoanContactsFilterValues = {
  status: UseLoanContactsQueryResult["status"];
};

export function LoanContactsAdvancedFilters({
  activeCount,
  counts,
  countsPending,
  setState,
  status,
}: LoanContactsAdvancedFiltersProps) {
  const t = useTranslations("loans.contactsPage.filters");
  const filterDraft = useFilterDraft<LoanContactsFilterValues>({
    committed: { status },
    defaults: { status: LOAN_CONTACTS_STATUS_DEFAULT },
    isEqual: areFilterValuesEqual,
    onApply: ({ status: nextStatus }) =>
      void setState({ status: nextStatus === LOAN_CONTACTS_STATUS_DEFAULT ? null : nextStatus }),
  });
  const { draft, patchDraft } = filterDraft;

  return (
    <FilterSheet
      activeCount={activeCount}
      canApply={filterDraft.canApply}
      canReset={filterDraft.canReset}
      description={t("description")}
      onApply={filterDraft.applyDraft}
      onOpenChange={filterDraft.changeOpen}
      onReset={filterDraft.resetDraft}
      open={filterDraft.open}
    >
      <FilterSection description={t("statusHint")} title={t("sections.status")}>
        <ChipGroup
          countsPending={countsPending}
          label={t("sections.status")}
          mode="single"
          onValueChange={(next) => {
            const match = LOAN_CONTACTS_STATUS_VALUES.find((value) => value === next);
            if (match !== undefined) patchDraft({ status: match });
          }}
          options={LOAN_CONTACTS_STATUS_VALUES.map((value) => ({
            count: counts?.[value],
            label: t(`statusOptions.${value}`),
            value,
          }))}
          size="sm"
          value={draft.status}
        />
      </FilterSection>
    </FilterSheet>
  );
}
