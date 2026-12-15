"use client";

import type { LoanDirection, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";

import { FilterSection } from "@/components/filters/filter-section";
import { FilterSheet } from "@/components/filters/filter-sheet";
import { ChipGroup } from "@/components/ui/chip-group";
import { useFilterDraft } from "@/hooks/use-filter-draft";
import { areFilterValuesEqual } from "@/lib/filters/filter-equality";
import { LoansControllerListReminder } from "@/shared/api/generated/model";

import type { LoansAdvancedState } from "../model/loans-query";

import {
  isLoansAdvancedFilterValid,
  LOANS_ADVANCED_EMPTY,
  loansAdvancedValuesOf,
} from "../model/loans-query";
import { LoanContactFilterField } from "./filters/contact-filter-fields";
import { LoanDayRangeFilterField } from "./filters/date-filter-fields";

type LoansAdvancedFiltersProps = {
  activeCount: number;
  contactName: Nullable<string>;
  direction: LoanDirection;
  onApply: (draft: LoansAdvancedState) => void;
  state: LoansAdvancedState;
};

const NOTE_OPTIONS = ["any", "with", "without"] as const;

const REMINDER_OPTIONS = [
  "any",
  LoansControllerListReminder.on,
  LoansControllerListReminder.off,
] as const;

export function LoansAdvancedFilters({
  activeCount,
  contactName,
  direction,
  onApply,
  state,
}: LoansAdvancedFiltersProps) {
  const t = useTranslations("loans.advancedFilters");
  const filterDraft = useFilterDraft({
    committed: loansAdvancedValuesOf(state),
    defaults: LOANS_ADVANCED_EMPTY,
    isEqual: areFilterValuesEqual,
    onApply,
    validate: isLoansAdvancedFilterValid,
  });
  const { draft, patchDraft } = filterDraft;
  const noteValue = draft.hasNote === null ? "any" : draft.hasNote ? "with" : "without";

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
      <LoanContactFilterField
        appliedContact={{ contactId: state.contactId, name: contactName }}
        direction={direction}
        id="loans-filter-contact"
        label={t(`sections.person.${direction}`)}
        onChange={(contactId) => patchDraft({ contactId })}
        placeholder={t("person.placeholder")}
        value={draft.contactId}
      />

      <LoanDayRangeFilterField
        id="loans-filter-loan"
        label={t(`sections.loanDate.${direction}`)}
        onChange={({ from, to }) => patchDraft({ loanFrom: from, loanTo: to })}
        value={{ from: draft.loanFrom, to: draft.loanTo }}
      />

      <LoanDayRangeFilterField
        allowFuture
        description={t("dueDate.hint")}
        id="loans-filter-due"
        label={t("sections.dueDate")}
        onChange={({ from, to }) => patchDraft({ dueFrom: from, dueTo: to })}
        value={{ from: draft.dueFrom, to: draft.dueTo }}
      />

      <FilterSection title={t("sections.reminder")}>
        <ChipGroup
          label={t("sections.reminder")}
          mode="single"
          onValueChange={(next) => {
            const match = REMINDER_OPTIONS.find((option) => option === next);
            if (match !== undefined) patchDraft({ reminder: match === "any" ? null : match });
          }}
          options={REMINDER_OPTIONS.map((value) => ({
            label: t(`reminderOptions.${value}`),
            value,
          }))}
          size="sm"
          value={draft.reminder ?? "any"}
        />
      </FilterSection>

      <FilterSection title={t("sections.note")}>
        <ChipGroup
          label={t("sections.note")}
          mode="single"
          onValueChange={(next) => {
            const match = NOTE_OPTIONS.find((option) => option === next);
            if (match !== undefined) patchDraft({ hasNote: toHasNote(match) });
          }}
          options={NOTE_OPTIONS.map((value) => ({ label: t(`noteOptions.${value}`), value }))}
          size="sm"
          value={noteValue}
        />
      </FilterSection>
    </FilterSheet>
  );
}

function toHasNote(value: (typeof NOTE_OPTIONS)[number]): Nullable<boolean> {
  return value === "any" ? null : value === "with";
}
