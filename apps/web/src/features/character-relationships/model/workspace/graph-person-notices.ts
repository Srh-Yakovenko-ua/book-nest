import type { Nullable } from "@app/shared";

import type { GraphWorkspaceParams } from "./graph-workspace-params";

export type GraphPersonHint = "dense" | "select";

export function toGraphPersonHint({
  hasSelection,
  isDense,
  lines,
  personMode,
}: {
  hasSelection: boolean;
  isDense: boolean;
  lines: GraphWorkspaceParams["lines"];
  personMode: GraphWorkspaceParams["personMode"];
}): Nullable<GraphPersonHint> {
  if (personMode !== "map") return null;
  if (lines === "all") return isDense ? "dense" : null;
  return hasSelection ? null : "select";
}
