import type {
  BookCharacterImportance,
  CharacterGraphNodeView,
  CharacterGraphView,
  Nullable,
} from "@app/shared";

import { BOOK_CHARACTER_UNSPECIFIED } from "@app/shared";

import type { NetworkBucket, NetworkBucketLabel, NetworkIndex } from "./graph-network-index";
import type { GraphNetworkFilters, GraphNetworkFilterValues } from "./graph-workspace-params";

import { isNetworkUngroupedKey, toNetworkGroupKeyOf } from "./graph-network-index";
import { countGraphWorkspaceFilters } from "./graph-workspace-params";

const NETWORK_FILTERS = {
  kinds: ["relationships", "groups", "roles"],
  locale: "uk",
} as const;

export type NetworkBlockedTarget =
  { bucket: NetworkBucket; kind: "group" } | { kind: "character"; node: CharacterGraphNodeView };

export type NetworkFilterKind = (typeof NETWORK_FILTERS.kinds)[number];

export type NetworkGroupFilterOption = { key: string; label: string };

export function filterNetworkGraph({
  filters,
  graph,
}: {
  filters: GraphNetworkFilters;
  graph: CharacterGraphView;
}): CharacterGraphView {
  const { networkGroups, networkRoles } = filters;
  if (networkGroups.length === 0 && networkRoles.length === 0) return graph;
  const groupKeyOf = toNetworkGroupKeyOf(graph.clusters);
  const nodes = graph.nodes.filter(
    (node) =>
      (networkGroups.length === 0 || networkGroups.includes(groupKeyOf(node))) &&
      (networkRoles.length === 0 || networkRoles.includes(toNetworkRole(node))),
  );
  const retainedIds = new Set(nodes.map((node) => node.id));
  const sizeByClusterId = new Map<string, number>();
  for (const { clusterId } of nodes) {
    if (clusterId === null) continue;
    sizeByClusterId.set(clusterId, (sizeByClusterId.get(clusterId) ?? 0) + 1);
  }
  return {
    ...graph,
    clusters: graph.clusters.flatMap((cluster) => {
      const size = sizeByClusterId.get(cluster.id) ?? 0;
      return size === 0 ? [] : [{ ...cluster, size }];
    }),
    edges: graph.edges.filter(
      (edge) => retainedIds.has(edge.source) && retainedIds.has(edge.target),
    ),
    nodes,
  };
}

export function toNetworkBlockingFilters({
  fetchedIds,
  filters,
  scope,
  target,
}: {
  fetchedIds: Nullable<ReadonlySet<string>>;
  filters: GraphNetworkFilterValues;
  scope: NetworkIndex;
  target: NetworkBlockedTarget;
}): NetworkFilterKind[] {
  const { networkGroups, networkRoles } = filters;
  const isActive: Record<NetworkFilterKind, boolean> = {
    groups: networkGroups.length > 0,
    relationships: countGraphWorkspaceFilters(filters) > 0,
    roles: networkRoles.length > 0,
  };
  const members = toTargetMembers({ scope, target });
  const isFetched = (node: CharacterGraphNodeView) =>
    !isActive.relationships || (fetchedIds?.has(node.id) ?? false);
  const fitsRoles = (node: CharacterGraphNodeView) =>
    !isActive.roles || networkRoles.includes(toNetworkRole(node));
  const reachable = members.filter(isFetched);
  const fitting = members.filter(fitsRoles);
  const isReachableAsIs = reachable.some(fitsRoles);
  const groupKey = toTargetGroupKey({ scope, target });
  const blocks: Record<NetworkFilterKind, boolean> = {
    groups: isActive.groups && (groupKey === null || !networkGroups.includes(groupKey)),
    relationships:
      isActive.relationships && !isReachableAsIs && (fitting.length > 0 || reachable.length === 0),
    roles: isActive.roles && !isReachableAsIs && fitting.length === 0,
  };
  const kinds = NETWORK_FILTERS.kinds.filter((kind) => blocks[kind]);
  return kinds.length > 0 ? kinds : NETWORK_FILTERS.kinds.filter((kind) => isActive[kind]);
}

export function toNetworkGroupFilterOptions({
  labelOf,
  scopes,
  selected,
}: {
  labelOf: (label: NetworkBucketLabel) => string;
  scopes: readonly NetworkIndex[];
  selected: readonly string[];
}): NetworkGroupFilterOption[] {
  const labelByKey = new Map<string, NetworkBucketLabel>();
  for (const { buckets } of scopes) {
    for (const bucket of buckets) {
      if (!labelByKey.has(bucket.key)) labelByKey.set(bucket.key, bucket.label);
    }
  }
  for (const key of selected) {
    if (labelByKey.has(key)) continue;
    labelByKey.set(
      key,
      isNetworkUngroupedKey(key) ? { kind: "ungrouped" } : { kind: "group", name: null },
    );
  }
  return [...labelByKey]
    .map(([key, label]) => ({
      isUngrouped: label.kind === "ungrouped",
      key,
      label: labelOf(label),
    }))
    .sort(
      (left, right) =>
        Number(left.isUngrouped) - Number(right.isUngrouped) ||
        left.label.localeCompare(right.label, NETWORK_FILTERS.locale) ||
        left.key.localeCompare(right.key),
    )
    .map(({ key, label }) => ({ key, label }));
}

export function toNetworkRole(
  node: Pick<CharacterGraphNodeView, "importance">,
): BookCharacterImportance {
  return node.importance ?? BOOK_CHARACTER_UNSPECIFIED.importance;
}

export function withoutNetworkFilters({
  filters,
  kinds,
}: {
  filters: GraphNetworkFilterValues;
  kinds: readonly NetworkFilterKind[];
}): GraphNetworkFilterValues {
  const clears = (kind: NetworkFilterKind) => kinds.includes(kind);
  return {
    categories: clears("relationships") ? [] : filters.categories,
    networkGroups: clears("groups") ? [] : filters.networkGroups,
    networkRoles: clears("roles") ? [] : filters.networkRoles,
    types: clears("relationships") ? [] : filters.types,
  };
}

function toTargetGroupKey({
  scope,
  target,
}: {
  scope: NetworkIndex;
  target: NetworkBlockedTarget;
}): Nullable<string> {
  if (target.kind === "group") return target.bucket.key;
  const bucketId = scope.bucketIdByNodeId.get(target.node.id);
  return (bucketId === undefined ? undefined : scope.bucketById.get(bucketId)?.key) ?? null;
}

function toTargetMembers({
  scope,
  target,
}: {
  scope: NetworkIndex;
  target: NetworkBlockedTarget;
}): CharacterGraphNodeView[] {
  if (target.kind === "character") return [target.node];
  return target.bucket.memberIds.flatMap((memberId) => {
    const node = scope.nodeById.get(memberId);
    return node === undefined ? [] : [node];
  });
}
