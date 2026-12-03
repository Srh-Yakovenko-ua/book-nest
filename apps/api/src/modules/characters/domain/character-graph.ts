import type {
  BookCharacterImportance,
  CharacterGraphClusterBy,
  CharacterGraphClusterView,
  CharacterGraphEdgeView,
  CharacterGraphMode,
  CharacterGraphNodeView,
  CharacterGraphView,
  CharacterRelationshipDiagnosticView,
  MediaView,
  Nullable,
  RelationshipBookStateStatus,
  RelationshipCategory,
  RelationshipDirectionality,
  RelationshipIntensity,
  RelationshipType,
} from "@app/shared";

import {
  BookCharacterImportanceSchema,
  CHARACTER_RELATIONSHIP_ERROR_CODES,
  CharacterEntityKindSchema,
  CharacterGenderSchema,
  CharacterGroupTypeSchema,
  getFamilyAncestryRole,
} from "@app/shared";
import { compareAsc } from "date-fns";
import { createHash } from "node:crypto";

import type { RelationshipBookStateSource } from "./character-relationship.mapper.js";
import type { RelationshipReaderContext } from "./relationship-reader-projection.js";

import { UKRAINIAN_COLLATION } from "../../../core/ukrainian-collation.js";
import { emptyToNull } from "./character-fields.js";
import { isMembershipVisibleInContext } from "./character-group-visibility.js";
import { pickEffectiveBookState } from "./character-relationship.mapper.js";
import { isMaskableSpoiler } from "./maskable-spoiler.js";
import {
  isBookStateDescriptionHidden,
  maskBookStateStatus,
  maskEdgeSemantics,
  maskIntensity,
  projectRelationshipForReader,
} from "./relationship-reader-projection.js";

const GRAPH_VERSION_LENGTH = 16;

const MODE_CATEGORIES: Record<CharacterGraphMode, Nullable<RelationshipCategory[]>> = {
  all: null,
  family: ["family", "romantic"],
};

export type AncestryEdge = {
  ancestorId: string;
  descendantId: string;
};

export type ClusterComputeInput = {
  allowedBookIds: ReadonlySet<string>;
  memberships: GraphMembershipSource[];
  nodes: CharacterGraphNodeView[];
};

export type GraphCapPolicy = "connected" | "legacy";

export type GraphEdgeSource = {
  bookStates: RelationshipBookStateSource[];
  category: string;
  createdAt: Date;
  customType: Nullable<string>;
  directionality: string;
  id: string;
  isCanonical: boolean;
  sourceCharacterId: string;
  sourceLabel: Nullable<string>;
  targetCharacterId: string;
  targetLabel: Nullable<string>;
  type: string;
  updatedAt: Date;
};

export type GraphMembershipGroup = {
  id: string;
  isSpoiler: boolean;
  name: string;
  type: string;
};

export type GraphMembershipSource = {
  bookId: Nullable<string>;
  characterId: string;
  group: GraphMembershipGroup;
  isSpoiler: boolean;
};

export type GraphNodeAppearance = {
  bookId: string;
  createdAt: Date;
  displayName: Nullable<string>;
  displayNameIsSpoiler: boolean;
  importance: string;
  portrait: Nullable<MediaView>;
  portraitIsSpoiler: boolean;
  portraitMediaId: Nullable<string>;
};

export type GraphNodeSource = {
  appearances: GraphNodeAppearance[];
  avatar: Nullable<MediaView>;
  entityKind: string;
  gender: string;
  id: string;
  isFavorite: boolean;
  name: string;
  updatedAt: Date;
};

export type GroupClusterResult = {
  clusterIdByNodeId: Map<string, string>;
  clusters: GroupClusterView[];
};

export type GroupClusterView = Extract<CharacterGraphClusterView, { kind: "group" }>;

export type PreparedEdge = {
  category: Nullable<RelationshipCategory>;
  description: Nullable<string>;
  descriptionHidden: boolean;
  directionality: Nullable<RelationshipDirectionality>;
  id: string;
  intensity: Nullable<RelationshipIntensity>;
  revealed: boolean;
  source: string;
  sourceLabel: Nullable<string>;
  status: Nullable<RelationshipBookStateStatus>;
  target: string;
  targetLabel: Nullable<string>;
  type: Nullable<RelationshipType>;
  typeHidden: boolean;
  updatedAt: Date;
};

