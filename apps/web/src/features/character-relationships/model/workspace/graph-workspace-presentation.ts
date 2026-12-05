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
import type { NetworkScene } from "./graph-network-scene";
import type { NetworkGroupsAvailability } from "./graph-network-scope";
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
import { filterNetworkGraph } from "./graph-network-filters";
import { buildNetworkIndex, toNetworkBucketId } from "./graph-network-index";
import { layoutNetworkSceneOnce } from "./graph-network-layout-cache";
import { buildNetworkScene } from "./graph-network-scene";
import { filterPersonGraphByRole } from "./graph-person-role-filter";
import { buildPersonLayoutScene, buildPersonScene } from "./graph-person-scene";
import { toGraphCharacterReach } from "./graph-person-semantics";
import { layoutTreeScene } from "./graph-tree-layout";
import { toTreePairSemanticsById } from "./graph-tree-pairs";
import { buildTreeScene } from "./graph-tree-scene";
import { layoutPersonScene } from "./graph-workspace-layout";
import { countGraphNetworkFilters } from "./graph-workspace-params";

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
  index: NetworkIndex;
  scene: NetworkScene;
};

export type GraphPresentationCharacter = {
  branchSize: number;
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
    }
  | { edges: number; kind: "person"; neighbors: number; nodes: number; pairs: number }
  | { edges: number; kind: "tree"; nodes: number; pairs: number }
  | { generations: number; kind: "genealogy"; nodes: number }
  | { kind: "networkFocus"; members: number; neighborGroups: number };

export type GraphPresentationEmpty =
  | "filteredEmpty"
  | "genealogyEmpty"
  | "genealogyFiltered"
  | "networkEmpty"
  | "networkNoGroups"
  | "noRelations"
  | "treeFiltered"
  | "treeRootOnly";

export type GraphPresentationNotice =
  | "genealogyComponents"
  | "genealogyTruncated"
  | "locked"
  | "networkNoGroupLinks"
  | "networkNoGroupLinksFiltered"
  | "networkNoInternalLinks"
  | "networkNoInternalLinksFiltered"
  | "networkTruncated"
  | "networkUnlinked"
  | "networkUnlinkedFiltered"
  | "noAncestry"
  | "treeConflicts"
  | "treeFewerAncestors"
  | "treeFewerDescendants"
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
  network: Nullable<GraphNetworkPresentation>;
  notices: readonly GraphPresentationNotice[];
  person: Nullable<GraphPersonPresentation>;
  positions: GraphWorkspacePositions;
  rootId: Nullable<string>;
  tree: Nullable<GraphTreePresentation>;
};

type BuildPresentationInput = {
  data: GraphWorkspaceSceneData;
  genealogy: GenealogyExpansion;
  networkFocus: Nullable<string>;
  networkGroups: NetworkGroupsAvailability;
  params: GraphWorkspaceParams;
  person: PersonExpansion;
  treeOptions: TreeOptions;
};

type GraphPersonPresentation = {
  isDense: boolean;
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
        { branchSize: 0, canCollapse: false, canExpand: false, hop: null, isRoot: false, node },
      ]),
    ),
    clusters: new Map(),
    connections,
    counters: { generations, kind: "genealogy", nodes: scene.nodes.length },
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
    network: null,
    notices: [
      ...(tree.hiddenContent.truncated ? (["genealogyTruncated"] as const) : []),
      ...(scene.hasConflicts ? (["treeConflicts"] as const) : []),
      ...(scene.components.length > 1 ? (["genealogyComponents"] as const) : []),
    ],
    person: null,
    positions: layout.positions,
    rootId: null,
    tree: null,
  };
}

