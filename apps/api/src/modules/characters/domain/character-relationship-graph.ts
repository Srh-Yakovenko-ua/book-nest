import type {
  Nullable,
  RelationshipDirectionality,
  RelationshipRuleFinding,
  RelationshipType,
} from "@app/shared";

import { getLineageAncestryRole, RelationshipTypeSchema } from "@app/shared";

export type CanonicalEndpoints = {
  sourceCharacterId: string;
  sourceLabel: Nullable<string>;
  targetCharacterId: string;
  targetLabel: Nullable<string>;
};

export type RelationshipEdgeEndpoints = {
  sourceCharacterId: string;
  targetCharacterId: string;
  type: RelationshipType;
};

export function buildLineageLockKey(userId: string): string {
  return `crel-lineage:${userId}`;
}

export function buildRelationshipLockKey({
  directionality,
  normalizedCustomType,
  sourceCharacterId,
  targetCharacterId,
  type,
  userId,
}: {
  directionality: RelationshipDirectionality;
  normalizedCustomType: Nullable<string>;
  sourceCharacterId: string;
  targetCharacterId: string;
  type: RelationshipType;
  userId: string;
}): string {
  const prefix = directionality === "directed" ? "d" : "s";
  const suffix = type === "custom" ? `custom:${normalizedCustomType ?? ""}` : type;
  return `crel:${userId}:${prefix}:${sourceCharacterId}:${targetCharacterId}:${suffix}`;
}

export function buildRelationshipPairLockKey({
  firstCharacterId,
  secondCharacterId,
  userId,
}: {
  firstCharacterId: string;
  secondCharacterId: string;
  userId: string;
}): string {
  const [lowerId, higherId] =
    firstCharacterId <= secondCharacterId
      ? [firstCharacterId, secondCharacterId]
      : [secondCharacterId, firstCharacterId];
  return `crel-pair:${userId}:${lowerId}:${higherId}`;
}

export function canonicalizeRelationshipEndpoints({
  directionality,
  sourceCharacterId,
  sourceLabel,
  targetCharacterId,
  targetLabel,
}: {
  directionality: RelationshipDirectionality;
  sourceCharacterId: string;
  sourceLabel: Nullable<string>;
  targetCharacterId: string;
  targetLabel: Nullable<string>;
}): CanonicalEndpoints {
  if (directionality === "directed" || sourceCharacterId <= targetCharacterId) {
    return { sourceCharacterId, sourceLabel, targetCharacterId, targetLabel };
  }
  return {
    sourceCharacterId: targetCharacterId,
    sourceLabel: targetLabel,
    targetCharacterId: sourceCharacterId,
    targetLabel: sourceLabel,
  };
}

export function detectLineageCycleFindings({
  candidate,
  existingEdges,
}: {
  candidate: RelationshipEdgeEndpoints;
  existingEdges: RelationshipEdgeEndpoints[];
}): RelationshipRuleFinding[] {
  const candidateLineage = toLineageEdge(candidate);
  if (candidateLineage === null) {
    return [];
  }
  const closesCycle = reachesThroughIntermediate({
    adjacency: buildLineageAdjacency(existingEdges),
    from: candidateLineage.descendantId,
    to: candidateLineage.ancestorId,
  });
  return closesCycle ? [{ relationshipId: null, rule: "lineage_cycle", severity: "warning" }] : [];
}

export function isLineageRelationshipType(type: RelationshipType): boolean {
  return getLineageAncestryRole(type) !== undefined;
}

export function listLineageRelationshipTypes(): RelationshipType[] {
  return RelationshipTypeSchema.options.filter(isLineageRelationshipType);
}

function buildLineageAdjacency(edges: RelationshipEdgeEndpoints[]): Map<string, string[]> {
  const adjacency = new Map<string, string[]>();
  for (const edge of edges) {
    const lineage = toLineageEdge(edge);
    if (lineage === null) {
      continue;
    }
    const descendants = adjacency.get(lineage.ancestorId) ?? [];
    descendants.push(lineage.descendantId);
    adjacency.set(lineage.ancestorId, descendants);
  }
  return adjacency;
}

function reachesThroughIntermediate({
  adjacency,
  from,
  to,
}: {
  adjacency: Map<string, string[]>;
  from: string;
  to: string;
}): boolean {
  const firstSteps = (adjacency.get(from) ?? []).filter((node) => node !== to);
  const visited = new Set<string>([from, ...firstSteps]);
  let frontier = [...new Set(firstSteps)];
  while (frontier.length > 0) {
    const next: string[] = [];
    for (const node of frontier) {
      for (const descendant of adjacency.get(node) ?? []) {
        if (descendant === to) {
          return true;
        }
        if (!visited.has(descendant)) {
          visited.add(descendant);
          next.push(descendant);
        }
      }
    }
    frontier = next;
  }
  return false;
}

function toLineageEdge(
  edge: RelationshipEdgeEndpoints,
): Nullable<{ ancestorId: string; descendantId: string }> {
  const role = getLineageAncestryRole(edge.type);
  if (role === undefined) {
    return null;
  }
  if (role === "ancestor") {
    return { ancestorId: edge.sourceCharacterId, descendantId: edge.targetCharacterId };
  }
  return { ancestorId: edge.targetCharacterId, descendantId: edge.sourceCharacterId };
}