type BuildCharacterGraphInput = {
  allowedBookIds: string[];
  capPolicy: GraphCapPolicy;
  categoryFilter: Nullable<Set<RelationshipCategory>>;
  clusterBy: Nullable<CharacterGraphClusterBy>;
  depth: number;
  edgeLimit: number;
  edges: GraphEdgeSource[];
  focusCharacterId: Nullable<string>;
  memberships: GraphMembershipSource[];
  mode: CharacterGraphMode;
  nodeLimit: number;
  nodes: GraphNodeSource[];
  partNumberById: Map<string, Nullable<number>>;
  readerContext: RelationshipReaderContext;
  revealEdgeIds: Set<string>;
  typeFilter: Nullable<Set<RelationshipType>>;
};

type ClusterResult = {
  clusterIdByNodeId: Map<string, string>;
  clusters: CharacterGraphClusterView[];
};

export function addAdjacency({
  adjacency,
  from,
  to,
}: {
  adjacency: Map<string, string[]>;
  from: string;
  to: string;
}): void {
  const neighbors = adjacency.get(from) ?? [];
  neighbors.push(to);
  adjacency.set(from, neighbors);
}

export function buildCharacterGraph(input: BuildCharacterGraphInput): CharacterGraphView {
  const nodeById = new Map(input.nodes.map((node) => [node.id, node]));
  const preparedEdges = computeVisibleGraphEdges({
    categoryFilter: input.categoryFilter,
    edges: input.edges,
    mode: input.mode,
    nodes: input.nodes,
    readerContext: input.readerContext,
    revealEdgeIds: input.revealEdgeIds,
    typeFilter: input.typeFilter,
  });

  const focused = applyFocus({
    depth: input.depth,
    edges: preparedEdges,
    focusCharacterId: input.focusCharacterId,
    nodeById,
  });
  const applyCap = input.capPolicy === "connected" ? applyConnectedPayloadCap : applyPayloadCap;
  const bounded = applyCap({
    edgeLimit: input.edgeLimit,
    edges: focused.edges,
    focusCharacterId: input.focusCharacterId,
    nodeIds: focused.nodeIds,
    nodeLimit: input.nodeLimit,
  });

  const degreeById = computeDegrees(bounded.edges);
  const baseNodes = [...bounded.nodeIds]
    .map((id) => nodeById.get(id))
    .filter((node): node is GraphNodeSource => node !== undefined)
    .map((node) =>
      toGraphNodeView({
        degree: degreeById.get(node.id) ?? 0,
        node,
        partNumberById: input.partNumberById,
      }),
    )
    .sort(
      (left, right) =>
        right.degree - left.degree ||
        UKRAINIAN_COLLATION.compare(left.name, right.name) ||
        left.id.localeCompare(right.id),
    );
  const { clusterIdByNodeId, clusters } = computeClusters({
    allowedBookIds: new Set(input.allowedBookIds),
    clusterBy: input.clusterBy,
    memberships: input.memberships,
    nodes: baseNodes,
  });
  const nodes = baseNodes.map((node) => ({
    ...node,
    clusterId: clusterIdByNodeId.get(node.id) ?? null,
  }));
  const edges = bounded.edges
    .map((edge) => toGraphEdgeView(edge))
    .sort((left, right) => left.id.localeCompare(right.id));

  return {
    clusterBy: input.clusterBy,
    clusters,
    diagnostics: detectGraphFamilyDiagnostics(bounded.edges),
    edges,
    graphVersion: computeGraphVersion({
      depth: input.depth,
      edges,
      focusCharacterId: input.focusCharacterId,
      mode: input.mode,
      nodes,
    }),
    hiddenContent: {
      hasHiddenEdges: false,
      hasLockedEdges: bounded.edges.some((edge) => edge.typeHidden),
      truncated: bounded.truncated,
    },
    mode: input.mode,
    nodes,
    updatedAt: computeUpdatedAt({ edges: bounded.edges, nodeById, nodeIds: bounded.nodeIds }),
  };
}

