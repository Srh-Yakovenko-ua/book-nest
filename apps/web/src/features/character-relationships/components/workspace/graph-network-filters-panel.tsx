"use client";

import { BookCharacterImportanceSchema } from "@app/shared";
import { useTranslations } from "next-intl";
import { useId } from "react";

import { FilterSection } from "@/components/filters/filter-section";
import { FilterSheet } from "@/components/filters/filter-sheet";
import { Multiselect } from "@/components/ui/multiselect";
import { useFilterDraft } from "@/hooks/use-filter-draft";
import { countActiveDimensions } from "@/lib/filters/count-active-dimensions";
import { areFilterValuesEqual } from "@/lib/filters/filter-equality";

import type { NetworkGroupFilterOption } from "../../model/workspace/graph-network-filters";
import type { GraphNetworkFilterValues } from "../../model/workspace/graph-workspace-params";

import { GRAPH_FILTER_PANELS } from "../../model/workspace/graph-filter-panels";
import { GraphFiltersBody } from "./graph-filters-body";

export type GraphNetworkFiltersPanelProps = {
  groups: readonly NetworkGroupFilterOption[];
  onChange: (filters: GraphNetworkFilterValues) => void;
  onOpenChange: (open: boolean) => void;
  triggerId: string;
  values: GraphNetworkFilterValues;
};

export function GraphNetworkFiltersPanel({
  groups,
  onChange,
  onOpenChange,
  triggerId,
  values,
}: GraphNetworkFiltersPanelProps) {
  const tFilters = useTranslations("relationships.workspace.networkControls.filters");
  const tRoles = useTranslations("characters.importance");
  const fieldId = useId();
  const ids = {
    groups: `${fieldId}-groups`,
    groupsHint: `${fieldId}-groups-hint`,
    roles: `${fieldId}-roles`,
    rolesHint: `${fieldId}-roles-hint`,
  };
  const { defaults, dimensions } = GRAPH_FILTER_PANELS.network;
  const filterDraft = useFilterDraft<GraphNetworkFilterValues>({
    committed: values,
    defaults,
    isEqual: areFilterValuesEqual,
    onApply: onChange,
  });
  const { draft, patchDraft } = filterDraft;

  return (
    <FilterSheet
      activeCount={countActiveDimensions(values, defaults, dimensions)}
      canApply={filterDraft.canApply}
      canReset={filterDraft.canReset}
      description={tFilters("lead")}
      onApply={filterDraft.applyDraft}
      onOpenChange={(open) => {
        filterDraft.changeOpen(open);
        onOpenChange(open);
      }}
      onReset={filterDraft.resetDraft}
      open={filterDraft.open}
      triggerId={triggerId}
    >
      <p className="text-xs text-muted-foreground">{tFilters("empty")}</p>
      <FilterSection
        description={tFilters("groups.hint")}
        descriptionId={ids.groupsHint}
        title={tFilters("groups.label")}
        titleId={ids.groups}
      >
        <Multiselect
          aria-describedby={ids.groupsHint}
          aria-labelledby={ids.groups}
          emptyText={tFilters("groups.empty")}
          onValueChange={(next) => patchDraft({ networkGroups: next })}
          options={groups.map((group) => ({ label: group.label, value: group.key }))}
          placeholder={tFilters("groups.placeholder")}
          searchPlaceholder={tFilters("groups.search")}
          value={draft.networkGroups}
        />
      </FilterSection>
      <FilterSection
        description={tFilters("roles.hint")}
        descriptionId={ids.rolesHint}
        title={tFilters("roles.label")}
        titleId={ids.roles}
      >
        <Multiselect
          aria-describedby={ids.rolesHint}
          aria-labelledby={ids.roles}
          emptyText={tFilters("roles.empty")}
          onValueChange={(next) =>
            patchDraft({
              networkRoles: BookCharacterImportanceSchema.options.filter((role) =>
                next.includes(role),
              ),
            })
          }
          options={BookCharacterImportanceSchema.options.map((role) => ({
            label: tRoles(role),
            value: role,
          }))}
          placeholder={tFilters("roles.placeholder")}
          searchPlaceholder={tFilters("roles.search")}
          value={draft.networkRoles}
        />
      </FilterSection>
      <GraphFiltersBody
        categories={draft.categories}
        onChange={patchDraft}
        types={draft.types}
        typesHint={tFilters("typesHint")}
      />
    </FilterSheet>
  );
}
