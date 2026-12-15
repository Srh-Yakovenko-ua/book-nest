"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { DateRangeField } from "@/components/filters/fields/calendar-range-fields";
import { FilterSection } from "@/components/filters/filter-section";
import { FilterSheet } from "@/components/filters/filter-sheet";
import { ChipGroup } from "@/components/ui/chip-group";
import { useFilterDraft } from "@/hooks/use-filter-draft";
import { areFilterValuesEqual } from "@/lib/filters/filter-equality";

import type {
  LoanHistoryAdvancedState,
  LoanHistoryPeriodPreset,
} from "../../model/loan-history-query";

import {
  isLoanHistoryAdvancedFilterValid,
  LOAN_HISTORY_ADVANCED_EMPTY,
  LOAN_HISTORY_PERIOD_PRESETS,
  LOAN_HISTORY_TYPE_VALUES,
  loanHistoryAdvancedValuesOf,
  loanHistoryPeriodPresets,
  resolveLoanHistoryPeriodPreset,
  toLoanHistoryPeopleParams,
} from "../../model/loan-history-query";
import { LoanHistoryPersonFilterField } from "../filters/contact-filter-fields";
import { LoanDayRangeFilterField } from "../filters/date-filter-fields";

type DirectionOption = "all" | (typeof LOAN_HISTORY_TYPE_VALUES)[number];

type LoanHistoryAdvancedFiltersProps = {
  activeCount: number;
  onApply: (draft: LoanHistoryAdvancedState) => void;
  state: LoanHistoryAdvancedState;
};

const DIRECTION_OPTIONS = [
  "all",
  ...LOAN_HISTORY_TYPE_VALUES,
] as const satisfies readonly DirectionOption[];

export function LoanHistoryAdvancedFilters({
  activeCount,
  onApply,
  state,
}: LoanHistoryAdvancedFiltersProps) {
  const t = useTranslations("loans.history.advancedFilters");
  const tDirection = useTranslations("loans.history.direction");
  const tPeriod = useTranslations("loans.history.period");
  const presets = loanHistoryPeriodPresets(new Date());
  const filterDraft = useFilterDraft({
    committed: loanHistoryAdvancedValuesOf(state),
    defaults: LOAN_HISTORY_ADVANCED_EMPTY,
    isEqual: areFilterValuesEqual,
    onApply,
    validate: isLoanHistoryAdvancedFilterValid,
  });
  const { draft, patchDraft } = filterDraft;
  const [isCustomPeriod, setIsCustomPeriod] = useState(false);
  const returnedPreset: LoanHistoryPeriodPreset = isCustomPeriod
    ? "custom"
    : resolveLoanHistoryPeriodPreset({ from: draft.from, to: draft.to }, presets);

  function changeOpen(next: boolean) {
    setIsCustomPeriod(false);
    filterDraft.changeOpen(next);
  }

  function resetDraft() {
    setIsCustomPeriod(false);
    filterDraft.resetDraft();
  }

  function selectReturnedPreset(next: string) {
    const preset = LOAN_HISTORY_PERIOD_PRESETS.find((candidate) => candidate === next);
    if (preset === undefined) return;

    setIsCustomPeriod(preset === "custom");
    if (preset !== "custom") patchDraft(presets[preset]);
  }

  return (
    <FilterSheet
      activeCount={activeCount}
      canApply={filterDraft.canApply}
      canReset={filterDraft.canReset}
      description={t("description")}
      onApply={filterDraft.applyDraft}
      onOpenChange={changeOpen}
      onReset={resetDraft}
      open={filterDraft.open}
    >
      <FilterSection title={t("sections.direction")}>
        <ChipGroup
          label={t("sections.direction")}
          mode="single"
          onValueChange={(next) => {
            const match = DIRECTION_OPTIONS.find((option) => option === next);
            if (match !== undefined) patchDraft({ type: match === "all" ? null : match });
          }}
          options={DIRECTION_OPTIONS.map((value) => ({ label: tDirection(value), value }))}
          size="sm"
          value={draft.type ?? "all"}
        />
      </FilterSection>

      <LoanHistoryPersonFilterField
        enabled={filterDraft.open && filterDraft.isValid}
        id="loan-history-filter-contact"
        label={t("sections.person")}
        onChange={(contactId) => patchDraft({ contactId })}
        scope={toLoanHistoryPeopleParams(draft)}
        value={draft.contactId}
      />

      <FilterSection title={t("sections.returned")}>
        <ChipGroup
          label={t("sections.returned")}
          mode="single"
          onValueChange={selectReturnedPreset}
          options={LOAN_HISTORY_PERIOD_PRESETS.map((value) => ({
            label: tPeriod(value),
            value,
          }))}
          size="sm"
          value={returnedPreset}
        />
        {returnedPreset === "custom" ? (
          <DateRangeField
            id="loan-history-filter-returned"
            maxLabel={t("range.returnedTo")}
            minLabel={t("range.returnedFrom")}
            onChange={({ from, to }) => patchDraft({ from: from ?? "", to: to ?? "" })}
            value={{ from: draft.from, to: draft.to }}
          />
        ) : null}
      </FilterSection>

      <LoanDayRangeFilterField
        id="loan-history-filter-loan"
        label={t("sections.loanDate")}
        onChange={({ from, to }) => patchDraft({ loanFrom: from, loanTo: to })}
        value={{ from: draft.loanFrom, to: draft.loanTo }}
      />
    </FilterSheet>
  );
}