export function computeDegrees(edges: PreparedEdge[]): Map<string, number> {
  const degrees = new Map<string, number>();
  for (const edge of edges) {
    degrees.set(edge.source, (degrees.get(edge.source) ?? 0) + 1);
    degrees.set(edge.target, (degrees.get(edge.target) ?? 0) + 1);
  }
  return degrees;
}

export function computeGroupClusters({
  allowedBookIds,
  memberships,
  nodes,
}: ClusterComputeInput): GroupClusterResult {
  const nodeIds = new Set(nodes.map((node) => node.id));
  const context = { allowedBookIds, unreachableCharacterIds: new Set<string>() };

  const visibleByCharacter = new Map<string, GraphMembershipSource[]>();
  for (const membership of memberships) {
    if (!nodeIds.has(membership.characterId) || membership.group.isSpoiler) {
      continue;
    }
    if (!isMembershipVisibleInContext({ context, membership })) {
      continue;
    }
    const current = visibleByCharacter.get(membership.characterId) ?? [];
    current.push(membership);
    visibleByCharacter.set(membership.characterId, current);
  }

  const clusterIdByNodeId = new Map<string, string>();
  const accumulator = new Map<string, { group: GraphMembershipGroup; size: number }>();
  for (const node of nodes) {
    const visible = visibleByCharacter.get(node.id);
    if (visible === undefined) {
      continue;
    }
    const representative = pickRepresentativeMembership(visible);
    clusterIdByNodeId.set(node.id, representative.group.id);
    const entry = accumulator.get(representative.group.id);
    if (entry === undefined) {
      accumulator.set(representative.group.id, { group: representative.group, size: 1 });
    } else {
      entry.size += 1;
    }
  }

  const clusters: GroupClusterView[] = [...accumulator.values()]
    .map(({ group, size }) => ({
      groupType: CharacterGroupTypeSchema.parse(group.type),
      id: group.id,
      kind: "group" as const,
      name: group.name,
      size,
    }))
    .sort((left, right) => right.size - left.size || left.id.localeCompare(right.id));

  return { clusterIdByNodeId, clusters };
}

export function computeUpdatedAt({
  edges,
  nodeById,
  nodeIds,
}: {
  edges: PreparedEdge[];
  nodeById: Map<string, GraphNodeSource>;
  nodeIds: Set<string>;
}): Nullable<string> {
  let latest: Nullable<Date> = null;
  for (const edge of edges) {
    latest = maxNullableDate(latest, edge.updatedAt);
  }
  for (const id of nodeIds) {
    const node = nodeById.get(id);
    if (node !== undefined) {
      latest = maxNullableDate(latest, node.updatedAt);
    }
  }
  return latest === null ? null : latest.toISOString();
}

export function computeVisibleGraphEdges({
  categoryFilter,
  edges,
  mode,
  nodes,
  readerContext,
  revealEdgeIds,
  typeFilter,
}: {
  categoryFilter: Nullable<Set<RelationshipCategory>>;
  edges: GraphEdgeSource[];
  mode: CharacterGraphMode;
  nodes: GraphNodeSource[];
  readerContext: RelationshipReaderContext;
  revealEdgeIds: Set<string>;
  typeFilter: Nullable<Set<RelationshipType>>;
}): PreparedEdge[] {
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const effectiveCategories = combineCategoryFilters({
    categoryFilter,
    modeCategories: computeModeCategories(mode),
  });

  const preparedEdges: PreparedEdge[] = [];
  for (const edge of edges) {
    const projection = projectRelationshipForReader({
      context: readerContext,
      relationship: edge,
    });
    if (projection === null || projection.effective === null) {
      continue;
    }
    if (!nodeById.has(edge.sourceCharacterId) || !nodeById.has(edge.targetCharacterId)) {
      continue;
    }

    const effective = projection.effective;
    const revealable = projection.typeHidden || effective.state.isDescriptionSpoiler;
    const revealed = revealable && revealEdgeIds.has(edge.id);
    const typeHidden = projection.typeHidden && !revealed;
    const descriptionHidden = isBookStateDescriptionHidden({ revealed, state: effective.state });
    const semantics = maskEdgeSemantics({ relationship: edge, typeHidden });

    if (
      !passesCategoryFilter({ category: semantics.category, effectiveCategories }) ||
      !passesTypeFilter({ type: semantics.type, typeFilter })
    ) {
      continue;
    }

    preparedEdges.push({
      category: semantics.category,
      description: descriptionHidden ? null : effective.state.description,
      descriptionHidden,
      directionality: semantics.directionality,
      id: edge.id,
      intensity: maskIntensity({ intensity: effective.state.intensity, typeHidden }),
      revealed,
      source: edge.sourceCharacterId,
      sourceLabel: semantics.sourceLabel,
      status: maskBookStateStatus({
        endReached: effective.endReached,
        status: effective.state.status,
      }),
      target: edge.targetCharacterId,
      targetLabel: semantics.targetLabel,
      type: semantics.type,
      typeHidden,
      updatedAt: projection.visibleChangedAt,
    });
  }

  return preparedEdges;
}

