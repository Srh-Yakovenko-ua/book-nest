"use client";

import { useTranslations } from "next-intl";

import { FilterSection } from "@/components/filters/filter-section";
import { FilterSheet } from "@/components/filters/filter-sheet";
import { ChipGroup } from "@/components/ui/chip-group";
import { useFilterDraft } from "@/hooks/use-filter-draft";
import { areFilterValuesEqual } from "@/lib/filters/filter-equality";

import type { PublishersAdvancedFilters as PublishersAdvancedFiltersValue } from "../model/publisher-query";

import {
  countActivePublisherAdvancedFilters,
  EMPTY_PUBLISHERS_ADVANCED_FILTERS,
  PUBLISHERS_BOOLEAN_FILTERS,
  PUBLISHERS_GEOGRAPHY_OPTIONS,
  PUBLISHERS_SOURCE_OPTIONS,
} from "../model/publisher-query";

type PublisherAdvancedFiltersProps = {
  filters: PublishersAdvancedFiltersValue;
  onApply: (next: PublishersAdvancedFiltersValue) => void;
};

export function PublisherAdvancedFilters({ filters, onApply }: PublisherAdvancedFiltersProps) {
  const t = useTranslations("publishers.advancedFilters");
  const filterDraft = useFilterDraft({
    committed: filters,
    defaults: EMPTY_PUBLISHERS_ADVANCED_FILTERS,
    isEqual: areFilterValuesEqual,
    onApply,
  });
  const { draft, patchDraft } = filterDraft;

  return (
    <FilterSheet
      activeCount={countActivePublisherAdvancedFilters(filters)}
      canApply={filterDraft.canApply}
      canReset={filterDraft.canReset}
      description={t("description")}
      onApply={filterDraft.applyDraft}
      onOpenChange={filterDraft.changeOpen}
      onReset={filterDraft.resetDraft}
      open={filterDraft.open}
    >
      <FilterSection title={t("geography")}>
        <ChipGroup
          label={t("geography")}
          mode="single"
          onValueChange={(next) => {
            const geography = PUBLISHERS_GEOGRAPHY_OPTIONS.find((value) => value === next);
            if (geography !== undefined) patchDraft({ geography });
          }}
          options={PUBLISHERS_GEOGRAPHY_OPTIONS.map((value) => ({
            label: t(`geographyOptions.${value}`),
            value,
          }))}
          size="sm"
          value={draft.geography}
        />
      </FilterSection>

      <FilterSection title={t("source")}>
        <ChipGroup
          label={t("source")}
          mode="single"
          onValueChange={(next) => {
            const source = PUBLISHERS_SOURCE_OPTIONS.find((value) => value === next);
            if (source !== undefined) patchDraft({ source });
          }}
          options={PUBLISHERS_SOURCE_OPTIONS.map((value) => ({
            label: t(`sourceOptions.${value}`),
            value,
          }))}
          size="sm"
          value={draft.source}
        />
      </FilterSection>

      <FilterSection title={t("books")}>
        <ChipGroup
          label={t("books")}
          mode="multi"
          onValueChange={(next) =>
            patchDraft({
              hasQueue: next.includes("hasQueue"),
              hasRatedBooks: next.includes("hasRatedBooks"),
              hasWantToRead: next.includes("hasWantToRead"),
            })
          }
          options={PUBLISHERS_BOOLEAN_FILTERS.map((key) => ({
            label: t(`booleans.${key}`),
            value: key,
          }))}
          size="sm"
          value={PUBLISHERS_BOOLEAN_FILTERS.filter((key) => draft[key])}
        />
      </FilterSection>
    </FilterSheet>
  );
}