function buildNetworkPresentation({
  data,
  networkFocus,
  networkGroups,
  params,
}: BuildPresentationInput): Nullable<GraphWorkspacePresentation> {
  if (data.kind !== "graph") return null;
  const graph = filterNetworkGraph({ filters: params, graph: data.graph });
  const { hiddenContent } = graph;
  const index = buildNetworkIndex({ graph });
  const focusBucketId = networkFocus === null ? null : toNetworkBucketId(networkFocus);
  const scene = buildNetworkScene({ focusBucketId, index });
  const connections: readonly GraphConnection[] = scene.kind === "focus" ? scene.connections : [];
  const memberIds: readonly string[] = scene.kind === "focus" ? scene.memberIds : [];
  const empty = toNetworkEmpty({ characters: index.totals.characters, networkGroups, params });
  return {
    aggregates: scene.links,
    characters: new Map(
      memberIds.flatMap((memberId): [string, GraphPresentationCharacter][] => {
        const node = index.nodeById.get(memberId);
        if (node === undefined) return [];
        return [
          [
            memberId,
            {
              branchSize: 0,
              canCollapse: false,
              canExpand: false,
              hop: null,
              isRoot: false,
              node,
            },
          ],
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
    empty,
    genealogy: null,
    network: { index, scene },
    notices: [
      ...(hiddenContent.truncated ? (["networkTruncated"] as const) : []),
      ...toNetworkSceneNotices({
        hasEmptyState: empty !== null,
        hasFilters: countGraphNetworkFilters(params) > 0,
        index,
        isFocusFallback: focusBucketId !== null && scene.kind === "overview",
        isPartial: hiddenContent.truncated,
        scene,
      }),
      ...(hiddenContent.hasLockedEdges ? (["locked"] as const) : []),
    ],
    person: null,
    positions: layoutNetworkSceneOnce({ graph: data.graph, scene }),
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
  const connections = toGraphConnections(scene.edges);
  const hasCollapsedBranch = [...person.branches.values()].includes("collapsed");
  const openScene = hasCollapsedBranch
    ? (buildPersonLayoutScene({ edges: graph.edges, nodes: graph.nodes, rootId }) ?? scene)
    : scene;
  const visibleIds = new Set(scene.nodes.map((node) => node.id));
  return {
    aggregates: [],
    characters: new Map(
      scene.nodes.map((node): [string, GraphPresentationCharacter] => {
        const branch = scene.branchById.get(node.id);
        return [
          node.id,
          {
            branchSize: branch?.size ?? 0,
            canCollapse: branch?.state === "expanded",
            canExpand: branch?.state === "collapsed",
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
    network: null,
    notices: baseNotices(data.graph.hiddenContent),
    person: { isDense: scene.overSoftLimit },
    positions: new Map([...layoutPersonScene(openScene)].filter(([id]) => visibleIds.has(id))),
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
          branchSize: 0,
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
    ],
    person: null,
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
      isLinkedToUngrouped: false,
      linkedGroupCount: 0,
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
    };
  }
  return {
    kind: "networkFocus",
    members: scene.memberIds.length,
    neighborGroups: index.summaryByBucketId.get(scene.bucket.id)?.linkedGroupCount ?? 0,
  };
}

function toNetworkEmpty({
  characters,
  networkGroups,
  params,
}: {
  characters: number;
  networkGroups: NetworkGroupsAvailability;
  params: GraphWorkspaceParams;
}): Nullable<GraphPresentationEmpty> {
  if (networkGroups === "none") return "networkNoGroups";
  if (characters > 0) return null;
  return countGraphNetworkFilters(params) > 0 ? "filteredEmpty" : "networkEmpty";
}

function toNetworkSceneNotices({
  hasEmptyState,
  hasFilters,
  index,
  isFocusFallback,
  isPartial,
  scene,
}: {
  hasEmptyState: boolean;
  hasFilters: boolean;
  index: NetworkIndex;
  isFocusFallback: boolean;
  isPartial: boolean;
  scene: NetworkScene;
}): GraphPresentationNotice[] {
  if (hasEmptyState || isFocusFallback || isPartial) return [];
  if (index.totals.pairs === 0) return [hasFilters ? "networkUnlinkedFiltered" : "networkUnlinked"];
  if (scene.kind === "focus") {
    if (scene.memberIds.length < 2 || scene.connections.length > 0) return [];
    return [hasFilters ? "networkNoInternalLinksFiltered" : "networkNoInternalLinks"];
  }
  if (scene.buckets.length < 2 || scene.links.length > 0) return [];
  return [hasFilters ? "networkNoGroupLinksFiltered" : "networkNoGroupLinks"];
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