export function findAncestryCycle(edges: AncestryEdge[]): Nullable<string[]> {
  const adjacency = new Map<string, string[]>();
  const nodes = new Set<string>();
  for (const edge of edges) {
    nodes.add(edge.ancestorId);
    nodes.add(edge.descendantId);
    addAdjacency({ adjacency, from: edge.ancestorId, to: edge.descendantId });
  }

  const state = new Map<string, "done" | "visiting">();
  const stack: string[] = [];
  const visit = (node: string): Nullable<string[]> => {
    state.set(node, "visiting");
    stack.push(node);
    for (const next of adjacency.get(node) ?? []) {
      const status = state.get(next);
      if (status === "visiting") {
        return stack.slice(stack.indexOf(next));
      }
      if (status === undefined) {
        const found = visit(next);
        if (found !== null) {
          return found;
        }
      }
    }
    stack.pop();
    state.set(node, "done");
    return null;
  };

  for (const node of nodes) {
    if (state.get(node) === undefined) {
      const found = visit(node);
      if (found !== null) {
        return found;
      }
    }
  }
  return null;
}

export function toGraphEdgeView(edge: PreparedEdge): CharacterGraphEdgeView {
  return {
    category: edge.category,
    description: edge.description,
    descriptionHidden: edge.descriptionHidden,
    directionality: edge.directionality,
    id: edge.id,
    intensity: edge.intensity,
    revealed: edge.revealed,
    source: edge.source,
    sourceLabel: edge.sourceLabel,
    status: edge.status,
    target: edge.target,
    targetLabel: edge.targetLabel,
    type: edge.type,
    typeHidden: edge.typeHidden,
  };
}

export function toGraphNodeView({
  degree,
  node,
  partNumberById,
}: {
  degree: number;
  node: GraphNodeSource;
  partNumberById: Map<string, Nullable<number>>;
}): CharacterGraphNodeView {
  const representative = pickEffectiveBookState({ partNumberById, states: node.appearances });
  const importance: Nullable<BookCharacterImportance> =
    representative === null ? null : BookCharacterImportanceSchema.parse(representative.importance);
  return {
    clusterId: null,
    degree,
    displayMedia: resolveDisplayMedia({ appearance: representative, avatar: node.avatar }),
    displayName: resolveDisplayName({ appearance: representative, globalName: node.name }),
    entityKind: CharacterEntityKindSchema.parse(node.entityKind),
    gender: CharacterGenderSchema.parse(node.gender),
    id: node.id,
    importance,
    isFavorite: node.isFavorite,
    name: node.name,
  };
}

