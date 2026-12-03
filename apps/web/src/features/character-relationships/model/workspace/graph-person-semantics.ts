import type {
  CharacterGraphEdgeView,
  Nullable,
  RelationshipCategory,
  RelationshipType,
} from "@app/shared";

import type { GraphConnection, GraphConnectionDirection } from "./graph-connections";

const GRAPH_PERSON_PAIR_LABELS = {
  maxFocusPairs: 8,
} as const;

export type GraphCharacterReach = {
  neighbors: number;
  relationships: number;
};

export type GraphPairEntry = {
  connection: GraphConnection;
  firstId: string;
  involvesRoot: boolean;
  secondId: string;
};

export type GraphPairSemantics = {
  direction: GraphConnectionDirection;
  maskedCount: number;
  relationshipCount: number;
  singleEdge: Nullable<CharacterGraphEdgeView>;
  tone: GraphPairTone;
  visibleTypes: RelationshipType[];
};

export type GraphPairTone = "masked" | "mixed" | RelationshipCategory;

type GraphPairSemanticsInput = {
  connection: GraphConnection;
  edgeById: ReadonlyMap<string, CharacterGraphEdgeView>;
};

export function filterGraphPairEntries({
  entries,
  nameOf,
  query,
}: {
  entries: readonly GraphPairEntry[];
  nameOf: (id: string) => string;
  query: string;
}): GraphPairEntry[] {
  const needle = query.trim().toLocaleLowerCase();
  if (needle === "") return [...entries];
  return entries.filter((entry) =>
    [entry.firstId, entry.secondId].some((id) => nameOf(id).toLocaleLowerCase().includes(needle)),
  );
}

export function isMaskedGraphEdge(edge: CharacterGraphEdgeView): boolean {
  return edge.typeHidden || edge.type === null || edge.category === null;
}

export function toGraphCharacterReach({
  characterId,
  connections,
}: {
  characterId: string;
  connections: readonly GraphConnection[];
}): GraphCharacterReach {
  const neighbors = new Set<string>();
  let relationships = 0;
  for (const connection of connections) {
    const otherId = otherEndOf({ characterId, connection });
    if (otherId === null || otherId === characterId) continue;
    neighbors.add(otherId);
    relationships += connection.edgeIds.length;
  }
  return { neighbors: neighbors.size, relationships };
}

export function toGraphPairEdges({
  connection,
  edgeById,
}: GraphPairSemanticsInput): CharacterGraphEdgeView[] {
  return connection.edgeIds.flatMap((id) => {
    const edge = edgeById.get(id);
    return edge === undefined ? [] : [edge];
  });
}

export function toGraphPairEntries({
  connections,
  nameOf,
  rootId,
}: {
  connections: readonly GraphConnection[];
  nameOf: (id: string) => string;
  rootId: Nullable<string>;
}): GraphPairEntry[] {
  return connections
    .map((connection): GraphPairEntry => {
      const involvesRoot =
        rootId !== null && (connection.sourceId === rootId || connection.targetId === rootId);
      if (involvesRoot) {
        const otherId = connection.sourceId === rootId ? connection.targetId : connection.sourceId;
        return { connection, firstId: rootId, involvesRoot, secondId: otherId };
      }
      const [firstId, secondId] =
        compareNames(nameOf(connection.sourceId), nameOf(connection.targetId)) <= 0
          ? [connection.sourceId, connection.targetId]
          : [connection.targetId, connection.sourceId];
      return { connection, firstId, involvesRoot, secondId };
    })
    .sort(
      (left, right) =>
        Number(right.involvesRoot) - Number(left.involvesRoot) ||
        (left.involvesRoot ? 0 : compareNames(nameOf(left.firstId), nameOf(right.firstId))) ||
        compareNames(nameOf(left.secondId), nameOf(right.secondId)) ||
        left.connection.id.localeCompare(right.connection.id),
    );
}

export function toGraphPairSemantics(input: GraphPairSemanticsInput): GraphPairSemantics {
  const edges = toGraphPairEdges(input);
  const { connection } = input;
  return toSemantics({ connection, edges, tone: toSharedPairTone({ connection, edges }) });
}

export function toGraphPairSemanticsById({
  connections,
  edges,
}: {
  connections: readonly GraphConnection[];
  edges: readonly CharacterGraphEdgeView[];
}): ReadonlyMap<string, GraphPairSemantics> {
  const edgeById = new Map(edges.map((edge) => [edge.id, edge] as const));
  return new Map(
    connections.map(
      (connection) => [connection.id, toPersonPairSemantics({ connection, edgeById })] as const,
    ),
  );
}

export function toGraphPersonLabelPairIds({
  pairIds,
  semantics,
}: {
  pairIds: ReadonlySet<string>;
  semantics: ReadonlyMap<string, GraphPairSemantics>;
}): ReadonlySet<string> {
  if (pairIds.size > GRAPH_PERSON_PAIR_LABELS.maxFocusPairs) return new Set();
  return new Set([...pairIds].filter((id) => semantics.get(id)?.tone !== "masked"));
}

export function toGraphPersonPairTone({
  connection,
  edges,
}: {
  connection: Pick<GraphConnection, "hasMaskedSemantics">;
  edges: readonly CharacterGraphEdgeView[];
}): GraphPairTone {
  const isMasked =
    connection.hasMaskedSemantics || edges.length === 0 || edges.some(isMaskedGraphEdge);
  if (isMasked) return "masked";
  const categories = new Set(edges.map((edge) => edge.category));
  const [category] = categories;
  if (categories.size !== 1 || category === undefined || category === null) return "mixed";
  return category;
}

function compareNames(left: string, right: string): number {
  return left.localeCompare(right, undefined, { sensitivity: "base" });
}

function otherEndOf({
  characterId,
  connection,
}: {
  characterId: string;
  connection: GraphConnection;
}): Nullable<string> {
  if (connection.sourceId === characterId) return connection.targetId;
  if (connection.targetId === characterId) return connection.sourceId;
  return null;
}

function toPersonPairSemantics(input: GraphPairSemanticsInput): GraphPairSemantics {
  const edges = toGraphPairEdges(input);
  const { connection } = input;
  return toSemantics({ connection, edges, tone: toGraphPersonPairTone({ connection, edges }) });
}

function toSemantics({
  connection,
  edges,
  tone,
}: {
  connection: GraphConnection;
  edges: readonly CharacterGraphEdgeView[];
  tone: GraphPairTone;
}): GraphPairSemantics {
  const [first] = edges;
  return {
    direction: connection.direction,
    maskedCount: edges.filter(isMaskedGraphEdge).length,
    relationshipCount: edges.length,
    singleEdge: tone !== "masked" && edges.length === 1 && first !== undefined ? first : null,
    tone,
    visibleTypes: [...new Set(edges.flatMap(toVisibleTypes))],
  };
}

function toSharedPairTone({
  connection,
  edges,
}: {
  connection: Pick<GraphConnection, "direction" | "hasMaskedSemantics">;
  edges: readonly CharacterGraphEdgeView[];
}): GraphPairTone {
  const tone = toGraphPersonPairTone({ connection, edges });
  if (tone === "masked" || tone === "mixed") return tone;
  return edges.length > 1 && connection.direction.kind === "mixed" ? "mixed" : tone;
}

function toVisibleTypes(edge: CharacterGraphEdgeView): RelationshipType[] {
  if (isMaskedGraphEdge(edge) || edge.type === null) return [];
  return [edge.type];
}
