import type { Nullable } from "@app/shared";

import type { GraphWorkspacePresentation } from "./graph-workspace-presentation";

export type GraphNetworkStats =
  | { kind: "loading" }
  | { kind: "ready"; scope: GraphNetworkStatsScope; totals: GraphNetworkTotals };

export type GraphNetworkStatsScope = "all" | "filtered" | "partial" | "partialFiltered";

export type GraphNetworkTotals = { characters: number; groups: number; pairs: number };

export function toGraphNetworkStats({
  hasActiveFilters,
  isError,
  presentation,
}: {
  hasActiveFilters: boolean;
  isError: boolean;
  presentation: Nullable<GraphWorkspacePresentation>;
}): Nullable<GraphNetworkStats> {
  if (isError) return null;
  if (presentation === null) return { kind: "loading" };
  if (presentation.network === null || presentation.empty === "filteredEmpty") return null;
  const { characters, groups, pairs } = presentation.network.index.totals;
  return {
    kind: "ready",
    scope: toStatsScope({
      hasActiveFilters,
      isPartial: presentation.notices.includes("networkTruncated"),
    }),
    totals: { characters, groups, pairs },
  };
}

function toStatsScope({
  hasActiveFilters,
  isPartial,
}: {
  hasActiveFilters: boolean;
  isPartial: boolean;
}): GraphNetworkStatsScope {
  if (isPartial) return hasActiveFilters ? "partialFiltered" : "partial";
  return hasActiveFilters ? "filtered" : "all";
}
