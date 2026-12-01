import type { FamilyTreeLineageKind } from "@app/shared";

import type { TreePairSemantics, TreePairStyle } from "./graph-tree-pairs";

export const GRAPH_TREE_LEGEND_ORDER = [
  "biological",
  "adoptive",
  "step",
  "marriages",
  "exUnions",
  "siblings",
  "guardians",
  "distant",
  "conflict",
] as const satisfies readonly (Exclude<TreePairStyle, "lineage"> | FamilyTreeLineageKind)[];

export type TreeLegendKey = (typeof GRAPH_TREE_LEGEND_ORDER)[number];

export function toGraphTreeLegendKeys(pairs: Iterable<TreePairSemantics>): TreeLegendKey[] {
  const drawn = new Set(Array.from(pairs, toTreeLegendKey));
  return GRAPH_TREE_LEGEND_ORDER.filter((key) => drawn.has(key));
}

function toTreeLegendKey(pair: TreePairSemantics): TreeLegendKey {
  if (pair.style === "lineage") return pair.lineage?.kind ?? "biological";
  return pair.style;
}
