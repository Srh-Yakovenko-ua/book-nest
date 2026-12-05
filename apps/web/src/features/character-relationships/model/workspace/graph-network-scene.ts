import type { Nullable } from "@app/shared";

import type { GraphConnection } from "./graph-connections";
import type {
  NetworkAggregateLink,
  NetworkBucket,
  NetworkIndex,
  NetworkLinkPair,
} from "./graph-network-index";

import { toNetworkAggregateLinks } from "./graph-network-index";

export type NetworkScene =
  | {
      bucket: NetworkBucket;
      connections: readonly GraphConnection[];
      kind: "focus";
      links: readonly NetworkAggregateLink[];
      memberIds: readonly string[];
      neighbors: readonly NetworkBucket[];
    }
  | {
      buckets: readonly NetworkBucket[];
      kind: "overview";
      links: readonly NetworkAggregateLink[];
    };

type FocusPairTally = {
  connectionIds: ReadonlySet<string>;
  linkPairs: readonly NetworkLinkPair[];
  pairsByNeighborId: ReadonlyMap<string, number>;
};

export function buildNetworkScene({
  focusBucketId,
  index,
}: {
  focusBucketId: Nullable<string>;
  index: NetworkIndex;
}): NetworkScene {
  const bucket = focusBucketId === null ? undefined : index.bucketById.get(focusBucketId);
  if (bucket === undefined) {
    return { buckets: index.buckets, kind: "overview", links: index.bucketLinks };
  }
  return buildFocusScene({ bucket, index });
}

export function hasMaskedNetworkLinkDetails({
  index,
  link,
}: {
  index: NetworkIndex;
  link: NetworkAggregateLink;
}): boolean {
  return link.connectionIds.some((connectionId) =>
    (index.connectionById.get(connectionId)?.edgeIds ?? []).some((edgeId) => {
      const edge = index.edgeById.get(edgeId);
      return edge !== undefined && (edge.typeHidden || edge.category === null);
    }),
  );
}

function buildFocusScene({
  bucket,
  index,
}: {
  bucket: NetworkBucket;
  index: NetworkIndex;
}): NetworkScene {
  const tally = tallyFocusPairs({ bucket, index });
  return {
    bucket,
    connections: [...tally.connectionIds]
      .sort((left, right) => left.localeCompare(right))
      .flatMap((connectionId) => {
        const connection = index.connectionById.get(connectionId);
        return connection === undefined ? [] : [connection];
      }),
    kind: "focus",
    links: toNetworkAggregateLinks(tally.linkPairs),
    memberIds: bucket.memberIds,
    neighbors: [...tally.pairsByNeighborId.entries()]
      .sort(
        ([leftId, leftPairs], [rightId, rightPairs]) =>
          rightPairs - leftPairs || leftId.localeCompare(rightId),
      )
      .flatMap(([neighborId]) => {
        const neighbor = index.bucketById.get(neighborId);
        return neighbor === undefined ? [] : [neighbor];
      }),
  };
}

function tallyFocusPairs({
  bucket,
  index,
}: {
  bucket: NetworkBucket;
  index: NetworkIndex;
}): FocusPairTally {
  const connectionIds = new Set<string>();
  const linkPairs: NetworkLinkPair[] = [];
  const pairsByNeighborId = new Map<string, number>();
  for (const memberId of bucket.memberIds) {
    for (const connectionId of index.connectionIdsByNodeId.get(memberId) ?? []) {
      const connection = index.connectionById.get(connectionId);
      if (connection === undefined) continue;
      const otherId = connection.sourceId === memberId ? connection.targetId : connection.sourceId;
      const otherBucketId = index.bucketIdByNodeId.get(otherId);
      if (otherBucketId === undefined) continue;
      if (otherBucketId === bucket.id) {
        connectionIds.add(connectionId);
        continue;
      }
      pairsByNeighborId.set(otherBucketId, (pairsByNeighborId.get(otherBucketId) ?? 0) + 1);
      linkPairs.push({ connection, leftId: memberId, rightId: otherBucketId });
    }
  }
  return { connectionIds, linkPairs, pairsByNeighborId };
}
