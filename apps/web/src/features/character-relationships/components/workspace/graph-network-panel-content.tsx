"use client";

import type { Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { assertNever } from "@/lib/assert-never";

import type { RelationshipActions } from "../../model/relationship-adapter";
import type { NetworkBucket, NetworkIndex } from "../../model/workspace/graph-network-index";
import type { GraphNetworkGroupTab } from "../../model/workspace/graph-network-panel-memory";
import type { GraphReaderKey } from "../../model/workspace/graph-workspace-request";
import type {
  GraphNetworkAggregateExplore,
  GraphNetworkAggregatePair,
} from "./graph-network-aggregate-details";
import type { GraphNetworkCharacterConnection } from "./graph-network-character-details";
import type {
  GraphNetworkGroupRelated,
  GraphNetworkOpenAggregate,
} from "./graph-network-group-links";
import type { GraphNetworkGroupMember } from "./graph-network-group-members";
import type { GraphNetworkPanelTarget } from "./graph-network-panel-target";
import type { GraphNetworkPanelMemoryView } from "./use-graph-network-panel-memory";

import { toGraphNeighborRoles } from "../../model/workspace/graph-neighbor-role";
import { toNetworkGroupLinks } from "../../model/workspace/graph-network-group-links";
import { hasMaskedNetworkLinkDetails } from "../../model/workspace/graph-network-scene";
import {
  toGraphPairEdges,
  toGraphPairSemantics,
} from "../../model/workspace/graph-person-semantics";
import { GraphConnectionDetails } from "./graph-connection-details";
import { GraphNetworkAggregateDetails } from "./graph-network-aggregate-details";
import { GraphNetworkCharacterDetails } from "./graph-network-character-details";
import { GraphNetworkGroupDetails } from "./graph-network-group-details";
import { GraphNetworkGroupSummary } from "./graph-network-group-summary";
import { GraphPersonEdgeRow } from "./graph-person-edge-row";

const PANEL_CONTENT = {
  nameLocale: "uk",
} as const;

export type GraphNetworkPanelContentProps = {
  bookId: string;
  focusBucketId: Nullable<string>;
  index: NetworkIndex;
  isCharacterOnMap: (characterId: string) => boolean;
  isPartial: boolean;
  labelOf: (bucket: NetworkBucket) => string;
  onExplore: (target: { aggregateId: string; bucketId: string }) => void;
  onExploreAround: (characterId: string) => void;
  onFindPath: (characterId: string) => void;
  onGroupTab: (tab: GraphNetworkGroupTab) => void;
  onOpenAggregate: (aggregateId: string) => void;
  onOpenConnection: (connectionId: string) => void;
  onOpenGroupMap: (bucketId: string) => void;
  onOpenGroupMembers: (bucketId: string) => void;
  onOpenTree: (characterId: string) => void;
  onPickCharacter: (characterId: string) => void;
  reader: GraphReaderKey;
  relationshipActions: RelationshipActions;
};

type PanelContentProps = GraphNetworkPanelContentProps & { memory: GraphNetworkPanelMemoryView };

export function GraphNetworkPanelContent({
  pairBackAction,
  target,
  ...props
}: PanelContentProps & {
  pairBackAction?: ReactNode;
  target: GraphNetworkPanelTarget;
}) {
  switch (target.kind) {
    case "aggregate":
      return <AggregateContent {...props} key={target.link.id} target={target} />;
    case "character":
      return <CharacterContent {...props} key={target.node.id} target={target} />;
    case "connection":
      return (
        <PairContent
          {...props}
          backAction={pairBackAction}
          key={target.connection.id}
          target={target}
        />
      );
    case "group":
      return <GroupContent {...props} key={target.bucket.id} target={target} />;
    default:
      return assertNever(target);
  }
}

function AggregateContent({
  focusBucketId,
  index,
  isPartial,
  memory,
  onExplore,
  onOpenConnection,
  target,
}: PanelContentProps & {
  target: Extract<GraphNetworkPanelTarget, { kind: "aggregate" }>;
}) {
  const { ends, link } = target;
  const firstSideId = ends.first.kind === "group" ? ends.first.bucket.id : ends.first.node.id;
  const isFirstSide = (nodeId: string) =>
    nodeId === firstSideId || index.bucketIdByNodeId.get(nodeId) === firstSideId;
  const explore = [ends.first, ends.second].flatMap((end): GraphNetworkAggregateExplore[] => {
    if (end.kind !== "group" || end.bucket.id === focusBucketId) return [];
    const bucketId = end.bucket.id;
    return [
      {
        kind: end.bucket.label.kind,
        label: end.label,
        onExplore: () => onExplore({ aggregateId: link.id, bucketId }),
      },
    ];
  });
  const pairs = link.connectionIds
    .flatMap((connectionId): GraphNetworkAggregatePair[] => {
      const connection = index.connectionById.get(connectionId);
      if (connection === undefined) return [];
      const [firstId, secondId] = isFirstSide(connection.sourceId)
        ? [connection.sourceId, connection.targetId]
        : [connection.targetId, connection.sourceId];
      const first = index.nodeById.get(firstId);
      const second = index.nodeById.get(secondId);
      if (first === undefined || second === undefined) return [];
      const edges = toGraphPairEdges({ connection, edgeById: index.edgeById });
      return [{ connectionId, edges, first, second }];
    })
    .sort(
      (left, right) =>
        left.first.displayName.localeCompare(right.first.displayName, PANEL_CONTENT.nameLocale) ||
        left.second.displayName.localeCompare(right.second.displayName, PANEL_CONTENT.nameLocale) ||
        left.connectionId.localeCompare(right.connectionId),
    );

  return (
    <GraphNetworkAggregateDetails
      ends={ends}
      explore={explore}
      hasMaskedDetails={hasMaskedNetworkLinkDetails({ index, link })}
      initial={memory.restored}
      isPartial={isPartial}
      onOpenConnection={({ connectionId, list }) => {
        memory.record({ child: { id: connectionId, kind: "connection" }, list });
        onOpenConnection(connectionId);
      }}
      pairCount={link.pairCount}
      pairs={pairs}
    />
  );
}

function CharacterContent({
  bookId,
  index,
  isPartial,
  labelOf,
  memory,
  onExploreAround,
  onFindPath,
  onOpenConnection,
  onOpenTree,
  target,
}: PanelContentProps & {
  target: Extract<GraphNetworkPanelTarget, { kind: "character" }>;
}) {
  const { node } = target;
  const groupLabelOf = (nodeId: string) => {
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
          other,
          otherGroupLabel: groupLabelOf(otherId),
          roles: toGraphNeighborRoles({ edges, selectedId: node.id }),
          semantics: toGraphPairSemantics({ connection, edgeById: index.edgeById }),
        },
      ];
    })
    .sort(
      (left, right) =>
        right.semantics.relationshipCount - left.semantics.relationshipCount ||
        left.other.displayName.localeCompare(right.other.displayName, PANEL_CONTENT.nameLocale) ||
        left.connectionId.localeCompare(right.connectionId),
    );

  return (
    <GraphNetworkCharacterDetails
      bookId={bookId}
      connections={connections}
      groupLabel={groupLabelOf(node.id)}
      isPartial={isPartial}
      listMemory={memory.characterList}
      node={node}
      onExploreAround={() => onExploreAround(node.id)}
      onFindPath={() => onFindPath(node.id)}
      onOpenConnection={onOpenConnection}
      onOpenTree={() => onOpenTree(node.id)}
    />
  );
}

