"use client";

import type { Nullable } from "@app/shared";

import { assertNever } from "@/lib/assert-never";

import type { RelationshipActions } from "../../model/relationship-adapter";
import type { NetworkBucket, NetworkIndex } from "../../model/workspace/graph-network-index";
import type { GraphReaderKey } from "../../model/workspace/graph-workspace-request";
import type { GraphGroupedConnectionsMemory } from "./graph-grouped-connections";
import type {
  GraphNetworkAggregateExplore,
  GraphNetworkAggregatePair,
} from "./graph-network-aggregate-details";
import type { GraphNetworkCharacterConnection } from "./graph-network-character-details";
import type { GraphNetworkGroupLinkItem } from "./graph-network-group-links";
import type { GraphNetworkGroupMember } from "./graph-network-group-members";
import type { GraphNetworkPanelTarget } from "./graph-network-panel-target";
import type { GraphNetworkGroupTab } from "./graph-scene-context";

import { toGraphNeighborRoles } from "../../model/workspace/graph-neighbor-role";
import { toNetworkGroupLinks } from "../../model/workspace/graph-network-group-links";
import { summarizeNetworkLink } from "../../model/workspace/graph-network-scene";
import {
  toGraphPairEdges,
  toGraphPairSemantics,
} from "../../model/workspace/graph-person-semantics";
import { GraphConnectionDetails } from "./graph-connection-details";
import { GraphNetworkAggregateDetails } from "./graph-network-aggregate-details";
import { GraphNetworkCharacterDetails } from "./graph-network-character-details";
import { GraphNetworkGroupDetails } from "./graph-network-group-details";
import { GraphPersonEdgeRow } from "./graph-person-edge-row";
import { GraphPersonPairHeader } from "./graph-person-pair-header";

const PANEL_CONTENT = {
  linkCategories: 2,
  nameLocale: "uk",
} as const;

export type GraphNetworkPanelContentProps = {
  bookId: string;
  focusBucketId: Nullable<string>;
  index: NetworkIndex;
  isCharacterOnMap: (characterId: string) => boolean;
  isConnectionOnMap: (connectionId: string) => boolean;
  labelOf: (bucket: NetworkBucket) => string;
  listMemory?: GraphGroupedConnectionsMemory;
  onExplore: (target: { aggregateId: string; bucketId: string }) => void;
  onExploreAround: (characterId: string) => void;
  onFindPath: (characterId: string) => void;
  onFocusOnMap: (characterId: string) => void;
  onGroupTab: (tab: GraphNetworkGroupTab) => void;
  onOpenAggregate: (aggregateId: string) => void;
  onOpenConnection: (connectionId: string) => void;
  onOpenGroup: (bucketId: string) => void;
  onOpenGroupMap: (bucketId: string) => void;
  onOpenTree: (characterId: string) => void;
  onPickCharacter: (characterId: string) => void;
  reader: GraphReaderKey;
  relationshipActions: RelationshipActions;
  visibleConnectionIds: ReadonlySet<string>;
};

export function GraphNetworkPanelContent({
  target,
  ...props
}: GraphNetworkPanelContentProps & { target: GraphNetworkPanelTarget }) {
  switch (target.kind) {
    case "aggregate":
      return <AggregateContent {...props} key={target.link.id} target={target} />;
    case "character":
      return <CharacterContent {...props} key={target.node.id} target={target} />;
    case "connection":
      return <PairContent {...props} key={target.connection.id} target={target} />;
    case "group":
      return <GroupContent {...props} key={target.bucket.id} target={target} />;
    default:
      return assertNever(target);
  }
}

