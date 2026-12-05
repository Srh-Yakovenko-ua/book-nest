"use client";

import { BookCharacterImportanceSchema } from "@app/shared";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";

import { Multiselect } from "@/components/ui/multiselect";

import type { NetworkGroupFilterOption } from "../../model/workspace/graph-network-filters";
import type { GraphNetworkFilterValues } from "../../model/workspace/graph-workspace-params";

import {
  countGraphNetworkFilters,
  GRAPH_WORKSPACE_RESET,
} from "../../model/workspace/graph-workspace-params";
import { GraphFiltersBody } from "./graph-filters-body";
import { GraphFiltersSheet } from "./graph-filters-sheet";

export type GraphNetworkFiltersPanelProps = {
  groups: readonly NetworkGroupFilterOption[];
  onChange: (filters: GraphNetworkFilterValues) => void;
  onOpenChange: (open: boolean) => void;
  onReset: () => void;
  triggerId: string;
  values: GraphNetworkFilterValues;
};

export function GraphNetworkFiltersPanel({
  groups,
  onChange,
  onOpenChange,
  onReset,
  triggerId,
  values,
}: GraphNetworkFiltersPanelProps) {
  const t = useTranslations("relationships.workspace");
  const tFilters = useTranslations("relationships.workspace.networkControls.filters");
  const tRoles = useTranslations("characters.importance");
  const ids = { groups: useId(), groupsHint: useId(), roles: useId(), rolesHint: useId() };
  const [draft, setDraft] = useState<GraphNetworkFilterValues>(
    GRAPH_WORKSPACE_RESET.networkFilters,
  );
  const filterCount = countGraphNetworkFilters(values);
  const hasNoFilters = filterCount === 0 && countGraphNetworkFilters(draft) === 0;

  return (
    <GraphFiltersSheet
      count={filterCount}
      description={
        <>
          <span className="block">{tFilters("lead")}</span>
          <span className="block">{tFilters("empty")}</span>
        </>
      }
      onApply={() => onChange(draft)}
      onOpenChange={(open) => {
        if (open) setDraft(values);
        onOpenChange(open);
      }}
      reset={{
        disabled: hasNoFilters,
        label: t("filters.reset"),
        onReset: () => {
          onReset();
          setDraft(GRAPH_WORKSPACE_RESET.networkFilters);
        },
      }}
      triggerId={triggerId}
    >
      <div className="flex flex-col gap-6">
        <div aria-labelledby={ids.groups} className="flex flex-col gap-3" role="group">
          <div className="flex flex-col gap-1">
            <h3 className="text-sm font-medium" id={ids.groups}>
              {tFilters("groups.label")}
            </h3>
            <p className="text-xs text-muted-foreground" id={ids.groupsHint}>
              {tFilters("groups.hint")}
            </p>
          </div>
          <Multiselect
            aria-describedby={ids.groupsHint}
            aria-labelledby={ids.groups}
            emptyText={tFilters("groups.empty")}
            onValueChange={(next) => setDraft((current) => ({ ...current, networkGroups: next }))}
            options={groups.map((group) => ({ label: group.label, value: group.key }))}
            placeholder={tFilters("groups.placeholder")}
            searchPlaceholder={tFilters("groups.search")}
            value={draft.networkGroups}
          />
        </div>
        <div aria-labelledby={ids.roles} className="flex flex-col gap-3" role="group">
          <div className="flex flex-col gap-1">
            <h3 className="text-sm font-medium" id={ids.roles}>
              {tFilters("roles.label")}
            </h3>
            <p className="text-xs text-muted-foreground" id={ids.rolesHint}>
              {tFilters("roles.hint")}
            </p>
          </div>
          <Multiselect
            aria-describedby={ids.rolesHint}
            aria-labelledby={ids.roles}
            emptyText={tFilters("roles.empty")}
            onValueChange={(next) =>
              setDraft((current) => ({
                ...current,
                networkRoles: BookCharacterImportanceSchema.options.filter((role) =>
                  next.includes(role),
                ),
              }))
            }
            options={BookCharacterImportanceSchema.options.map((role) => ({
              label: tRoles(role),
              value: role,
            }))}
            placeholder={tFilters("roles.placeholder")}
            searchPlaceholder={tFilters("roles.search")}
            value={draft.networkRoles}
          />
        </div>
        <GraphFiltersBody
          categories={draft.categories}
          onChange={(relationships) => setDraft((current) => ({ ...current, ...relationships }))}
          types={draft.types}
          typesHint={tFilters("typesHint")}
        />
      </div>
    </GraphFiltersSheet>
  );
}
