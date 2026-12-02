"use client";

import type { Nullable } from "@app/shared";

import { useEffect, useRef, useState } from "react";

import { createLogger } from "@/lib/logger";

import type {
  PersonPredecessors,
  PersonSkeleton,
} from "../../model/workspace/graph-person-skeleton";
import type { GraphWorkspacePresentation } from "../../model/workspace/graph-workspace-presentation";

import {
  buildPersonSkeleton,
  EMPTY_PERSON_PREDECESSORS,
} from "../../model/workspace/graph-person-skeleton";

const log = createLogger("person-skeleton");

type PredecessorMemory = {
  contextKey: string;
  predecessorById: PersonPredecessors;
};

export function useGraphPersonSkeleton({
  contextKey,
  presentation,
}: {
  contextKey: string;
  presentation: Nullable<GraphWorkspacePresentation>;
}): Nullable<PersonSkeleton> {
  const [memory, setMemory] = useState<PredecessorMemory>(() => ({
    contextKey,
    predecessorById: EMPTY_PERSON_PREDECESSORS,
  }));
  const previous =
    memory.contextKey === contextKey ? memory.predecessorById : EMPTY_PERSON_PREDECESSORS;
  const rootId = presentation?.rootId ?? null;
  const skeleton =
    presentation === null || rootId === null
      ? null
      : buildPersonSkeleton({
          characters: presentation.characters,
          connections: presentation.connections,
          previous,
          rootId,
        });
  const remembered =
    skeleton === null ? previous : new Map([...previous, ...skeleton.predecessorById]);
  if (memory.contextKey !== contextKey || !hasSameEntries(memory.predecessorById, remembered)) {
    setMemory({ contextKey, predecessorById: remembered });
  }
  useMissingPredecessorReport(skeleton?.missingPredecessorIds.join(", ") ?? "");
  return skeleton;
}

function hasSameEntries(left: PersonPredecessors, right: PersonPredecessors): boolean {
  return (
    left.size === right.size &&
    [...left].every(([id, predecessorId]) => right.get(id) === predecessorId)
  );
}

function useMissingPredecessorReport(missingIds: string): void {
  const reportedIds = useRef("");
  useEffect(() => {
    if (missingIds === "" || missingIds === reportedIds.current) return;
    reportedIds.current = missingIds;
    log.warn("characters without a predecessor on the person map", missingIds);
  }, [missingIds]);
}
