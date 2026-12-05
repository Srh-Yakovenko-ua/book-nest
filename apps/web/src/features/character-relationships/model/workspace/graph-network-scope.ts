import type { Nullable } from "@app/shared";

import type { NetworkBucket, NetworkIndex } from "./graph-network-index";
import type { GraphWorkspaceSceneData } from "./graph-workspace-request";

import { buildNetworkIndex } from "./graph-network-index";

export type NetworkFocusState =
  | { bucket: NetworkBucket; kind: "filteredEmpty" }
  | { bucket: NetworkBucket; kind: "present" }
  | { kind: "confirmedMissing" }
  | { kind: "none" }
  | { kind: "unconfirmed"; reason: NetworkFocusUnconfirmedReason };

export type NetworkFocusUnconfirmedReason =
  { kind: "error"; retry: () => void } | { kind: "loading" } | { kind: "partial" };

export type NetworkGroupsAvailability = "none" | "some" | "unknown";

export type NetworkUnfilteredScope =
  | { index: NetworkIndex; isRefreshing: boolean; kind: "complete" }
  | { index: NetworkIndex; kind: "provisional" }
  | { kind: "failed"; retry: () => void }
  | { kind: "pending" };

export function toNetworkFocusState({
  bucketId,
  filtered,
  unfiltered,
}: {
  bucketId: Nullable<string>;
  filtered: NetworkIndex;
  unfiltered: NetworkUnfilteredScope;
}): NetworkFocusState {
  if (bucketId === null) return { kind: "none" };
  const bucket = filtered.bucketById.get(bucketId);
  if (bucket !== undefined) return { bucket, kind: "present" };
  if (unfiltered.kind === "pending") return { kind: "unconfirmed", reason: { kind: "loading" } };
  if (unfiltered.kind === "failed") {
    return { kind: "unconfirmed", reason: { kind: "error", retry: unfiltered.retry } };
  }
  const allowed = unfiltered.index.bucketById.get(bucketId);
  if (allowed !== undefined) return { bucket: allowed, kind: "filteredEmpty" };
  if (unfiltered.kind === "provisional") {
    return { kind: "unconfirmed", reason: { kind: "partial" } };
  }
  if (unfiltered.isRefreshing) return { kind: "unconfirmed", reason: { kind: "loading" } };
  return { kind: "confirmedMissing" };
}

export function toNetworkGroupsAvailability(
  scope: NetworkUnfilteredScope,
): NetworkGroupsAvailability {
  if (scope.kind === "pending" || scope.kind === "failed") return "unknown";
  if (scope.index.totals.groups > 0) return "some";
  const isConfirmedEmpty = scope.kind === "complete" && scope.index.totals.characters > 0;
  return isConfirmedEmpty ? "none" : "unknown";
}

export function toNetworkUnfilteredScope({
  data,
  isError,
  isRefreshing,
  isSettled,
  retry,
}: {
  data: GraphWorkspaceSceneData | undefined;
  isError: boolean;
  isRefreshing: boolean;
  isSettled: boolean;
  retry: () => void;
}): NetworkUnfilteredScope {
  if (data?.kind !== "graph") return isError ? { kind: "failed", retry } : { kind: "pending" };
  const index = buildNetworkIndex({ graph: data.graph });
  const isComplete = isSettled && !data.graph.hiddenContent.truncated;
  return isComplete ? { index, isRefreshing, kind: "complete" } : { index, kind: "provisional" };
}
