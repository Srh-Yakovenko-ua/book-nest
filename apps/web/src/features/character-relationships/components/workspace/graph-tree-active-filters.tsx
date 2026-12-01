"use client";

import { useTranslations } from "next-intl";

import type { TreeOptions } from "../../model/workspace/graph-tree-scene";

import { toTreeFilterChanges } from "../../model/workspace/graph-tree-filter-changes";
import { TREE_SCENE } from "../../model/workspace/graph-tree-scene";
import { GraphActiveFilters } from "./graph-active-filters";

type GraphTreeActiveFiltersProps = {
  filtersTriggerId: string;
  onChange: (options: TreeOptions) => void;
  onReset: () => void;
  options: TreeOptions;
};

export function GraphTreeActiveFilters({
  filtersTriggerId,
  onChange,
  onReset,
  options,
}: GraphTreeActiveFiltersProps) {
  const t = useTranslations("relationships.workspace.treeOptions");
  const chips = toTreeFilterChanges(options).map(({ direction, key }) => ({
    key,
    label: t(`chips.${direction}`, { label: t(key) }),
    onRemove: () => onChange({ ...options, [key]: TREE_SCENE.defaultOptions[key] }),
  }));

  return (
    <GraphActiveFilters chips={chips} filtersTriggerId={filtersTriggerId} onClearAll={onReset} />
  );
}
