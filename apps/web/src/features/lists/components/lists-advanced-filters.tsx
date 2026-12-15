"use client";

import { useTranslations } from "next-intl";

import { FilterSection } from "@/components/filters/filter-section";
import { FilterSheet } from "@/components/filters/filter-sheet";
import { ChipGroup } from "@/components/ui/chip-group";
import { useFilterDraft } from "@/hooks/use-filter-draft";
import { areFilterValuesEqual } from "@/lib/filters/filter-equality";

import type { ListsQueryState } from "../model/lists-query";
import type { UseListsQueryResult } from "../model/use-lists-query";

import {
  activeListFilterCount,
  LIST_DESCRIPTION_VALUES,
  LIST_FILL_VALUES,
  LIST_SIZE_VALUES,
  LISTS_ADVANCED_FILTER_DEFAULTS,
  listsAdvancedFilterValuesOf,
  toListsAdvancedFilterPatch,
} from "../model/lists-query";

type ListsAdvancedFiltersProps = {
  setState: UseListsQueryResult["setState"];
  state: ListsQueryState;
};

export function ListsAdvancedFilters({ setState, state }: ListsAdvancedFiltersProps) {
  const t = useTranslations("lists.catalog.filters");
  const filterDraft = useFilterDraft({
    committed: listsAdvancedFilterValuesOf(state),
    defaults: LISTS_ADVANCED_FILTER_DEFAULTS,
    isEqual: areFilterValuesEqual,
    onApply: (values) => void setState(toListsAdvancedFilterPatch(values)),
  });
  const { draft, patchDraft } = filterDraft;

  return (
    <FilterSheet
      activeCount={activeListFilterCount(state)}
      canApply={filterDraft.canApply}
      canReset={filterDraft.canReset}
      description={t("description")}
      onApply={filterDraft.applyDraft}
      onOpenChange={filterDraft.changeOpen}
      onReset={filterDraft.resetDraft}
      open={filterDraft.open}
    >
      <FilterSection title={t("sections.fill")}>
        <ChipGroup
          label={t("sections.fill")}
          mode="multi"
          onValueChange={(next) =>
            patchDraft({ fill: LIST_FILL_VALUES.filter((value) => next.includes(value)) })
          }
          options={LIST_FILL_VALUES.map((value) => ({
            label: t(`fillOptions.${value}`),
            value,
          }))}
          size="sm"
          value={draft.fill}
        />
      </FilterSection>

      <FilterSection title={t("sections.description")}>
        <ChipGroup
          label={t("sections.description")}
          mode="multi"
          onValueChange={(next) =>
            patchDraft({
              description: LIST_DESCRIPTION_VALUES.filter((value) => next.includes(value)),
            })
          }
          options={LIST_DESCRIPTION_VALUES.map((value) => ({
            label: t(`descriptionOptions.${value}`),
            value,
          }))}
          size="sm"
          value={draft.description}
        />
      </FilterSection>

      <FilterSection title={t("sections.size")}>
        <ChipGroup
          label={t("sections.size")}
          mode="multi"
          onValueChange={(next) =>
            patchDraft({ size: LIST_SIZE_VALUES.filter((value) => next.includes(value)) })
          }
          options={LIST_SIZE_VALUES.map((value) => ({
            label: t(`sizeOptions.${value}`),
            value,
          }))}
          size="sm"
          value={draft.size}
        />
      </FilterSection>
    </FilterSheet>
  );
}
