"use client";

import type { Nullable } from "@app/shared";

import { useEffect, useRef, useState } from "react";

import type {
  GraphNeighborFocusKey,
  GraphPanelListMemory,
  GraphPanelListTarget,
} from "../../model/workspace/graph-panel-list-memory";
import type { GraphGroupedConnectionsMemory } from "./graph-grouped-connections";

import {
  toGraphPanelListActivated,
  toGraphPanelListBackId,
  toGraphPanelListMemory,
} from "../../model/workspace/graph-panel-list-memory";
import { restoreGraphNeighborFocus } from "./graph-neighbor-focus";

export type GraphPanelListMemoryView = {
  backId: Nullable<string>;
  goBack: () => void;
  list: GraphGroupedConnectionsMemory;
};

type PendingRestore = {
  characterId: string;
  focus: GraphNeighborFocusKey;
  scope: string;
  scrollTop: number;
};

export function useGraphPanelListMemory({
  onOpenCharacter,
  scope,
  target,
}: {
  onOpenCharacter: (characterId: string) => void;
  scope: string;
  target: GraphPanelListTarget;
}): GraphPanelListMemoryView {
  const [stored, setStored] = useState<Nullable<GraphPanelListMemory>>(null);
  const memory = toGraphPanelListMemory({ memory: stored, scope, target });
  if (memory !== stored) setStored(memory);
  const listRef = useRef<Nullable<HTMLElement>>(null);
  const pendingRestore = useRef<Nullable<PendingRestore>>(null);
  const characterId = target?.kind === "character" ? target.id : null;
  const targetKey = JSON.stringify(target);
  const backId = toGraphPanelListBackId({ memory, target });

  useEffect(() => {
    const pending = pendingRestore.current;
    if (pending === null) return;
    pendingRestore.current = null;
    const list = listRef.current;
    if (list === null || pending.characterId !== characterId || pending.scope !== scope) return;
    restoreGraphNeighborFocus({ focus: pending.focus, list, scrollTop: pending.scrollTop });
  }, [characterId, scope, targetKey]);

  function goBack() {
    const opened = memory?.opened ?? null;
    if (backId === null || opened === null) return;
    pendingRestore.current = {
      characterId: backId,
      focus: opened.focus,
      scope,
      scrollTop: opened.scrollTop,
    };
    onOpenCharacter(backId);
  }

  return {
    backId,
    goBack,
    list: {
      initialSnapshot: memory?.groups,
      listRef,
      onRowActivate: (activation) => {
        if (characterId === null) return;
        setStored(toGraphPanelListActivated({ activation, characterId, scope }));
      },
      selectedOtherId: memory?.selectedOtherId ?? null,
    },
  };
}
