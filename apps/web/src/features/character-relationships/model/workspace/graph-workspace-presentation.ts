import type {
  CharacterGraphEdgeView,
  CharacterGraphHiddenContentView,
  CharacterGraphNodeView,
  Nullable,
} from "@app/shared";

import type { GraphConnection } from "./graph-connections";
import type { GenealogyFrame } from "./graph-genealogy-layout";
import type { GenealogyExpansion, GenealogyScene } from "./graph-genealogy-scene";
import type {
  NetworkAggregateLink,
  NetworkBucket,
  NetworkBucketSummary,
  NetworkIndex,
} from "./graph-network-index";
import type { NetworkExpansion, NetworkScene } from "./graph-network-scene";
import type { PersonExpansion } from "./graph-person-scene";
import type { TreeLayoutRow } from "./graph-tree-layout";
import type { TreePairSemantics } from "./graph-tree-pairs";
import type { TreeLineageLink, TreeOptions, TreeScene } from "./graph-tree-scene";
import type { GraphWorkspacePositions } from "./graph-workspace-layout";
import type { GraphWorkspaceParams } from "./graph-workspace-params";
import type { GraphWorkspaceSceneData } from "./graph-workspace-request";

import { toGraphConnections } from "./graph-connections";
import { layoutGenealogyScene } from "./graph-genealogy-layout";
import { buildGenealogyScene } from "./graph-genealogy-scene";
import { buildNetworkIndex, toNetworkBucketId } from "./graph-network-index";
import { layoutNetworkScene } from "./graph-network-layout";
import { buildNetworkScene } from "./graph-network-scene";
import { filterPersonGraphByRole } from "./graph-person-role-filter";
import { buildPersonScene } from "./graph-person-scene";
import { toGraphCharacterReach } from "./graph-person-semantics";
import { layoutTreeScene } from "./graph-tree-layout";
import { toTreePairSemanticsById } from "./graph-tree-pairs";
import { buildTreeScene } from "./graph-tree-scene";
import { layoutPersonScene } from "./graph-workspace-layout";

export type GraphGenealogyPresentation = {
  allLineage: readonly TreeLineageLink[];
  allNodes: readonly CharacterGraphNodeView[];
  arcPairIds: ReadonlySet<string>;
  frames: readonly GenealogyFrame[];
  pairs: ReadonlyMap<string, TreePairSemantics>;
  rows: readonly TreeLayoutRow[];
  scene: GenealogyScene;
};

export type GraphNetworkPresentation = {
  focusMissing: boolean;
  index: NetworkIndex;
  scene: NetworkScene;
};

export type GraphPresentationCharacter = {
  canCollapse: boolean;
  canExpand: boolean;
  hop: Nullable<number>;
  isRoot: boolean;
  node: CharacterGraphNodeView;
};

export type GraphPresentationCluster = {
  bucket: NetworkBucket;
  focusPairCount: Nullable<number>;
  role: "neighbor" | "overview";
  summary: NetworkBucketSummary;
};

export type GraphPresentationCounters =
  | {
      characters: number;
      groups: number;
      kind: "networkOverview";
      pairs: number;
      relations: number;
      shownGroups: number;
    }
  | { edges: number; generations: number; kind: "genealogy"; nodes: number; pairs: number }
  | { edges: number; kind: "person"; neighbors: number; nodes: number; pairs: number }
  | { edges: number; kind: "tree"; nodes: number; pairs: number }
  | {
      kind: "networkFocus";
      members: number;
      neighborGroups: number;
      pairs: number;
      shownMembers: number;
    };

export type GraphPresentationEmpty =
  | "filteredEmpty"
  | "genealogyEmpty"
  | "genealogyFiltered"
  | "networkEmpty"
  | "noRelations"
  | "treeFiltered"
  | "treeRootOnly";

export type GraphPresentationMoreHop = { hidden: Nullable<number>; hop: number };

export type GraphPresentationNotice =
  | "fallbackComponents"
  | "genealogyCollapsed"
  | "genealogyComponents"
  | "genealogyMultiLine"
  | "genealogyTruncated"
  | "importanceUnknown"
  | "locked"
  | "networkTruncated"
  | "networkUnlinked"
  | "noAncestry"
  | "overBudget"
  | "singleComponent"
  | "treeConflicts"
  | "treeFewerAncestors"
  | "treeFewerDescendants"
  | "treeMultiLine"
  | "treeTruncated"
  | "truncated";

export type GraphTreePresentation = {
  arcPairIds: ReadonlySet<string>;
  pairs: ReadonlyMap<string, TreePairSemantics>;
  rows: readonly TreeLayoutRow[];
  scene: TreeScene;
};

