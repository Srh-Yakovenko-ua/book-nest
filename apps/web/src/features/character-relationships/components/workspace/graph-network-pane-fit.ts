import type { GraphPersonPaneSize } from "../../model/workspace/graph-person-camera";
import type { GraphWorkspacePositions } from "../../model/workspace/graph-workspace-layout";
import type { NetworkCameraCard } from "./use-graph-network-camera";
import type { GraphPersonCover } from "./use-graph-person-camera";

import { isNetworkClusterId } from "../../model/workspace/graph-network-index";
import { GRAPH_NODE_BOX } from "../../model/workspace/graph-workspace-layout";
import { toGraphNetworkArea, toGraphNetworkStartFrame } from "./use-graph-network-camera";

export function fitsNetworkPane({
  cover,
  pane,
  positions,
}: {
  cover: GraphPersonCover;
  pane: GraphPersonPaneSize;
  positions: GraphWorkspacePositions;
}): boolean {
  const cards = [...positions].map(([id, point]): NetworkCameraCard => {
    const isMember = !isNetworkClusterId(id);
    const size = isMember ? GRAPH_NODE_BOX.character : GRAPH_NODE_BOX.cluster;
    const box = { ...size, x: point.x - size.width / 2, y: point.y - size.height / 2 };
    return { box, isMember };
  });
  const frame = toGraphNetworkStartFrame({ area: toGraphNetworkArea({ cover, ...pane }), cards });
  return frame === null || frame.isComplete;
}
