"use client";

import { useTranslations } from "next-intl";

import type { NetworkGroupFilterOption } from "../../model/workspace/graph-network-filters";
import type { GraphNetworkFilterValues } from "../../model/workspace/graph-workspace-params";
import type { GraphActiveFilterChip } from "./graph-active-filters";

import { GraphRelationshipActiveFilters } from "./graph-relationship-active-filters";

type GraphNetworkActiveFiltersProps = {
  filtersTriggerId: string;
  groups: readonly NetworkGroupFilterOption[];
  onChange: (filters: GraphNetworkFilterValues) => void;
  onReset: () => void;
  values: GraphNetworkFilterValues;
};

export function GraphNetworkActiveFilters({
  filtersTriggerId,
  groups,
  onChange,
  onReset,
  values,
}: GraphNetworkActiveFiltersProps) {
  const tRoles = useTranslations("characters.importance");
  const tCluster = useTranslations("relationships.workspace.cluster");
  const labelByKey = new Map(groups.map((group) => [group.key, group.label] as const));
  const networkChips: GraphActiveFilterChip[] = [
    ...values.networkGroups.map((key) => ({
      key: `group:${key}`,
      label: labelByKey.get(key) ?? tCluster("groupHidden"),
      onRemove: () =>
        onChange({
          ...values,
          networkGroups: values.networkGroups.filter((entry) => entry !== key),
        }),
    })),
    ...values.networkRoles.map((role) => ({
      key: `role:${role}`,
      label: tRoles(role),
      onRemove: () =>
        onChange({
          ...values,
          networkRoles: values.networkRoles.filter((entry) => entry !== role),
        }),
    })),
  ];

  return (
    <GraphRelationshipActiveFilters
      categories={values.categories}
      extraChips={networkChips}
      filtersTriggerId={filtersTriggerId}
      onChange={(relationships) => onChange({ ...values, ...relationships })}
      onReset={onReset}
      types={values.types}
    />
  );
}
