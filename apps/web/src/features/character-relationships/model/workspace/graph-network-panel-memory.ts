import type { Nullable } from "@app/shared";

import type { GraphReaderKey } from "./graph-workspace-request";

export const GRAPH_NETWORK_GROUP_TABS = ["members", "links"] as const;

export type GraphNetworkGroupTab = (typeof GRAPH_NETWORK_GROUP_TABS)[number];

export type GraphNetworkListSnapshot = {
  expanded: boolean;
  limit: number;
  query: string;
  rowKey: string;
  scrollTop: number;
};

export type GraphNetworkPanelEntry =
  | { id: string; kind: "aggregate" }
  | { id: string; kind: "character" }
  | { id: string; kind: "connection" }
  | { id: string; kind: "group"; tab: GraphNetworkGroupTab };

export type GraphNetworkPanelFrame = {
  child: GraphNetworkPanelEntry;
  list: GraphNetworkListSnapshot;
  parent: GraphNetworkPanelParent;
};

export type GraphNetworkPanelMemory = {
  frames: readonly GraphNetworkPanelFrame[];
  restored: Nullable<GraphNetworkPanelFrame>;
  scope: string;
};

export type GraphNetworkPanelParent = Exclude<GraphNetworkPanelEntry, { kind: "connection" }>;

export function isSameGraphNetworkPanelEntry(
  left: GraphNetworkPanelEntry,
  right: GraphNetworkPanelEntry,
): boolean {
  if (left.kind !== right.kind || left.id !== right.id) return false;
  return left.kind !== "group" || right.kind !== "group" || left.tab === right.tab;
}

export function reconcileGraphNetworkPanelMemory({
  delegatedChild,
  memory,
  scope,
  target,
}: {
  delegatedChild: Nullable<GraphNetworkPanelEntry>;
  memory: Nullable<GraphNetworkPanelMemory>;
  scope: string;
  target: Nullable<GraphNetworkPanelEntry>;
}): Nullable<GraphNetworkPanelMemory> {
  if (memory === null || target === null || memory.scope !== scope) return null;
  const top = memory.frames.at(-1);
  if (top !== undefined && isSameGraphNetworkPanelEntry(top.parent, target)) {
    return { frames: memory.frames.slice(0, -1), restored: top, scope };
  }
  const restored =
    memory.restored !== null && isSameGraphNetworkPanelEntry(memory.restored.parent, target)
      ? memory.restored
      : null;
  const isTopChild =
    top !== undefined &&
    (isSameGraphNetworkPanelEntry(top.child, target) ||
      (delegatedChild !== null && isSameGraphNetworkPanelEntry(top.child, delegatedChild)));
  if (!isTopChild && restored === null) return null;
  const frames = isTopChild || memory.frames.length === 0 ? memory.frames : [];
  if (frames === memory.frames && restored === memory.restored) return memory;
  return { frames, restored, scope };
}

export function recordGraphNetworkPanelChild({
  child,
  list,
  memory,
  parent,
  scope,
}: {
  child: GraphNetworkPanelEntry;
  list: GraphNetworkListSnapshot;
  memory: Nullable<GraphNetworkPanelMemory>;
  parent: GraphNetworkPanelParent;
  scope: string;
}): GraphNetworkPanelMemory {
  const frames = memory === null || memory.scope !== scope ? [] : memory.frames;
  return { frames: [...frames, { child, list, parent }], restored: null, scope };
}

export function toGraphNetworkPanelBackFrame({
  memory,
  target,
}: {
  memory: Nullable<GraphNetworkPanelMemory>;
  target: Nullable<GraphNetworkPanelEntry>;
}): Nullable<GraphNetworkPanelFrame> {
  const top = memory?.frames.at(-1);
  if (top === undefined || target === null) return null;
  return isSameGraphNetworkPanelEntry(top.child, target) ? top : null;
}

export function toGraphNetworkPanelParent(
  entry: GraphNetworkPanelEntry,
): Nullable<GraphNetworkPanelParent> {
  return entry.kind === "connection" ? null : entry;
}

export function toGraphNetworkPanelScope({
  bookId,
  focusBucketId,
  reader,
}: {
  bookId: string;
  focusBucketId: Nullable<string>;
  reader: GraphReaderKey;
}): string {
  return JSON.stringify(["network", bookId, reader, focusBucketId]);
}
