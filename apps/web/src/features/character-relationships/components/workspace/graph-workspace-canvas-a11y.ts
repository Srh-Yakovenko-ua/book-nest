import type { ValueOf } from "@app/shared";

import type { GraphPresentationCluster } from "../../model/workspace/graph-workspace-presentation";

const GRAPH_CANVAS_A11Y = {
  character: { edge: "a11yEdge", node: "a11yNode" },
  networkFocus: { edge: "a11yNetwork.edge", node: "a11yNetwork.focusNode" },
  networkOverview: { edge: "a11yNetwork.edge", node: "a11yNetwork.overviewNode" },
} as const;

type GraphCanvasA11yCopy = ValueOf<typeof GRAPH_CANVAS_A11Y>;

export function toGraphCanvasA11yCopy({
  clusters,
  isNetwork,
}: {
  clusters: ReadonlyMap<string, Pick<GraphPresentationCluster, "role">>;
  isNetwork: boolean;
}): GraphCanvasA11yCopy {
  if (!isNetwork) return GRAPH_CANVAS_A11Y.character;
  const isOverview = [...clusters.values()].some((cluster) => cluster.role === "overview");
  return isOverview ? GRAPH_CANVAS_A11Y.networkOverview : GRAPH_CANVAS_A11Y.networkFocus;
}
