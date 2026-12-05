import type { Nullable } from "@app/shared";

import type {
  GraphNetworkListSnapshot,
  GraphNetworkPanelEntry,
} from "./graph-network-panel-memory";

import { isSameGraphNetworkPanelEntry } from "./graph-network-panel-memory";

export type GraphNetworkFocusList = {
  group: GraphNetworkGroupEntry;
  list: Nullable<GraphNetworkListSnapshot>;
};

export type GraphNetworkFocusLists = {
  current: Nullable<GraphNetworkFocusList>;
  pending: Nullable<GraphNetworkFocusList>;
  saved: Readonly<Record<string, GraphNetworkFocusList>>;
  scope: string;
};

export type GraphNetworkFocusMemory = {
  restore: GraphNetworkFocusRestore;
  scope: string;
  snapshots: Readonly<Record<string, GraphNetworkFocusSnapshot>>;
};

export type GraphNetworkGroupEntry = Extract<GraphNetworkPanelEntry, { kind: "group" }>;

type GraphNetworkFocusRestore =
  { focusKey: string; kind: "pending" } | { kind: "applied" } | { kind: "none" };

type GraphNetworkFocusSettlement = {
  memory: GraphNetworkFocusMemory;
  restored: Nullable<GraphNetworkFocusSnapshot>;
};

type GraphNetworkFocusSnapshot = { selection: Nullable<GraphNetworkPanelEntry> };

export function createGraphNetworkFocusLists(scope: string): GraphNetworkFocusLists {
  return { current: null, pending: null, saved: {}, scope };
}

export function createGraphNetworkFocusMemory(scope: string): GraphNetworkFocusMemory {
  return { restore: { kind: "none" }, scope, snapshots: {} };
}

export function leaveGraphNetworkFocus({
  from,
  memory,
  scope,
  selection,
  to,
  via,
}: {
  from: Nullable<string>;
  memory: GraphNetworkFocusMemory;
  scope: string;
  selection: Nullable<GraphNetworkPanelEntry>;
  to: Nullable<string>;
  via: "explicit" | "history";
}): GraphNetworkFocusMemory {
  const kept = memory.scope === scope ? memory : createGraphNetworkFocusMemory(scope);
  if (from === to) return kept;
  const snapshots = from === null ? kept.snapshots : { ...kept.snapshots, [from]: { selection } };
  if (via === "explicit" || to === null || snapshots[to] === undefined) {
    return { restore: { kind: "none" }, scope, snapshots };
  }
  return { restore: { focusKey: to, kind: "pending" }, scope, snapshots };
}

export function reconcileGraphNetworkFocusLists({
  group,
  isRestored,
  lists,
  scope,
  seed,
}: {
  group: Nullable<GraphNetworkGroupEntry>;
  isRestored: boolean;
  lists: GraphNetworkFocusLists;
  scope: string;
  seed: Nullable<GraphNetworkListSnapshot>;
}): GraphNetworkFocusLists {
  const entered = lists.scope === scope ? lists : enterFocusScope({ isRestored, lists, scope });
  return showFocusedGroup({ group, lists: entered, seed });
}

export function recordGraphNetworkFocusList({
  group,
  list,
  lists,
}: {
  group: GraphNetworkGroupEntry;
  list: GraphNetworkListSnapshot;
  lists: GraphNetworkFocusLists;
}): GraphNetworkFocusLists {
  const { current } = lists;
  if (current === null || !isSameGraphNetworkPanelEntry(current.group, group)) return lists;
  return { ...lists, current: { group: current.group, list } };
}

export function settleGraphNetworkFocusRestore({
  focusKey,
  isRestorable,
  memory,
  scope,
}: {
  focusKey: Nullable<string>;
  isRestorable: (selection: GraphNetworkPanelEntry) => boolean;
  memory: GraphNetworkFocusMemory;
  scope: string;
}): GraphNetworkFocusSettlement {
  if (memory.scope !== scope) {
    return { memory: createGraphNetworkFocusMemory(scope), restored: null };
  }
  const { restore } = memory;
  if (restore.kind !== "pending") return { memory, restored: null };
  const snapshot = restore.focusKey === focusKey ? memory.snapshots[restore.focusKey] : undefined;
  const selection = snapshot?.selection ?? null;
  if (snapshot === undefined || (selection !== null && !isRestorable(selection))) {
    return { memory: { ...memory, restore: { kind: "none" } }, restored: null };
  }
  return { memory: { ...memory, restore: { kind: "applied" } }, restored: snapshot };
}

function enterFocusScope({
  isRestored,
  lists,
  scope,
}: {
  isRestored: boolean;
  lists: GraphNetworkFocusLists;
  scope: string;
}): GraphNetworkFocusLists {
  const others = Object.fromEntries(
    Object.entries(lists.saved).filter(([savedScope]) => savedScope !== lists.scope),
  );
  const saved = lists.current === null ? others : { ...others, [lists.scope]: lists.current };
  return { current: null, pending: isRestored ? (saved[scope] ?? null) : null, saved, scope };
}

function showFocusedGroup({
  group,
  lists,
  seed,
}: {
  group: Nullable<GraphNetworkGroupEntry>;
  lists: GraphNetworkFocusLists;
  seed: Nullable<GraphNetworkListSnapshot>;
}): GraphNetworkFocusLists {
  const { current, pending } = lists;
  if (group === null) return current === null ? lists : { ...lists, current: null };
  if (current !== null && isSameGraphNetworkPanelEntry(current.group, group)) return lists;
  if (pending !== null && isSameGraphNetworkPanelEntry(pending.group, group)) {
    return { ...lists, current: pending, pending: null };
  }
  return { ...lists, current: { group, list: seed } };
}
