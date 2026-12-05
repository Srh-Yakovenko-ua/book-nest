import type {
  CharacterGraphClusterView,
  CharacterGraphEdgeView,
  CharacterGraphNodeView,
  CharacterGraphView,
  Nullable,
} from "@app/shared";

import type { GraphConnection } from "./graph-connections";

import { toGraphConnections } from "./graph-connections";

export type NetworkAggregateLink = {
  connectionIds: readonly string[];
  edgeCount: number;
  id: string;
  pairCount: number;
  sourceId: string;
  targetId: string;
};

export type NetworkBucket = {
  id: string;
  key: string;
  label: NetworkBucketLabel;
  memberIds: readonly string[];
};

export type NetworkBucketLabel = { kind: "group"; name: Nullable<string> } | { kind: "ungrouped" };

export type NetworkBucketSummary = {
  externalPairCount: number;
  internalPairCount: number;
  isLinkedToUngrouped: boolean;
  linkedGroupCount: number;
};

export type NetworkIndex = {
  bucketById: ReadonlyMap<string, NetworkBucket>;
  bucketIdByNodeId: ReadonlyMap<string, string>;
  bucketLinks: readonly NetworkAggregateLink[];
  buckets: readonly NetworkBucket[];
  connectionById: ReadonlyMap<string, GraphConnection>;
  connectionIdsByNodeId: ReadonlyMap<string, readonly string[]>;
  connections: readonly GraphConnection[];
  edgeById: ReadonlyMap<string, CharacterGraphEdgeView>;
  nodeById: ReadonlyMap<string, CharacterGraphNodeView>;
  summaryByBucketId: ReadonlyMap<string, NetworkBucketSummary>;
  totals: { characters: number; groups: number; pairs: number; relations: number };
};

export type NetworkLinkPair = { connection: GraphConnection; leftId: string; rightId: string };

type BucketDraft = { key: string; label: NetworkBucketLabel; memberIds: string[] };

type LinkDraft = { connections: GraphConnection[]; firstId: string; id: string; secondId: string };

type PairTally = {
  externalPairsByNodeId: ReadonlyMap<string, number>;
  internalPairsByBucketId: ReadonlyMap<string, number>;
  linkPairs: readonly NetworkLinkPair[];
};

const NETWORK_INDEX = {
  aggregatePrefix: "aggregate",
  clusterPrefix: "cluster",
  groupSegment: "group",
  nameLocale: "uk",
  ungroupedKey: "none",
} as const;

export function buildNetworkIndex({ graph }: { graph: CharacterGraphView }): NetworkIndex {
  const nodeById = new Map(graph.nodes.map((node) => [node.id, node]));
  const edges = graph.edges.filter(
    (edge) => nodeById.has(edge.source) && nodeById.has(edge.target),
  );
  const connections = toGraphConnections(edges);
  const connectionIdsByNodeId = toConnectionIdsByNodeId(connections);
  const drafts = toGroupDrafts({ clusters: graph.clusters, nodes: [...nodeById.values()] });
  const bucketIdByNodeId = new Map<string, string>();
  for (const draft of drafts) {
    const bucketId = toNetworkBucketId(draft.key);
    for (const memberId of draft.memberIds) bucketIdByNodeId.set(memberId, bucketId);
  }
  const tally = tallyPairs({ bucketIdByNodeId, connections });
  const compareMembers = toMemberComparator({
    connectionIdsByNodeId,
    externalPairsByNodeId: tally.externalPairsByNodeId,
    nodeById,
  });
  const buckets = drafts
    .map((draft): NetworkBucket => ({
      id: toNetworkBucketId(draft.key),
      key: draft.key,
      label: draft.label,
      memberIds: [...draft.memberIds].sort(compareMembers),
    }))
    .sort(
      (left, right) =>
        right.memberIds.length - left.memberIds.length || left.id.localeCompare(right.id),
    );
  const bucketLinks = toNetworkAggregateLinks(tally.linkPairs);

  return {
    bucketById: new Map(buckets.map((bucket) => [bucket.id, bucket])),
    bucketIdByNodeId,
    bucketLinks,
    buckets,
    connectionById: new Map(connections.map((connection) => [connection.id, connection])),
    connectionIdsByNodeId,
    connections,
    edgeById: new Map(edges.map((edge) => [edge.id, edge])),
    nodeById,
    summaryByBucketId: toBucketSummaries({
      bucketLinks,
      buckets,
      internalPairsByBucketId: tally.internalPairsByBucketId,
    }),
    totals: {
      characters: nodeById.size,
      groups: buckets.filter((bucket) => bucket.label.kind === "group").length,
      pairs: connections.length,
      relations: countEdges(connections),
    },
  };
}