export type GraphWorkspacePresentation = {
  aggregates: readonly NetworkAggregateLink[];
  characters: ReadonlyMap<string, GraphPresentationCharacter>;
  clusters: ReadonlyMap<string, GraphPresentationCluster>;
  connections: readonly GraphConnection[];
  counters: GraphPresentationCounters;
  edges: readonly CharacterGraphEdgeView[];
  empty: Nullable<GraphPresentationEmpty>;
  genealogy: Nullable<GraphGenealogyPresentation>;
  moreHops: readonly GraphPresentationMoreHop[];
  network: Nullable<GraphNetworkPresentation>;
  notices: readonly GraphPresentationNotice[];
  positions: GraphWorkspacePositions;
  rootId: Nullable<string>;
  tree: Nullable<GraphTreePresentation>;
};

type BuildPresentationInput = {
  data: GraphWorkspaceSceneData;
  genealogy: GenealogyExpansion;
  network: NetworkExpansion;
  networkFocus: Nullable<string>;
  params: GraphWorkspaceParams;
  person: PersonExpansion;
  treeOptions: TreeOptions;
};

export function buildGraphWorkspacePresentation(
  input: BuildPresentationInput,
): Nullable<GraphWorkspacePresentation> {
  const { data, params } = input;
  if (data.kind === "tree") return buildTreePresentation(input);
  if (data.kind === "genealogy") return buildGenealogyPresentation(input);
  if (params.view === "network") return buildNetworkPresentation(input);
  if (params.characterId === null) return null;
  return buildPersonPresentation({ ...input, rootId: params.characterId });
}

function baseNotices(hiddenContent: CharacterGraphHiddenContentView): GraphPresentationNotice[] {
  return [
    ...(hiddenContent.truncated ? (["truncated"] as const) : []),
    ...(hiddenContent.hasLockedEdges ? (["locked"] as const) : []),
  ];
}

function buildGenealogyPresentation({
  data,
  genealogy: expansion,
  treeOptions,
}: BuildPresentationInput): Nullable<GraphWorkspacePresentation> {
  if (data.kind !== "genealogy") return null;
  const tree = data.genealogy;
  const scene = buildGenealogyScene({ expansion, options: treeOptions, tree });
  const connections = toGraphConnections(scene.edges);
  const pairs = toTreePairSemanticsById({ connections, entryByEdgeId: scene.entryByEdgeId });
  const layout = layoutGenealogyScene({ connections, pairs, scene });
  const generations = new Set(scene.generationById.values()).size;
  return {
    aggregates: [],
    characters: new Map(
      scene.nodes.map((node): [string, GraphPresentationCharacter] => [
        node.id,
        { canCollapse: false, canExpand: false, hop: null, isRoot: false, node },
      ]),
    ),
    clusters: new Map(),
    connections,
    counters: {
      edges: scene.edges.length,
      generations,
      kind: "genealogy",
      nodes: scene.nodes.length,
      pairs: connections.length,
    },
    edges: scene.edges,
    empty: toGenealogyEmpty({ shown: scene.nodes.length, total: tree.edges.length }),
    genealogy: {
      allLineage: tree.lineage.map((link) => ({
        childId: link.childId,
        edgeId: link.relationshipId,
        kind: link.kind,
        parentId: link.parentId,
      })),
      allNodes: tree.nodes.filter((node) => scene.reachableIds.has(node.id)),
      arcPairIds: layout.arcPairIds,
      frames: layout.frames,
      pairs,
      rows: layout.rows,
      scene,
    },
    moreHops: [],
    network: null,
    notices: [
      ...(tree.hiddenContent.truncated ? (["genealogyTruncated"] as const) : []),
      ...(scene.hasConflicts ? (["treeConflicts"] as const) : []),
      ...(scene.components.length > 1 ? (["genealogyComponents"] as const) : []),
      ...(scene.hiddenCount > 0 ? (["genealogyCollapsed"] as const) : []),
      ...(scene.hasMultiLineLinks ? (["genealogyMultiLine"] as const) : []),
    ],
    positions: layout.positions,
    rootId: null,
    tree: null,
  };
}