function AggregateContent({
  index,
  labelOf,
  onExplore,
  onOpenConnection,
  target,
  visibleConnectionIds,
}: GraphNetworkPanelContentProps & {
  target: Extract<GraphNetworkPanelTarget, { kind: "aggregate" }>;
}) {
  const { link } = target;
  const summary = summarizeNetworkLink({ index, link });
  const isSourceSide = (nodeId: string) =>
    nodeId === link.sourceId || index.bucketIdByNodeId.get(nodeId) === link.sourceId;
  const explore = [link.sourceId, link.targetId].flatMap(
    (bucketId): GraphNetworkAggregateExplore[] => {
      const bucket = index.bucketById.get(bucketId);
      if (bucket === undefined) return [];
      return [
        {
          label: labelOf(bucket),
          onExplore: () => onExplore({ aggregateId: link.id, bucketId: bucket.id }),
        },
      ];
    },
  );
  const pairs = link.connectionIds.flatMap((connectionId): GraphNetworkAggregatePair[] => {
    const connection = index.connectionById.get(connectionId);
    if (connection === undefined) return [];
    const [firstId, secondId] = isSourceSide(connection.sourceId)
      ? [connection.sourceId, connection.targetId]
      : [connection.targetId, connection.sourceId];
    const first = index.nodeById.get(firstId);
    const second = index.nodeById.get(secondId);
    if (first === undefined || second === undefined) return [];
    return [
      {
        connectionId,
        first,
        second,
        semantics: toGraphPairSemantics({ connection, edgeById: index.edgeById }),
      },
    ];
  });

  return (
    <GraphNetworkAggregateDetails
      categories={summary.categories}
      edgeCount={link.edgeCount}
      explore={explore}
      hasMaskedDetails={summary.hasMaskedDetails}
      onOpenConnection={onOpenConnection}
      pairCount={link.pairCount}
      pairs={pairs}
      sourceLabel={target.sourceLabel}
      targetLabel={target.targetLabel}
      visiblePairCount={
        link.connectionIds.filter((connectionId) => visibleConnectionIds.has(connectionId)).length
      }
    />
  );
}

function CharacterContent({
  bookId,
  index,
  isCharacterOnMap,
  isConnectionOnMap,
  labelOf,
  listMemory,
  onExploreAround,
  onFindPath,
  onFocusOnMap,
  onOpenConnection,
  onOpenTree,
  target,
}: GraphNetworkPanelContentProps & {
  target: Extract<GraphNetworkPanelTarget, { kind: "character" }>;
}) {
  const { node } = target;
  const groupLabelOf = (nodeId: string) => {
    if (index.effectiveGrouping !== "group") return null;
    const bucketId = index.bucketIdByNodeId.get(nodeId);
    const bucket = bucketId === undefined ? undefined : index.bucketById.get(bucketId);
    if (bucket === undefined) return null;
    const { label } = bucket;
    if (label.kind !== "group" || label.name === null) return null;
    return labelOf(bucket);
  };
  const connections = (index.connectionIdsByNodeId.get(node.id) ?? [])
    .flatMap((connectionId): GraphNetworkCharacterConnection[] => {
      const connection = index.connectionById.get(connectionId);
      if (connection === undefined) return [];
      const otherId = connection.sourceId === node.id ? connection.targetId : connection.sourceId;
      const other = index.nodeById.get(otherId);
      if (other === undefined) return [];
      const edges = toGraphPairEdges({ connection, edgeById: index.edgeById });
      return [
        {
          connectionId,
          isOnMap: isConnectionOnMap(connectionId),
          other,
          otherGroupLabel: groupLabelOf(otherId),
          roles: toGraphNeighborRoles({ edges, selectedId: node.id }),
          semantics: toGraphPairSemantics({ connection, edgeById: index.edgeById }),
        },
      ];
    })
    .sort(
      (left, right) =>
        Number(right.isOnMap) - Number(left.isOnMap) ||
        right.semantics.relationshipCount - left.semantics.relationshipCount ||
        left.other.displayName.localeCompare(right.other.displayName, PANEL_CONTENT.nameLocale) ||
        left.connectionId.localeCompare(right.connectionId),
    );

  return (
    <GraphNetworkCharacterDetails
      bookId={bookId}
      connections={connections}
      counts={{
        pairsAvailable: connections.length,
        pairsOnMap: connections.filter((connection) => connection.isOnMap).length,
        relationsAvailable: connections.reduce(
          (sum, connection) => sum + connection.semantics.relationshipCount,
          0,
        ),
      }}
      groupLabel={groupLabelOf(node.id)}
      listMemory={listMemory}
      node={node}
      onExploreAround={() => onExploreAround(node.id)}
      onFindPath={() => onFindPath(node.id)}
      onFocusOnMap={isCharacterOnMap(node.id) ? () => onFocusOnMap(node.id) : null}
      onOpenConnection={onOpenConnection}
      onOpenTree={() => onOpenTree(node.id)}
    />
  );
}

