"use client";

import type { Nullable } from "@app/shared";

import { useEffect, useState } from "react";

import type {
  GraphNetworkListSnapshot,
  GraphNetworkPanelEntry,
  GraphNetworkPanelFrame,
  GraphNetworkPanelMemory,
} from "../../model/workspace/graph-network-panel-memory";
import type { GraphReaderKey } from "../../model/workspace/graph-workspace-request";
import type { GraphGroupedConnectionsMemory } from "./graph-grouped-connections";
import type { GraphNetworkPanelTarget } from "./graph-network-panel-target";

import {
  isSameGraphNetworkPanelEntry,
  reconcileGraphNetworkPanelMemory,
  recordGraphNetworkPanelChild,
  toGraphNetworkPanelBackFrame,
  toGraphNetworkPanelParent,
  toGraphNetworkPanelScope,
} from "../../model/workspace/graph-network-panel-memory";
import { toGraphPanelListTarget } from "../../model/workspace/graph-panel-list-memory";
import { restoreNetworkListRow } from "./graph-network-panel-list";
import { toGraphNetworkPanelEntry } from "./graph-network-panel-target";
import { useGraphPanelListMemory } from "./use-graph-panel-list-memory";

export type GraphNetworkPanelBack = {
  onBack: () => void;
  parent: GraphNetworkPanelTarget;
};

export type GraphNetworkPanelMemoryView = {
  back: Nullable<GraphNetworkPanelBack>;
  characterList: GraphGroupedConnectionsMemory;
  record: (input: { child: GraphNetworkPanelEntry; list: GraphNetworkListSnapshot }) => void;
  restored: Nullable<GraphNetworkListSnapshot>;
};

export function useGraphNetworkPanelMemory({
  bookId,
  focusBucketId,
  onOpenEntry,
  panelId,
  reader,
  resolveEntry,
  target,
}: {
  bookId: string;
  focusBucketId: Nullable<string>;
  onOpenEntry: (entry: GraphNetworkPanelEntry) => void;
  panelId: string;
  reader: GraphReaderKey;
  resolveEntry: (entry: GraphNetworkPanelEntry) => Nullable<GraphNetworkPanelTarget>;
  target: Nullable<GraphNetworkPanelTarget>;
}): GraphNetworkPanelMemoryView {
  const scope = toGraphNetworkPanelScope({ bookId, focusBucketId, reader });
  const entry = target === null ? null : toGraphNetworkPanelEntry(target);
  const shared = useGraphPanelListMemory({
    onOpenCharacter: (characterId) => onOpenEntry({ id: characterId, kind: "character" }),
    scope,
    target: toGraphPanelListTarget({
      characterId: entry?.kind === "character" ? entry.id : undefined,
      connectionId: entry?.kind === "connection" ? entry.id : undefined,
    }),
  });
  const [stored, setStored] = useState<Nullable<GraphNetworkPanelMemory>>(null);
  const memory = reconcileGraphNetworkPanelMemory({
    delegatedChild: shared.backId === null ? null : { id: shared.backId, kind: "character" },
    memory: stored,
    scope,
    target: entry,
  });
  if (memory !== stored) setStored(memory);
  const [pendingRestore, setPendingRestore] = useState<Nullable<GraphNetworkPanelFrame>>(null);
  if (
    pendingRestore !== null &&
    (entry === null || !isSameGraphNetworkPanelEntry(pendingRestore.parent, entry))
  ) {
    setPendingRestore(null);
  }
  const restored = memory?.restored ?? null;
  const frameToRestore = restored !== null && restored === pendingRestore ? restored : null;

  useEffect(() => {
    if (frameToRestore === null) return;
    const panel = document.getElementById(panelId);
    if (panel !== null) restoreNetworkListRow({ panel, snapshot: frameToRestore.list });
  }, [frameToRestore, panelId]);

  function toBack(): Nullable<GraphNetworkPanelBack> {
    if (shared.backId !== null) {
      const parent = resolveEntry({ id: shared.backId, kind: "character" });
      return parent === null ? null : { onBack: shared.goBack, parent };
    }
    const frame = toGraphNetworkPanelBackFrame({ memory, target: entry });
    const parent = frame === null ? null : resolveEntry(frame.parent);
    if (frame === null || parent === null) return null;
    return {
      onBack: () => {
        setPendingRestore(frame);
        onOpenEntry(frame.parent);
      },
      parent,
    };
  }

  return {
    back: toBack(),
    characterList: shared.list,
    record: ({ child, list }) => {
      const parent = entry === null ? null : toGraphNetworkPanelParent(entry);
      if (parent === null) return;
      setStored(recordGraphNetworkPanelChild({ child, list, memory, parent, scope }));
    },
    restored: restored?.list ?? null,
  };
}
