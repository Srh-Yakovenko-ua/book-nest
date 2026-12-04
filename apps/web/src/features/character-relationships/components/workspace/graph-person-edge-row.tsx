"use client";

import type { CharacterGraphEdgeView, CharacterGraphNodeView } from "@app/shared";

import { cn } from "@/lib/utils";

import type { GraphPairEdgeSummaryIds } from "./graph-pair-edge-summary";

import { toRelationshipPairEdge } from "../../model/relationship-pair-presentation";
import { useRelationshipPairLabel } from "../../model/use-relationship-pair-label";
import { GraphPairEdgeSummary } from "./graph-pair-edge-summary";
import { GRAPH_PERSON_TONES } from "./graph-person-tones";

type GraphPersonEdgeRowProps = {
  edge: CharacterGraphEdgeView;
  first: CharacterGraphNodeView;
  ids: GraphPairEdgeSummaryIds;
  second: CharacterGraphNodeView;
};

export function GraphPersonEdgeRow({ edge, first, ids, second }: GraphPersonEdgeRowProps) {
  const toPairLabel = useRelationshipPairLabel();
  const label = toPairLabel({ edge: toRelationshipPairEdge(edge), first, second });
  const tone = GRAPH_PERSON_TONES[label.tone];

  return (
    <GraphPairEdgeSummary
      caption={label.category}
      edge={edge}
      icon={tone.icon}
      ids={ids}
      title={label.title}
      toneClassName={cn(tone.chip, tone.iconColor)}
    />
  );
}
