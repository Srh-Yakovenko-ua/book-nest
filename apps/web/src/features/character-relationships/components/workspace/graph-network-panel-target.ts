import type { CharacterGraphNodeView, Nullable } from "@app/shared";

import { assertNever } from "@/lib/assert-never";

import type { GraphConnection } from "../../model/workspace/graph-connections";
import type {
  NetworkAggregateLink,
  NetworkBucket,
  NetworkIndex,
} from "../../model/workspace/graph-network-index";
import type {
  GraphNetworkGroupTab,
  GraphNetworkPanelEntry,
} from "../../model/workspace/graph-network-panel-memory";
import type { GraphSceneSelection } from "./graph-scene-context";

export type GraphNetworkAggregateCharacterEnd = {
  kind: "character";
  label: string;
  node: CharacterGraphNodeView;
};

export type GraphNetworkAggregateEnd =
  GraphNetworkAggregateCharacterEnd | GraphNetworkAggregateGroupEnd;

export type GraphNetworkAggregateEnds =
  | {
      first: GraphNetworkAggregateCharacterEnd;
      kind: "characterGroup";
      second: GraphNetworkAggregateGroupEnd;
    }
  | {
      first: GraphNetworkAggregateGroupEnd;
      kind: "groups";
      second: GraphNetworkAggregateGroupEnd;
    };

export type GraphNetworkAggregateGroupEnd = {
  bucket: NetworkBucket;
  kind: "group";
  label: string;
};

export type GraphNetworkGroupContext = "focused" | "short";

export type GraphNetworkPanelTarget =
  | {
      bucket: NetworkBucket;
      context: GraphNetworkGroupContext;
      kind: "group";
      label: string;
      tab: GraphNetworkGroupTab;
    }
  | {
      connection: GraphConnection;
      first: CharacterGraphNodeView;
      kind: "connection";
      second: CharacterGraphNodeView;
    }
  | {
      ends: GraphNetworkAggregateEnds;
      kind: "aggregate";
      link: NetworkAggregateLink;
    }
  | {
      kind: "character";
      node: CharacterGraphNodeView;
    };

export function toGraphNetworkPanelEntry(target: GraphNetworkPanelTarget): GraphNetworkPanelEntry {
  switch (target.kind) {
    case "aggregate":
      return { id: target.link.id, kind: "aggregate" };
    case "character":
      return { id: target.node.id, kind: "character" };
    case "connection":
      return { id: target.connection.id, kind: "connection" };
    case "group":
      return { id: target.bucket.id, kind: "group", tab: target.tab };
    default:
      return assertNever(target);
  }
}

export function toGraphNetworkPanelTarget({
  focusBucketId,
  index,
  labelOf,
  linkById,
  selection,
}: {
  focusBucketId: Nullable<string>;
  index: NetworkIndex;
  labelOf: (bucket: NetworkBucket) => string;
  linkById: ReadonlyMap<string, NetworkAggregateLink>;
  selection: GraphSceneSelection;
}): Nullable<GraphNetworkPanelTarget> {
  if (selection === null) return null;
  switch (selection.kind) {
    case "aggregate": {
      const link = linkById.get(selection.id);
      if (link === undefined) return null;
      const ends = toAggregateEnds({ focusBucketId, index, labelOf, link });
      return ends === null ? null : { ends, kind: "aggregate", link };
    }
    case "character": {
      const node = index.nodeById.get(selection.id);
      return node === undefined ? null : { kind: "character", node };
    }
    case "connection": {
      const connection = index.connectionById.get(selection.id);
      const first = connection === undefined ? undefined : index.nodeById.get(connection.sourceId);
      const second = connection === undefined ? undefined : index.nodeById.get(connection.targetId);
      if (connection === undefined || first === undefined || second === undefined) return null;
      return { connection, first, kind: "connection", second };
    }
    case "group": {
      const bucket = index.bucketById.get(selection.id);
      if (bucket === undefined) return null;
      return {
        bucket,
        context: bucket.id === focusBucketId ? "focused" : "short",
        kind: "group",
        label: labelOf(bucket),
        tab: selection.tab,
      };
    }
    default:
      return assertNever(selection);
  }
}

function toAggregateEnd({
  id,
  index,
  labelOf,
}: {
  id: string;
  index: NetworkIndex;
  labelOf: (bucket: NetworkBucket) => string;
}): Nullable<GraphNetworkAggregateEnd> {
  const bucket = index.bucketById.get(id);
  if (bucket !== undefined) return { bucket, kind: "group", label: labelOf(bucket) };
  const node = index.nodeById.get(id);
  return node === undefined ? null : { kind: "character", label: node.displayName, node };
}

function toAggregateEnds({
  focusBucketId,
  index,
  labelOf,
  link,
}: {
  focusBucketId: Nullable<string>;
  index: NetworkIndex;
  labelOf: (bucket: NetworkBucket) => string;
  link: NetworkAggregateLink;
}): Nullable<GraphNetworkAggregateEnds> {
  const source = toAggregateEnd({ id: link.sourceId, index, labelOf });
  const target = toAggregateEnd({ id: link.targetId, index, labelOf });
  if (source === null || target === null) return null;
  if (source.kind === "character") {
    if (target.kind === "character") return null;
    return { first: source, kind: "characterGroup", second: target };
  }
  if (target.kind === "character") {
    return { first: target, kind: "characterGroup", second: source };
  }
  if (target.bucket.id === focusBucketId) {
    return { first: target, kind: "groups", second: source };
  }
  return { first: source, kind: "groups", second: target };
}
