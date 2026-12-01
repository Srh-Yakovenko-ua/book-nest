import { assertNever } from "@/lib/assert-never";

import type { GraphPathStatus } from "../../model/workspace/graph-path-status";

export const GRAPH_PATH_IDS = {
  details: "graph-path-details",
  fields: { from: "graph-path-from", to: "graph-path-to" },
  help: "graph-path-help",
  hint: "graph-path-hint",
  status: "graph-path-status",
  title: "graph-path-title",
} as const;

export function toGraphPathExplanationId(status: GraphPathStatus): string | undefined {
  switch (status.kind) {
    case "endpointError":
    case "error":
    case "limited":
    case "loading":
    case "notFound":
    case "same":
    case "start":
    case "unavailable":
    case "unknown":
      return GRAPH_PATH_IDS.status;
    case "found":
    case "ready":
    case "tooFew":
      return undefined;
    case "partial":
      return GRAPH_PATH_IDS.hint;
    default:
      return assertNever(status);
  }
}