function GroupContent({
  focusBucketId,
  index,
  isCharacterOnMap,
  labelOf,
  onGroupTab,
  onOpenAggregate,
  onOpenGroup,
  onOpenGroupMap,
  onPickCharacter,
  target,
}: GraphNetworkPanelContentProps & {
  target: Extract<GraphNetworkPanelTarget, { kind: "group" }>;
}) {
  const { bucket } = target;
  const members = bucket.memberIds.flatMap((memberId): GraphNetworkGroupMember[] => {
    const node = index.nodeById.get(memberId);
    if (node === undefined) return [];
    return [
      {
        isOnMap: isCharacterOnMap(memberId),
        node,
        pairCount: index.connectionIdsByNodeId.get(memberId)?.length ?? 0,
      },
    ];
  });
  const links = toNetworkGroupLinks({ bucketId: bucket.id, index }).map(
    ({ bucket: other, link }): GraphNetworkGroupLinkItem => ({
      aggregateId: link.id,
      bucketId: other.id,
      categories: summarizeNetworkLink({ index, link })
        .categories.slice(0, PANEL_CONTENT.linkCategories)
        .map((entry) => entry.category),
      label: labelOf(other),
      pairCount: link.pairCount,
    }),
  );

  return (
    <GraphNetworkGroupDetails
      canOpenMap={focusBucketId !== bucket.id}
      groupLabel={target.label}
      internalPairCount={index.summaryByBucketId.get(bucket.id)?.internalPairCount ?? 0}
      links={links}
      members={members}
      onOpenAggregate={onOpenAggregate}
      onOpenGroup={onOpenGroup}
      onOpenMap={() => onOpenGroupMap(bucket.id)}
      onPickCharacter={onPickCharacter}
      onTabChange={onGroupTab}
      tab={target.tab}
    />
  );
}

function PairContent({
  bookId,
  index,
  reader,
  relationshipActions,
  target,
}: GraphNetworkPanelContentProps & {
  target: Extract<GraphNetworkPanelTarget, { kind: "connection" }>;
}) {
  const { connection, first, second } = target;
  const nameOf = (id: string) => index.nodeById.get(id)?.displayName ?? "";
  const edges = toGraphPairEdges({ connection, edgeById: index.edgeById });

  return (
    <>
      <GraphPersonPairHeader
        first={first}
        nameOf={nameOf}
        second={second}
        semantics={toGraphPairSemantics({ connection, edgeById: index.edgeById })}
      />
      <div className="flex shrink-0 grow flex-col gap-4">
        <GraphConnectionDetails
          actions={relationshipActions}
          contentKey={JSON.stringify([bookId, reader, connection.id])}
          edges={edges}
          key={connection.id}
          layout="panel"
          names={{ source: first.displayName, target: second.displayName }}
          renderEdge={(edge, edgeIndex) => (
            <GraphPersonEdgeRow edge={edge} index={edgeIndex} nameOf={nameOf} />
          )}
          scope={{ bookId, kind: "book" }}
        />
      </div>
    </>
  );
}