function buildNetworkPresentation({
  data,
  network,
  networkFocus,
  params,
}: BuildPresentationInput): Nullable<GraphWorkspacePresentation> {
  if (data.kind !== "graph") return null;
  const { hiddenContent } = data.graph;
  const index = buildNetworkIndex({ graph: data.graph, grouping: params.networkGroup });
  const focusBucketId =
    networkFocus === null
      ? null
      : toNetworkBucketId({ grouping: index.effectiveGrouping, key: networkFocus });
  const scene = buildNetworkScene({ expansion: network, focusBucketId, index });
  const connections: readonly GraphConnection[] = scene.kind === "focus" ? scene.connections : [];
  const memberIds: readonly string[] = scene.kind === "focus" ? scene.memberIds : [];
  return {
    aggregates: scene.links,
    characters: new Map(
      memberIds.flatMap((memberId): [string, GraphPresentationCharacter][] => {
        const node = index.nodeById.get(memberId);
        if (node === undefined) return [];
        return [
          [memberId, { canCollapse: false, canExpand: false, hop: null, isRoot: false, node }],
        ];
      }),
    ),
    clusters: toNetworkClusters({ index, scene }),
    connections,
    counters: toNetworkCounters({ index, scene }),
    edges: connections.flatMap((connection) =>
      connection.edgeIds.flatMap((edgeId) => {
        const edge = index.edgeById.get(edgeId);
        return edge === undefined ? [] : [edge];
      }),
    ),
    empty: data.graph.nodes.length === 0 ? toEmptyReason({ empty: "networkEmpty", params }) : null,
    genealogy: null,
    moreHops: [],
    network: {
      focusMissing: focusBucketId !== null && !index.bucketById.has(focusBucketId),
      index,
      scene,
    },
    notices: [
      ...(hiddenContent.truncated ? (["networkTruncated"] as const) : []),
      ...(data.graph.nodes.length > 0 && data.graph.edges.length === 0
        ? (["networkUnlinked"] as const)
        : []),
      ...(hiddenContent.hasLockedEdges ? (["locked"] as const) : []),
      ...(index.usedFallback && data.graph.nodes.length > 0
        ? (["fallbackComponents"] as const)
        : []),
      ...(index.isImportanceUnknown ? (["importanceUnknown"] as const) : []),
      ...(index.isSingleComponent ? (["singleComponent"] as const) : []),
    ],
    positions: layoutNetworkScene(scene),
    rootId: null,
    tree: null,
  };
}

function buildPersonPresentation({
  data,
  params,
  person,
  rootId,
}: BuildPresentationInput & { rootId: string }): Nullable<GraphWorkspacePresentation> {
  if (data.kind !== "graph") return null;
  const graph = filterPersonGraphByRole({
    depth: params.depth,
    edges: data.graph.edges,
    nodes: data.graph.nodes,
    rootId,
    types: params.types,
  });
  const scene = buildPersonScene({
    edges: graph.edges,
    expansion: person,
    nodes: graph.nodes,
    rootId,
  });
  if (scene === null) return null;
  const visibleIds = new Set(scene.nodes.map((node) => node.id));
  const hasVisibleChildren = (id: string) => {
    const hop = scene.hopById.get(id) ?? 0;
    return scene.edges.some((edge) => {
      if (edge.source !== id && edge.target !== id) return false;
      const other = edge.source === id ? edge.target : edge.source;
      return visibleIds.has(other) && scene.hopById.get(other) === hop + 1;
    });
  };
  const connections = toGraphConnections(scene.edges);
  return {
    aggregates: [],
    characters: new Map(
      scene.nodes.map((node): [string, GraphPresentationCharacter] => {
        const canExpand = scene.expandableIds.has(node.id);
        return [
          node.id,
          {
            canCollapse: !canExpand && node.id !== rootId && hasVisibleChildren(node.id),
            canExpand: canExpand && node.id !== rootId,
            hop: scene.hopById.get(node.id) ?? null,
            isRoot: node.id === rootId,
            node,
          },
        ];
      }),
    ),
    clusters: new Map(),
    connections,
    counters: {
      edges: scene.edges.length,
      kind: "person",
      neighbors: toGraphCharacterReach({ characterId: rootId, connections }).neighbors,
      nodes: scene.nodes.length,
      pairs: connections.length,
    },
    edges: scene.edges,
    empty: graph.edges.length === 0 ? toEmptyReason({ empty: "noRelations", params }) : null,
    genealogy: null,
    moreHops: [...scene.hiddenByHop]
      .sort(([left], [right]) => left - right)
      .map(([hop, hidden]) => ({
        hidden: data.graph.hiddenContent.truncated ? null : hidden,
        hop,
      })),
    network: null,
    notices: [
      ...baseNotices(data.graph.hiddenContent),
      ...(scene.overSoftLimit ? (["overBudget"] as const) : []),
    ],
    positions: layoutPersonScene(scene),
    rootId,
    tree: null,
  };
}

