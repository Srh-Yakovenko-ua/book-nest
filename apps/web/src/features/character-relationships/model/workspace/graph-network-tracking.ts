import type { Nullable } from "@app/shared";

import type { NetworkBucket, NetworkIndex } from "./graph-network-index";

export type NetworkTrackedGroup = { bucketId: string; memberKey: string };

const NETWORK_TRACKING = {
  separator: ",",
} as const;

export function findRecomposedNetworkGroups({
  index,
  tracked,
}: {
  index: NetworkIndex;
  tracked: readonly NetworkTrackedGroup[];
}): ReadonlySet<string> {
  return new Set(
    tracked.flatMap((group) => {
      const bucket = index.bucketById.get(group.bucketId);
      if (bucket === undefined) return [];
      return toMemberKey(bucket) === group.memberKey ? [] : [group.bucketId];
    }),
  );
}

export function isSameNetworkTracking({
  left,
  right,
}: {
  left: readonly NetworkTrackedGroup[];
  right: readonly NetworkTrackedGroup[];
}): boolean {
  return (
    left.length === right.length &&
    left.every(
      (group, order) =>
        group.bucketId === right[order]?.bucketId && group.memberKey === right[order]?.memberKey,
    )
  );
}

export function toNetworkTrackedGroups({
  bucketIds,
  index,
}: {
  bucketIds: readonly Nullable<string>[];
  index: NetworkIndex;
}): NetworkTrackedGroup[] {
  if (index.effectiveGrouping !== "components") return [];
  const unique = [...new Set(bucketIds)].sort((left, right) =>
    (left ?? "").localeCompare(right ?? ""),
  );
  return unique.flatMap((bucketId) => {
    const bucket = bucketId === null ? undefined : index.bucketById.get(bucketId);
    return bucket === undefined ? [] : [{ bucketId: bucket.id, memberKey: toMemberKey(bucket) }];
  });
}

function toMemberKey(bucket: NetworkBucket): string {
  return [...bucket.memberIds]
    .sort((left, right) => left.localeCompare(right))
    .join(NETWORK_TRACKING.separator);
}