function GroupContent({
  index,
  isCharacterOnMap,
  isPartial,
  labelOf,
  memory,
  onGroupTab,
  onOpenAggregate,
  onOpenGroupMap,
  onOpenGroupMembers,
  onPickCharacter,
  target,
}: PanelContentProps & {
  target: Extract<GraphNetworkPanelTarget, { kind: "group" }>;
}) {
  const { bucket } = target;
  const isFocused = target.context === "focused";
  const members = bucket.memberIds.flatMap((memberId): GraphNetworkGroupMember[] => {
    const node = index.nodeById.get(memberId);
    if (node === undefined) return [];
    return [{ isOffMap: isFocused && !isCharacterOnMap(memberId), node }];
  });
  const links = toNetworkGroupLinks({ bucketId: bucket.id, index });
  const related: GraphNetworkGroupRelated = {
    groups: links.groups.map(({ bucket: other, link }) => ({
      aggregateId: link.id,
      label: labelOf(other),
      memberCount: other.memberIds.length,
      pairCount: link.pairCount,
    })),
    ungrouped:
      links.ungrouped === null
        ? null
        : { aggregateId: links.ungrouped.link.id, pairCount: links.ungrouped.link.pairCount },
  };
  const openAggregate: GraphNetworkOpenAggregate = ({ aggregateId, list }) => {
    memory.record({ child: { id: aggregateId, kind: "aggregate" }, list });
    onOpenAggregate(aggregateId);
  };

  if (!isFocused) {
    return (
      <GraphNetworkGroupSummary
        isPartial={isPartial}
        kind={bucket.label.kind}
        members={members}
        name={target.label}
        onOpenAggregate={openAggregate}
        onOpenMap={() => onOpenGroupMap(bucket.id)}
        onOpenMembers={() => onOpenGroupMembers(bucket.id)}
        onPickCharacter={onPickCharacter}
        related={related}
        restored={memory.restored}
      />
    );
  }

  return (
    <GraphNetworkGroupDetails
      isPartial={isPartial}
      kind={bucket.label.kind}
      members={members}
      onListChange={memory.recordFocusList}
      onOpenAggregate={openAggregate}
      onOpenMember={({ characterId, list }) => {
        memory.record({ child: { id: characterId, kind: "character" }, list });
        onPickCharacter(characterId);
      }}
      onTabChange={onGroupTab}
      related={related}
      restored={memory.focusList}
      tab={target.tab}
    />
  );
}

function PairContent({
  backAction,
  bookId,
  index,
  reader,
  relationshipActions,
  target,
}: PanelContentProps & {
  backAction: ReactNode;
  target: Extract<GraphNetworkPanelTarget, { kind: "connection" }>;
}) {
  const { connection, first, second } = target;

  return (
    <GraphConnectionDetails
      actions={relationshipActions}
      backAction={backAction}
      contentKey={JSON.stringify([bookId, reader, connection.id])}
      edges={toGraphPairEdges({ connection, edgeById: index.edgeById })}
      key={connection.id}
      participants={{ first, second }}
      renderEdge={({ edge, ids }) => (
        <GraphPersonEdgeRow edge={edge} first={first} ids={ids} second={second} />
      )}
      scope={{ bookId, kind: "book" }}
    />
  );
}
