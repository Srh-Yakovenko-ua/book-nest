"use client";

import { useTranslations } from "next-intl";

import { FilterSheet } from "@/components/filters/filter-sheet";
import { useFilterDraft } from "@/hooks/use-filter-draft";
import { countActiveDimensions } from "@/lib/filters/count-active-dimensions";
import { areFilterValuesEqual } from "@/lib/filters/filter-equality";

import type { GraphRelationshipFilterValues } from "../../model/workspace/graph-workspace-params";

import { GRAPH_FILTER_PANELS } from "../../model/workspace/graph-filter-panels";
import { GraphFiltersBody } from "./graph-filters-body";

type GraphPersonFiltersPanelProps = GraphRelationshipFilterValues & {
  onChange: (filters: GraphRelationshipFilterValues) => void;
  triggerId: string;
};

export function GraphPersonFiltersPanel({
  categories,
  onChange,
  triggerId,
  types,
}: GraphPersonFiltersPanelProps) {
  const t = useTranslations("relationships.workspace");
  const committed = { categories, types };
  const { defaults, dimensions } = GRAPH_FILTER_PANELS.person;
  const filterDraft = useFilterDraft<GraphRelationshipFilterValues>({
    committed,
    defaults,
    isEqual: areFilterValuesEqual,
    onApply: onChange,
  });

  return (
    <FilterSheet
      activeCount={countActiveDimensions(committed, defaults, dimensions)}
      canApply={filterDraft.canApply}
      canReset={filterDraft.canReset}
      description={t("help.filters")}
      onApply={filterDraft.applyDraft}
      onOpenChange={filterDraft.changeOpen}
      onReset={filterDraft.resetDraft}
      open={filterDraft.open}
      triggerId={triggerId}
    >
      <GraphFiltersBody
        categories={filterDraft.draft.categories}
        onChange={filterDraft.patchDraft}
        types={filterDraft.draft.types}
        typesHint={t("filters.panel.explanation")}
      />
    </FilterSheet>
  );
}
