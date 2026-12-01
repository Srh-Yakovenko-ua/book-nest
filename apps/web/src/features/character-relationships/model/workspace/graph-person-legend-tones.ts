import { RelationshipCategorySchema } from "@app/shared";

import type { GraphPairTone } from "./graph-person-semantics";
import type { GraphPairStroke } from "./graph-person-strokes";

export const GRAPH_PERSON_LEGEND_ORDER: readonly GraphPairTone[] = [
  ...RelationshipCategorySchema.options,
  "mixed",
  "masked",
];

export function toGraphPersonLegendTones(
  strokes: Iterable<readonly GraphPairStroke[]>,
): GraphPairTone[] {
  const drawn = new Set(Array.from(strokes).flatMap((pair) => pair.map(({ tone }) => tone)));
  return GRAPH_PERSON_LEGEND_ORDER.filter((tone) => drawn.has(tone));
}
