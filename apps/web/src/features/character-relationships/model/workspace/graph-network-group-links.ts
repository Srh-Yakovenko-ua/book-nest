import type { Nullable } from "@app/shared";

import type { NetworkAggregateLink, NetworkBucket, NetworkIndex } from "./graph-network-index";

export type NetworkGroupLink = { bucket: NetworkBucket; link: NetworkAggregateLink };

export type NetworkGroupLinks = {
  groups: readonly NetworkGroupLink[];
  ungrouped: Nullable<NetworkGroupLink>;
};

export function toNetworkGroupLinks({
  bucketId,
  index,
}: {
  bucketId: string;
  index: NetworkIndex;
}): NetworkGroupLinks {
  const orderById = new Map(index.buckets.map((bucket, order) => [bucket.id, order] as const));
  const orderOf = (id: string) => orderById.get(id) ?? index.buckets.length;
  const links = index.bucketLinks
    .flatMap((link): NetworkGroupLink[] => {
      if (link.sourceId !== bucketId && link.targetId !== bucketId) return [];
      const otherId = link.sourceId === bucketId ? link.targetId : link.sourceId;
      const bucket = index.bucketById.get(otherId);
      return bucket === undefined ? [] : [{ bucket, link }];
    })
    .sort(
      (left, right) =>
        right.link.pairCount - left.link.pairCount ||
        orderOf(left.bucket.id) - orderOf(right.bucket.id),
    );
  return {
    groups: links.filter(({ bucket }) => bucket.label.kind === "group"),
    ungrouped: links.find(({ bucket }) => bucket.label.kind === "ungrouped") ?? null,
  };
}
