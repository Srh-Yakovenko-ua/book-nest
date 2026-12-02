"use client";

import type { ReactNode } from "react";

import { useTranslations } from "next-intl";
import { useState } from "react";

import type { GraphFilters } from "./graph-filters-body";
import type { GraphFiltersTriggerSize } from "./graph-filters-sheet";

import { countGraphWorkspaceFilters } from "../../model/workspace/graph-workspace-params";
import { GraphFiltersBody } from "./graph-filters-body";
import { GraphFiltersSheet } from "./graph-filters-sheet";

export type GraphPersonFiltersPanelProps = GraphFilters & {
  description?: ReactNode;
  onChange: (filters: GraphFilters) => void;
  onOpenChange?: (open: boolean) => void;
  onReset: () => void;
  triggerId: string;
  triggerSize?: GraphFiltersTriggerSize;
  typesHint?: string;
};

const EMPTY_FILTERS: GraphFilters = { categories: [], types: [] };

export function GraphPersonFiltersPanel({
  categories,
  description,
  onChange,
  onOpenChange,
  onReset,
  triggerId,
  triggerSize,
  types,
  typesHint,
}: GraphPersonFiltersPanelProps) {
  const t = useTranslations("relationships.workspace");
  const [draft, setDraft] = useState<GraphFilters>(EMPTY_FILTERS);
  const filterCount = countGraphWorkspaceFilters({ categories, types });
  const hasNoFilters = filterCount === 0 && countGraphWorkspaceFilters(draft) === 0;

  return (
    <GraphFiltersSheet
      count={filterCount}
      description={description ?? t("help.filters")}
      onApply={() => onChange(draft)}
      onOpenChange={(open) => {
        if (open) setDraft({ categories, types });
        onOpenChange?.(open);
      }}
      reset={{
        disabled: hasNoFilters,
        label: t("filters.reset"),
        onReset: () => {
          onReset();
          setDraft(EMPTY_FILTERS);
        },
      }}
      triggerId={triggerId}
      triggerSize={triggerSize}
    >
      <GraphFiltersBody
        categories={draft.categories}
        onChange={setDraft}
        types={draft.types}
        typesHint={typesHint ?? t("filters.panel.explanation")}
      />
    </GraphFiltersSheet>
  );
}