export function isNetworkClusterId(id: string): boolean {
  return id.startsWith(`${NETWORK_INDEX.clusterPrefix}:`);
}

export function isNetworkUngroupedKey(key: string): boolean {
  return key === NETWORK_INDEX.ungroupedKey;
}

export function toNetworkAggregateLinks(pairs: readonly NetworkLinkPair[]): NetworkAggregateLink[] {
  const draftById = new Map<string, LinkDraft>();
  for (const { connection, leftId, rightId } of pairs) {
    const [firstId, secondId] = leftId < rightId ? [leftId, rightId] : [rightId, leftId];
    const id = `${NETWORK_INDEX.aggregatePrefix}:${firstId}:${secondId}`;
    const draft: LinkDraft = draftById.get(id) ?? { connections: [], firstId, id, secondId };
    draft.connections.push(connection);
    draftById.set(id, draft);
  }
  return [...draftById.values()]
    .map((draft): NetworkAggregateLink => ({
      connectionIds: draft.connections
        .map((connection) => connection.id)
        .sort((left, right) => left.localeCompare(right)),
      edgeCount: countEdges(draft.connections),
      id: draft.id,
      pairCount: draft.connections.length,
      sourceId: draft.firstId,
      targetId: draft.secondId,
    }))
    .sort((left, right) => left.id.localeCompare(right.id));
}

export function toNetworkBucketId(key: string): string {
  return `${NETWORK_INDEX.clusterPrefix}:${NETWORK_INDEX.groupSegment}:${key}`;
}

export function toNetworkGroupKeyOf(
  clusters: readonly CharacterGraphClusterView[],
): (node: Pick<CharacterGraphNodeView, "clusterId">) => string {
  const groupIds = new Set(
    clusters.flatMap((cluster) => (cluster.kind === "group" ? [cluster.id] : [])),
  );
  return ({ clusterId }) =>
    clusterId !== null && groupIds.has(clusterId)
      ? clusterId.toLowerCase()
      : NETWORK_INDEX.ungroupedKey;
}

function countEdges(connections: readonly GraphConnection[]): number {
  return connections.reduce((sum, connection) => sum + connection.edgeIds.length, 0);
}

function tallyPairs({
  bucketIdByNodeId,
  connections,
}: {
  bucketIdByNodeId: ReadonlyMap<string, string>;
  connections: readonly GraphConnection[];
}): PairTally {
  const externalPairsByNodeId = new Map<string, number>();
  const internalPairsByBucketId = new Map<string, number>();
  const linkPairs: NetworkLinkPair[] = [];
  for (const connection of connections) {
    const sourceBucketId = bucketIdByNodeId.get(connection.sourceId);
    const targetBucketId = bucketIdByNodeId.get(connection.targetId);
    if (sourceBucketId === undefined || targetBucketId === undefined) continue;
    if (sourceBucketId === targetBucketId) {
      internalPairsByBucketId.set(
        sourceBucketId,
        (internalPairsByBucketId.get(sourceBucketId) ?? 0) + 1,
      );
      continue;
    }
    for (const nodeId of [connection.sourceId, connection.targetId]) {
      externalPairsByNodeId.set(nodeId, (externalPairsByNodeId.get(nodeId) ?? 0) + 1);
    }
    linkPairs.push({ connection, leftId: sourceBucketId, rightId: targetBucketId });
  }
  return { externalPairsByNodeId, internalPairsByBucketId, linkPairs };
}

