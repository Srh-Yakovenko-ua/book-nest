import type { Nullable } from "@app/shared";

import type { GraphNeighborGroupId } from "./graph-neighbor-group-config";
import type { GraphNeighborGroupsSnapshot } from "./graph-neighbor-group-state";

export type GraphNeighborFocusKey = {
  groupId: GraphNeighborGroupId;
  rowKey: string;
};

export type GraphNeighborRowActivation = {
  focus: GraphNeighborFocusKey;
  otherId: string;
  scrollTop: number;
  snapshot: GraphNeighborGroupsSnapshot;
};

export type GraphPanelListMemory = {
  characterId: string;
  groups: GraphNeighborGroupsSnapshot;
  opened: Nullable<GraphPanelListOpened>;
  scope: string;
  selectedOtherId: Nullable<string>;
};

export type GraphPanelListOpened = {
  connectionId: Nullable<string>;
  focus: GraphNeighborFocusKey;
  scrollTop: number;
};

export type GraphPanelListTarget =
  null | { id: string; kind: "character" } | { id: string; kind: "connection" };

export function toGraphPanelListActivated({
  activation,
  characterId,
  scope,
}: {
  activation: GraphNeighborRowActivation;
  characterId: string;
  scope: string;
}): GraphPanelListMemory {
  return {
    characterId,
    groups: activation.snapshot,
    opened: { connectionId: null, focus: activation.focus, scrollTop: activation.scrollTop },
    scope,
    selectedOtherId: activation.otherId,
  };
}

export function toGraphPanelListBackId({
  memory,
  target,
}: {
  memory: Nullable<GraphPanelListMemory>;
  target: GraphPanelListTarget;
}): Nullable<string> {
  if (memory === null || target?.kind !== "connection") return null;
  return memory.opened?.connectionId === target.id ? memory.characterId : null;
}

export function toGraphPanelListMemory({
  memory,
  scope,
  target,
}: {
  memory: Nullable<GraphPanelListMemory>;
  scope: string;
  target: GraphPanelListTarget;
}): Nullable<GraphPanelListMemory> {
  if (memory === null || target === null || memory.scope !== scope) return null;
  if (target.kind === "character") {
    if (target.id !== memory.characterId) return null;
    return memory.opened === null ? memory : { ...memory, opened: null };
  }
  const { opened } = memory;
  if (opened === null) return null;
  if (opened.connectionId === null) {
    return { ...memory, opened: { ...opened, connectionId: target.id } };
  }
  return opened.connectionId === target.id ? memory : null;
}

export function toGraphPanelListTarget({
  characterId,
  connectionId,
}: {
  characterId?: string;
  connectionId?: string;
}): GraphPanelListTarget {
  if (characterId !== undefined) return { id: characterId, kind: "character" };
  return connectionId === undefined ? null : { id: connectionId, kind: "connection" };
}