function applyConnectedPayloadCap({
  edgeLimit,
  edges,
  focusCharacterId,
  nodeIds,
  nodeLimit,
}: {
  edgeLimit: number;
  edges: PreparedEdge[];
  focusCharacterId: Nullable<string>;
  nodeIds: Set<string>;
  nodeLimit: number;
}): { edges: PreparedEdge[]; nodeIds: Set<string>; truncated: boolean } {
  if (nodeIds.size <= nodeLimit && edges.length <= edgeLimit) {
    return { edges, nodeIds, truncated: false };
  }
  const adjacency = buildStableAdjacency(edges);
  const keptNodeIds = new Set<string>();
  const spanningEdges: PreparedEdge[] = [];
  for (const seed of rankSpanningSeeds({ edges, focusCharacterId, nodeIds })) {
    if (keptNodeIds.size >= nodeLimit) {
      break;
    }
    if (keptNodeIds.has(seed)) {
      continue;
    }
    keptNodeIds.add(seed);
    let frontier = [seed];
    while (frontier.length > 0 && keptNodeIds.size < nodeLimit) {
      const next: string[] = [];
      for (const node of frontier) {
        for (const { edge, to } of adjacency.get(node) ?? []) {
          if (keptNodeIds.size >= nodeLimit) {
            break;
          }
          if (keptNodeIds.has(to) || !nodeIds.has(to)) {
            continue;
          }
          keptNodeIds.add(to);
          spanningEdges.push(edge);
          next.push(to);
        }
      }
      frontier = next;
    }
  }
  const spanningEdgeIds = new Set(spanningEdges.map((edge) => edge.id));
  const crossLinks = edges
    .filter(
      (edge) =>
        !spanningEdgeIds.has(edge.id) &&
        keptNodeIds.has(edge.source) &&
        keptNodeIds.has(edge.target),
    )
    .sort((left, right) => left.id.localeCompare(right.id));
  const keptEdges = [...spanningEdges, ...crossLinks].slice(0, edgeLimit);
  return {
    edges: keptEdges,
    nodeIds: keptNodeIds,
    truncated: keptNodeIds.size < nodeIds.size || keptEdges.length < edges.length,
  };
}

function applyFocus({
  depth,
  edges,
  focusCharacterId,
  nodeById,
}: {
  depth: number;
  edges: PreparedEdge[];
  focusCharacterId: Nullable<string>;
  nodeById: Map<string, GraphNodeSource>;
}): { edges: PreparedEdge[]; nodeIds: Set<string> } {
  if (focusCharacterId === null) {
    return { edges, nodeIds: collectEndpointIds(edges) };
  }
  if (!nodeById.has(focusCharacterId)) {
    return { edges: [], nodeIds: new Set() };
  }
  const reachable = collectReachableIds({ depth, edges, start: focusCharacterId });
  const keptEdges = edges.filter(
    (edge) => reachable.has(edge.source) && reachable.has(edge.target),
  );
  return { edges: keptEdges, nodeIds: reachable };
}

function applyPayloadCap({
  edgeLimit,
  edges,
  focusCharacterId,
  nodeIds,
  nodeLimit,
}: {
  edgeLimit: number;
  edges: PreparedEdge[];
  focusCharacterId: Nullable<string>;
  nodeIds: Set<string>;
  nodeLimit: number;
}): { edges: PreparedEdge[]; nodeIds: Set<string>; truncated: boolean } {
  let truncated = false;
  let keptNodeIds = nodeIds;
  let keptEdges = edges;

  if (nodeIds.size > nodeLimit) {
    truncated = true;
    const degreeById = computeDegrees(edges);
    const ranked = [...nodeIds].sort((left, right) => {
      if (focusCharacterId !== null && left === focusCharacterId) {
        return -1;
      }
      if (focusCharacterId !== null && right === focusCharacterId) {
        return 1;
      }
      return (
        (degreeById.get(right) ?? 0) - (degreeById.get(left) ?? 0) || left.localeCompare(right)
      );
    });
    keptNodeIds = new Set(ranked.slice(0, nodeLimit));
    keptEdges = edges.filter(
      (edge) => keptNodeIds.has(edge.source) && keptNodeIds.has(edge.target),
    );
  }

  if (keptEdges.length > edgeLimit) {
    truncated = true;
    keptEdges = [...keptEdges]
      .sort((left, right) => left.id.localeCompare(right.id))
      .slice(0, edgeLimit);
  }

  return { edges: keptEdges, nodeIds: keptNodeIds, truncated };
}

