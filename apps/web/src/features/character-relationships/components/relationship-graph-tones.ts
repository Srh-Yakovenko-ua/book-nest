import type { CharacterGraphClusterView } from "@app/shared";

export type RelationshipGraphTone = (typeof RELATIONSHIP_GRAPH_TONES)[number];

const RELATIONSHIP_GRAPH_TONES = [
  { border: "border-graph-tone-1", swatch: "bg-graph-tone-1" },
  { border: "border-graph-tone-2", swatch: "bg-graph-tone-2" },
  { border: "border-graph-tone-3", swatch: "bg-graph-tone-3" },
  { border: "border-graph-tone-4", swatch: "bg-graph-tone-4" },
  { border: "border-graph-tone-5", swatch: "bg-graph-tone-5" },
] as const;

export function toRelationshipGraphClusterTones(
  clusters: CharacterGraphClusterView[],
): ReadonlyMap<string, RelationshipGraphTone> {
  return new Map(
    clusters.flatMap((cluster, index) => {
      const tone = RELATIONSHIP_GRAPH_TONES[index % RELATIONSHIP_GRAPH_TONES.length];
      return tone === undefined ? [] : [[cluster.id, tone] as const];
    }),
  );
}
