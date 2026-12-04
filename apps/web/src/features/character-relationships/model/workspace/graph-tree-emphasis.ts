import type { Nullable } from "@app/shared";

import type { GraphConnection } from "./graph-connections";

export type GraphTreeEmphasis = {
  characterIds: ReadonlySet<string>;
  connectionId: string;
  isPinned: boolean;
};

type TreeEmphasisConnection = Pick<GraphConnection, "id" | "sourceId" | "targetId">;

export function toGraphTreeEmphasis({
  connections,
  hoveredId,
  selection,
}: {
  connections: readonly TreeEmphasisConnection[];
  hoveredId: Nullable<string>;
  selection: Nullable<{ id: string; kind: string }>;
}): Nullable<GraphTreeEmphasis> {
  const pinnedId = selection?.kind === "connection" ? selection.id : null;
  const pinned = connections.find((connection) => connection.id === pinnedId);
  if (pinned !== undefined) return toEmphasis({ connection: pinned, isPinned: true });
  if (hoveredId === null) return null;
  const hovered = connections.find((connection) => connection.id === hoveredId);
  return hovered === undefined ? null : toEmphasis({ connection: hovered, isPinned: false });
}

function toEmphasis({
  connection,
  isPinned,
}: {
  connection: TreeEmphasisConnection;
  isPinned: boolean;
}): GraphTreeEmphasis {
  return {
    characterIds: new Set([connection.sourceId, connection.targetId]),
    connectionId: connection.id,
    isPinned,
  };
}