function buildStableAdjacency(
  edges: PreparedEdge[],
): Map<string, { edge: PreparedEdge; to: string }[]> {
  const adjacency = new Map<string, { edge: PreparedEdge; to: string }[]>();
  const append = (from: string, entry: { edge: PreparedEdge; to: string }): void => {
    const neighbors = adjacency.get(from) ?? [];
    neighbors.push(entry);
    adjacency.set(from, neighbors);
  };
  for (const edge of edges) {
    append(edge.source, { edge, to: edge.target });
    append(edge.target, { edge, to: edge.source });
  }
  for (const neighbors of adjacency.values()) {
    neighbors.sort(
      (left, right) => left.to.localeCompare(right.to) || left.edge.id.localeCompare(right.edge.id),
    );
  }
  return adjacency;
}

function collectEndpointIds(edges: PreparedEdge[]): Set<string> {
  const ids = new Set<string>();
  for (const edge of edges) {
    ids.add(edge.source);
    ids.add(edge.target);
  }
  return ids;
}

function collectReachableIds({
  depth,
  edges,
  start,
}: {
  depth: number;
  edges: PreparedEdge[];
  start: string;
}): Set<string> {
  const adjacency = new Map<string, string[]>();
  for (const edge of edges) {
    addAdjacency({ adjacency, from: edge.source, to: edge.target });
    addAdjacency({ adjacency, from: edge.target, to: edge.source });
  }
  const visited = new Set<string>([start]);
  let frontier = [start];
  for (let hop = 0; hop < depth; hop += 1) {
    const next: string[] = [];
    for (const node of frontier) {
      for (const neighbor of adjacency.get(node) ?? []) {
        if (!visited.has(neighbor)) {
          visited.add(neighbor);
          next.push(neighbor);
        }
      }
    }
    frontier = next;
  }
  return visited;
}

function combineCategoryFilters({
  categoryFilter,
  modeCategories,
}: {
  categoryFilter: Nullable<Set<RelationshipCategory>>;
  modeCategories: Nullable<Set<RelationshipCategory>>;
}): Nullable<Set<RelationshipCategory>> {
  if (modeCategories === null) {
    return categoryFilter;
  }
  if (categoryFilter === null) {
    return modeCategories;
  }
  return new Set([...modeCategories].filter((category) => categoryFilter.has(category)));
}

function computeClusters({
  allowedBookIds,
  clusterBy,
  memberships,
  nodes,
}: ClusterComputeInput & { clusterBy: Nullable<CharacterGraphClusterBy> }): ClusterResult {
  if (clusterBy === null) {
    return { clusterIdByNodeId: new Map(), clusters: [] };
  }
  const builders: Record<CharacterGraphClusterBy, () => ClusterResult> = {
    group: () => computeGroupClusters({ allowedBookIds, memberships, nodes }),
    importance: () => computeImportanceClusters({ nodes }),
  };
  return builders[clusterBy]();
}

function computeGraphVersion({
  depth,
  edges,
  focusCharacterId,
  mode,
  nodes,
}: {
  depth: number;
  edges: CharacterGraphEdgeView[];
  focusCharacterId: Nullable<string>;
  mode: CharacterGraphMode;
  nodes: CharacterGraphNodeView[];
}): string {
  const nodeSignature = nodes
    .map((node) => node.id)
    .sort()
    .join(",");
  const edgeSignature = edges
    .map((edge) => `${edge.id}:${edge.typeHidden ? "1" : "0"}:${edge.status ?? ""}`)
    .sort()
    .join(",");
  const serialized = [
    mode,
    focusCharacterId ?? "",
    String(depth),
    nodeSignature,
    edgeSignature,
  ].join("|");
  return createHash("sha256").update(serialized).digest("hex").slice(0, GRAPH_VERSION_LENGTH);
}

