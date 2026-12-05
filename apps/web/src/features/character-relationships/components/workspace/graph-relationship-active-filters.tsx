"use client";

import type { RelationshipCategory, RelationshipType } from "@app/shared";

import type { GraphActiveFilterChip } from "./graph-active-filters";

import { useRelationshipLabels } from "../../model/use-relationship-labels";
import { GraphActiveFilters } from "./graph-active-filters";

type GraphRelationshipActiveFiltersProps = {
  categories: RelationshipCategory[];
  extraChips?: readonly GraphActiveFilterChip[];
  filtersTriggerId: string;
  onChange: (filters: { categories: RelationshipCategory[]; types: RelationshipType[] }) => void;
  onReset: () => void;
  types: RelationshipType[];
};

export function GraphRelationshipActiveFilters({
  categories,
  extraChips = [],
  filtersTriggerId,
  onChange,
  onReset,
  types,
}: GraphRelationshipActiveFiltersProps) {
  const labels = useRelationshipLabels();
  const chips = [
    ...categories.map((category) => ({
      key: `category:${category}`,
      label: labels.category(category),
      onRemove: () =>
        onChange({ categories: categories.filter((entry) => entry !== category), types }),
    })),
    ...types.map((type) => ({
      key: `type:${type}`,
      label: labels.type(type),
      onRemove: () => onChange({ categories, types: types.filter((entry) => entry !== type) }),
    })),
    ...extraChips,
  ];

  return (
    <GraphActiveFilters chips={chips} filtersTriggerId={filtersTriggerId} onClearAll={onReset} />
  );
}
