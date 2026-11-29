import {
  type CharacterGraphEdgeView,
  type CharacterGraphNodeView,
  getInverseRelationshipType,
  isCatalogRelationshipType,
  type RelationshipType,
} from "@app/shared";

export function filterPersonGraphByRole({
  depth,
  edges,
  nodes,
  rootId,
  types,
}: {
  depth: number;
  edges: readonly CharacterGraphEdgeView[];
  nodes: readonly CharacterGraphNodeView[];
  rootId: string;
  types: readonly RelationshipType[];
}): { edges: CharacterGraphEdgeView[]; nodes: CharacterGraphNodeView[] } {
  if (types.length === 0) return { edges: [...edges], nodes: [...nodes] };
  const selected = new Set(types);
  const reachable = collectRoleReachableIds({ depth, edges, rootId, selected });
  return {
    edges: edges.filter(
      (edge) =>
        reachable.has(edge.source) &&
        reachable.has(edge.target) &&
        (passesRoleStep({ edge, fromId: edge.source, selected }) ||
          passesRoleStep({ edge, fromId: edge.target, selected })),
    ),
    nodes: nodes.filter((node) => reachable.has(node.id)),
  };
}

function collectRoleReachableIds({
  depth,
  edges,
  rootId,
  selected,
}: {
  depth: number;
  edges: readonly CharacterGraphEdgeView[];
  rootId: string;
  selected: ReadonlySet<RelationshipType>;
}): ReadonlySet<string> {
  const incidentEdges = toIncidentEdges(edges);
  const reachable = new Set([rootId]);
  let frontier = [rootId];
  for (let hop = 0; hop < depth && frontier.length > 0; hop += 1) {
    const next: string[] = [];
    for (const fromId of frontier) {
      for (const edge of incidentEdges.get(fromId) ?? []) {
        const toId = edge.source === fromId ? edge.target : edge.source;
        if (reachable.has(toId) || !passesRoleStep({ edge, fromId, selected })) continue;
        reachable.add(toId);
        next.push(toId);
      }
    }
    frontier = next;
  }
  return reachable;
}

function passesRoleStep({
  edge,
  fromId,
  selected,
}: {
  edge: CharacterGraphEdgeView;
  fromId: string;
  selected: ReadonlySet<RelationshipType>;
}): boolean {
  const { target, type, typeHidden } = edge;
  if (typeHidden || type === null) return false;
  if (!isCatalogRelationshipType(type)) return selected.has(type);
  const role = fromId === target ? type : getInverseRelationshipType(type);
  return role !== null && selected.has(role);
}

function toIncidentEdges(
  edges: readonly CharacterGraphEdgeView[],
): ReadonlyMap<string, CharacterGraphEdgeView[]> {
  const incident = new Map<string, CharacterGraphEdgeView[]>();
  for (const edge of edges) {
    for (const id of [edge.source, edge.target]) {
      const list = incident.get(id) ?? [];
      list.push(edge);
      incident.set(id, list);
    }
  }
  return incident;
}
