"use client";

import { RelationshipBookStateStatusSchema } from "@app/shared";
import { useTranslations } from "next-intl";
import { useId } from "react";

import { FilterSection } from "@/components/filters/filter-section";
import { FilterSheet } from "@/components/filters/filter-sheet";
import { ChipGroup } from "@/components/ui/chip-group";
import { useFilterDraft } from "@/hooks/use-filter-draft";
import { areFilterValuesEqual } from "@/lib/filters/filter-equality";

import type { RelationshipAdvancedFilters } from "../model/relationship-list-query";

import {
  countRelationshipPanelFilters,
  RELATIONSHIP_LIST_RESET,
} from "../model/relationship-list-query";
import { useRelationshipLabels } from "../model/use-relationship-labels";
import { RelationshipCanonicalField, RelationshipTypeField } from "./relationship-filter-fields";

type RelationshipFiltersProps = {
  onApply: (filters: RelationshipAdvancedFilters) => void;
  values: RelationshipAdvancedFilters;
};

export function RelationshipFilters({ onApply, values }: RelationshipFiltersProps) {
  const t = useTranslations("relationships.filters");
  const labels = useRelationshipLabels();
  const typesTitleId = useId();
  const filterDraft = useFilterDraft<RelationshipAdvancedFilters>({
    committed: values,
    defaults: RELATIONSHIP_LIST_RESET.advanced,
    isEqual: areFilterValuesEqual,
    onApply,
  });
  const { draft, patchDraft } = filterDraft;

  return (
    <FilterSheet
      activeCount={countRelationshipPanelFilters(values)}
      canApply={filterDraft.canApply}
      canReset={filterDraft.canReset}
      description={t("description")}
      onApply={filterDraft.applyDraft}
      onOpenChange={filterDraft.changeOpen}
      onReset={filterDraft.resetDraft}
      open={filterDraft.open}
    >
      <FilterSection title={t("statuses")}>
        <ChipGroup
          label={t("statuses")}
          mode="multi"
          onValueChange={(next) =>
            patchDraft({
              relStatus: RelationshipBookStateStatusSchema.options.filter((status) =>
                next.includes(status),
              ),
            })
          }
          options={RelationshipBookStateStatusSchema.options.map((status) => ({
            label: labels.status(status),
            value: status,
          }))}
          size="sm"
          value={draft.relStatus}
        />
      </FilterSection>

      <FilterSection title={t("types.label")} titleId={typesTitleId}>
        <RelationshipTypeField draft={draft} labelledBy={typesTitleId} onChange={patchDraft} />
      </FilterSection>

      <FilterSection title={t("canonical.label")}>
        <RelationshipCanonicalField draft={draft} onChange={patchDraft} />
      </FilterSection>
    </FilterSheet>
  );
}
