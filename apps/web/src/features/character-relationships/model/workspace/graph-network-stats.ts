import type { Nullable } from "@app/shared";

import type { GraphWorkspacePresentation } from "./graph-workspace-presentation";

export type GraphNetworkScopeNote = "filtered" | "partial";

export type GraphNetworkStats =
  | { kind: "loading" }
  | { kind: "ready"; scope: GraphNetworkStatsScope; totals: GraphNetworkTotals };

export type GraphNetworkStatsScope = "all" | "filtered" | "partial" | "partialFiltered";

export type GraphNetworkTotals = { characters: number; groups: number; pairs: number };

export const GRAPH_NETWORK_SCOPE_NOTES = {
  all: [],
  filtered: ["filtered"],
  partial: ["partial"],
  partialFiltered: ["filtered", "partial"],
} as const satisfies Record<GraphNetworkStatsScope, readonly GraphNetworkScopeNote[]>;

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
    scope: toGraphNetworkStatsScope({ hasActiveFilters, notices: presentation.notices }),
    totals: { characters, groups, pairs },
  };
}

export function toGraphNetworkStatsScope({
  hasActiveFilters,
  notices,
}: {
  hasActiveFilters: boolean;
  notices: GraphWorkspacePresentation["notices"];
}): GraphNetworkStatsScope {
  if (notices.includes("networkTruncated")) {
    return hasActiveFilters ? "partialFiltered" : "partial";
  }
  return hasActiveFilters ? "filtered" : "all";
}