function buildTreePresentation({
  data,
  treeOptions,
}: BuildPresentationInput): Nullable<GraphWorkspacePresentation> {
  if (data.kind !== "tree") return null;
  const { tree } = data;
  const scene = buildTreeScene({ options: treeOptions, tree });
  if (!scene.nodes.some((node) => node.id === scene.rootId)) return null;
  const connections = toGraphConnections(scene.edges);
  const pairs = toTreePairSemanticsById({ connections, entryByEdgeId: scene.entryByEdgeId });
  const layout = layoutTreeScene({ connections, pairs, scene });
  const hasLineage = scene.lineage.length > 0;
  return {
    aggregates: [],
    characters: new Map(
      scene.nodes.map((node): [string, GraphPresentationCharacter] => [
        node.id,
        {
          canCollapse: false,
          canExpand: false,
          hop: null,
          isRoot: node.id === scene.rootId,
          node,
        },
      ]),
    ),
    clusters: new Map(),
    connections,
    counters: {
      edges: scene.edges.length,
      kind: "tree",
      nodes: scene.nodes.length,
      pairs: connections.length,
    },
    edges: scene.edges,
    empty: toTreeEmpty({ shown: scene.edges.length, total: tree.edges.length }),
    genealogy: null,
    moreHops: [],
    network: null,
    notices: [
      ...(tree.hiddenContent.truncated ? (["treeTruncated"] as const) : []),
      ...(scene.hasConflicts ? (["treeConflicts"] as const) : []),
      ...(!hasLineage && scene.edges.length > 0 ? (["noAncestry"] as const) : []),
      ...(hasLineage && scene.reach.ancestors < tree.ancestors
        ? (["treeFewerAncestors"] as const)
        : []),
      ...(hasLineage && scene.reach.descendants < tree.descendants
        ? (["treeFewerDescendants"] as const)
        : []),
      ...(scene.hasMultiLineLinks ? (["treeMultiLine"] as const) : []),
    ],
    positions: layout.positions,
    rootId: scene.rootId,
    tree: { arcPairIds: layout.arcPairIds, pairs, rows: layout.rows, scene },
  };
}

function toEmptyReason({
  empty,
  params,
}: {
  empty: Exclude<GraphPresentationEmpty, "filteredEmpty">;
  params: GraphWorkspaceParams;
}): GraphPresentationEmpty {
  return params.categories.length > 0 || params.types.length > 0 ? "filteredEmpty" : empty;
}

function toGenealogyEmpty({
  shown,
  total,
}: {
  shown: number;
  total: number;
}): Nullable<GraphPresentationEmpty> {
  if (shown > 0) return null;
  return total > 0 ? "genealogyFiltered" : "genealogyEmpty";
}

function toNetworkClusters({
  index,
  scene,
}: {
  index: NetworkIndex;
  scene: NetworkScene;
}): Map<string, GraphPresentationCluster> {
  const summaryOf = (bucketId: string): NetworkBucketSummary =>
    index.summaryByBucketId.get(bucketId) ?? {
      externalPairCount: 0,
      internalPairCount: 0,
      linkedBucketCount: 0,
    };
  if (scene.kind === "overview") {
    return new Map(
      scene.buckets.map((bucket): [string, GraphPresentationCluster] => [
        bucket.id,
        { bucket, focusPairCount: null, role: "overview", summary: summaryOf(bucket.id) },
      ]),
    );
  }
  const focusPairsByBucketId = new Map<string, number>();
  for (const link of index.bucketLinks) {
    if (link.sourceId === scene.bucket.id) focusPairsByBucketId.set(link.targetId, link.pairCount);
    if (link.targetId === scene.bucket.id) focusPairsByBucketId.set(link.sourceId, link.pairCount);
  }
  return new Map(
    scene.neighbors.map((bucket): [string, GraphPresentationCluster] => [
      bucket.id,
      {
        bucket,
        focusPairCount: focusPairsByBucketId.get(bucket.id) ?? 0,
        role: "neighbor",
        summary: summaryOf(bucket.id),
      },
    ]),
  );
}

function toNetworkCounters({
  index,
  scene,
}: {
  index: NetworkIndex;
  scene: NetworkScene;
}): GraphPresentationCounters {
  if (scene.kind === "overview") {
    return {
      characters: index.totals.characters,
      groups: index.totals.groups,
      kind: "networkOverview",
      pairs: index.totals.pairs,
      relations: index.totals.relations,
      shownGroups: scene.buckets.length,
    };
  }
  return {
    kind: "networkFocus",
    members: scene.bucket.memberIds.length,
    neighborGroups: scene.neighbors.length + scene.hiddenNeighborCount,
    pairs: scene.connections.length,
    shownMembers: scene.memberIds.length,
  };
}

function toTreeEmpty({
  shown,
  total,
}: {
  shown: number;
  total: number;
}): Nullable<GraphPresentationEmpty> {
  if (shown > 0) return null;
  return total > 0 ? "treeFiltered" : "treeRootOnly";
}