function toBucketSummaries({
  bucketLinks,
  buckets,
  internalPairsByBucketId,
}: {
  bucketLinks: readonly NetworkAggregateLink[];
  buckets: readonly NetworkBucket[];
  internalPairsByBucketId: ReadonlyMap<string, number>;
}): Map<string, NetworkBucketSummary> {
  const kindById = new Map(buckets.map((bucket) => [bucket.id, bucket.label.kind]));
  const externalPairs = new Map<string, number>();
  const linkedGroups = new Map<string, number>();
  const linkedToUngrouped = new Set<string>();
  const recordLink = ({
    bucketId,
    otherId,
    pairCount,
  }: {
    bucketId: string;
    otherId: string;
    pairCount: number;
  }) => {
    externalPairs.set(bucketId, (externalPairs.get(bucketId) ?? 0) + pairCount);
    if (kindById.get(otherId) === "ungrouped") {
      linkedToUngrouped.add(bucketId);
      return;
    }
    linkedGroups.set(bucketId, (linkedGroups.get(bucketId) ?? 0) + 1);
  };
  for (const link of bucketLinks) {
    recordLink({ bucketId: link.sourceId, otherId: link.targetId, pairCount: link.pairCount });
    recordLink({ bucketId: link.targetId, otherId: link.sourceId, pairCount: link.pairCount });
  }
  return new Map(
    buckets.map((bucket): [string, NetworkBucketSummary] => [
      bucket.id,
      {
        externalPairCount: externalPairs.get(bucket.id) ?? 0,
        internalPairCount: internalPairsByBucketId.get(bucket.id) ?? 0,
        isLinkedToUngrouped: linkedToUngrouped.has(bucket.id),
        linkedGroupCount: linkedGroups.get(bucket.id) ?? 0,
      },
    ]),
  );
}

function toConnectionIdsByNodeId(connections: readonly GraphConnection[]): Map<string, string[]> {
  const idsByNodeId = new Map<string, string[]>();
  for (const connection of connections) {
    for (const nodeId of [connection.sourceId, connection.targetId]) {
      const ids = idsByNodeId.get(nodeId) ?? [];
      ids.push(connection.id);
      idsByNodeId.set(nodeId, ids);
    }
  }
  return idsByNodeId;
}

function toGroupDrafts({
  clusters,
  nodes,
}: {
  clusters: readonly CharacterGraphClusterView[];
  nodes: readonly CharacterGraphNodeView[];
}): BucketDraft[] {
  const nameByKey = new Map<string, Nullable<string>>();
  for (const cluster of clusters) {
    if (cluster.kind === "group") nameByKey.set(cluster.id.toLowerCase(), cluster.name);
  }
  const groupKeyOf = toNetworkGroupKeyOf(clusters);
  const draftByKey = new Map<string, BucketDraft>();
  for (const node of nodes) {
    const key = groupKeyOf(node);
    const name = nameByKey.get(key);
    const draft: BucketDraft = draftByKey.get(key) ?? {
      key,
      label: name === undefined ? { kind: "ungrouped" } : { kind: "group", name },
      memberIds: [],
    };
    draft.memberIds.push(node.id);
    draftByKey.set(key, draft);
  }
  return [...draftByKey.values()];
}

function toMemberComparator({
  connectionIdsByNodeId,
  externalPairsByNodeId,
  nodeById,
}: {
  connectionIdsByNodeId: ReadonlyMap<string, readonly string[]>;
  externalPairsByNodeId: ReadonlyMap<string, number>;
  nodeById: ReadonlyMap<string, CharacterGraphNodeView>;
}): (left: string, right: string) => number {
  const pairsOf = (id: string) => connectionIdsByNodeId.get(id)?.length ?? 0;
  const externalPairsOf = (id: string) => externalPairsByNodeId.get(id) ?? 0;
  const nameOf = (id: string) => nodeById.get(id)?.displayName ?? "";
  return (left, right) =>
    pairsOf(right) - pairsOf(left) ||
    externalPairsOf(right) - externalPairsOf(left) ||
    nameOf(left).localeCompare(nameOf(right), NETWORK_INDEX.nameLocale) ||
    left.localeCompare(right);
}
