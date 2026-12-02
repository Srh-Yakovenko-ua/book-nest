import type { GraphWorkspaceParams } from "./graph-workspace-params";
import type { GraphPresentationNotice } from "./graph-workspace-presentation";

export function toGraphPersonNotices({
  notices,
  personMode,
}: {
  notices: readonly GraphPresentationNotice[];
  personMode: GraphWorkspaceParams["personMode"];
}): { dense: boolean; rest: readonly GraphPresentationNotice[] } {
  return {
    dense: personMode === "map" && notices.includes("overBudget"),
    rest: notices.filter((notice) => notice !== "overBudget"),
  };
}
