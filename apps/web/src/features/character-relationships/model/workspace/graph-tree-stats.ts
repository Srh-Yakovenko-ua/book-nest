import type { Nullable } from "@app/shared";

import type { GraphWorkspacePresentation } from "./graph-workspace-presentation";

export type GraphTreeStats = { kind: "loading" } | { kind: "ready"; totals: GraphTreeTotals };

export type GraphTreeTotals = { characters: number; pairs: number; relationships: number };

export function toGraphTreeStats({
  isError,
  presentation,
}: {
  isError: boolean;
  presentation: Nullable<GraphWorkspacePresentation>;
}): Nullable<GraphTreeStats> {
  if (isError) return null;
  if (presentation === null) return { kind: "loading" };
  const { counters } = presentation;
  if (counters.kind !== "tree" || presentation.empty !== null) return null;
  return {
    kind: "ready",
    totals: { characters: counters.nodes, pairs: counters.pairs, relationships: counters.edges },
  };
}