function computeImportanceClusters({ nodes }: { nodes: CharacterGraphNodeView[] }): ClusterResult {
  const clusterIdByNodeId = new Map<string, string>();
  const sizeByImportance = new Map<BookCharacterImportance, number>();
  for (const node of nodes) {
    if (node.importance === null) {
      continue;
    }
    clusterIdByNodeId.set(node.id, node.importance);
    sizeByImportance.set(node.importance, (sizeByImportance.get(node.importance) ?? 0) + 1);
  }

  const order = BookCharacterImportanceSchema.options;
  const clusters: CharacterGraphClusterView[] = [...sizeByImportance.entries()]
    .map(([importance, size]) => ({
      id: importance,
      importance,
      kind: "importance" as const,
      size,
    }))
    .sort((left, right) => order.indexOf(left.importance) - order.indexOf(right.importance));

  return { clusterIdByNodeId, clusters };
}

function computeModeCategories(mode: CharacterGraphMode): Nullable<Set<RelationshipCategory>> {
  const categories = MODE_CATEGORIES[mode];
  return categories === null ? null : new Set(categories);
}

function detectGraphFamilyDiagnostics(
  edges: PreparedEdge[],
): CharacterRelationshipDiagnosticView[] {
  const ancestryEdges: AncestryEdge[] = [];
  for (const edge of edges) {
    if (edge.typeHidden || edge.category !== "family" || edge.type === null) {
      continue;
    }
    const role = getFamilyAncestryRole(edge.type);
    if (role === undefined) {
      continue;
    }
    ancestryEdges.push(
      role === "ancestor"
        ? { ancestorId: edge.source, descendantId: edge.target }
        : { ancestorId: edge.target, descendantId: edge.source },
    );
  }

  const cycle = findAncestryCycle(ancestryEdges);
  if (cycle === null) {
    return [];
  }
  return [
    {
      characterIds: cycle,
      code: CHARACTER_RELATIONSHIP_ERROR_CODES.familyCycleDetected,
      message: "The visible family relationships form an ancestry cycle",
      severity: "conflict",
    },
  ];
}

function maxDate(left: Date, right: Date): Date {
  return compareAsc(left, right) >= 0 ? left : right;
}

function maxNullableDate(current: Nullable<Date>, candidate: Date): Date {
  return current === null ? candidate : maxDate(current, candidate);
}

function passesCategoryFilter({
  category,
  effectiveCategories,
}: {
  category: Nullable<RelationshipCategory>;
  effectiveCategories: Nullable<Set<RelationshipCategory>>;
}): boolean {
  if (effectiveCategories === null) {
    return true;
  }
  return category !== null && effectiveCategories.has(category);
}

function passesTypeFilter({
  type,
  typeFilter,
}: {
  type: Nullable<RelationshipType>;
  typeFilter: Nullable<Set<RelationshipType>>;
}): boolean {
  if (typeFilter === null) {
    return true;
  }
  return type !== null && typeFilter.has(type);
}

function pickRepresentativeMembership(memberships: GraphMembershipSource[]): GraphMembershipSource {
  return memberships.reduce((best, candidate) =>
    candidate.group.id < best.group.id ? candidate : best,
  );
}

function rankSpanningSeeds({
  edges,
  focusCharacterId,
  nodeIds,
}: {
  edges: PreparedEdge[];
  focusCharacterId: Nullable<string>;
  nodeIds: Set<string>;
}): string[] {
  if (focusCharacterId !== null && nodeIds.has(focusCharacterId)) {
    return [focusCharacterId];
  }
  const degreeById = computeDegrees(edges);
  return [...nodeIds].sort(
    (left, right) =>
      (degreeById.get(right) ?? 0) - (degreeById.get(left) ?? 0) || left.localeCompare(right),
  );
}

function resolveDisplayMedia({
  appearance,
  avatar,
}: {
  appearance: Nullable<GraphNodeAppearance>;
  avatar: Nullable<MediaView>;
}): Nullable<MediaView> {
  if (appearance === null || isMaskableSpoiler.portrait(appearance)) {
    return avatar;
  }
  return appearance.portrait ?? avatar;
}

function resolveDisplayName({
  appearance,
  globalName,
}: {
  appearance: Nullable<GraphNodeAppearance>;
  globalName: string;
}): string {
  if (appearance === null || isMaskableSpoiler.displayName(appearance)) {
    return globalName;
  }
  return emptyToNull(appearance.displayName) ?? globalName;
}
