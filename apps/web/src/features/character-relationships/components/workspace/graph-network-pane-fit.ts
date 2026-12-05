import type {
  GraphPersonBox,
  GraphPersonPaneSize,
} from "../../model/workspace/graph-person-camera";
import type { GraphWorkspacePositions } from "../../model/workspace/graph-workspace-layout";
import type { GraphPersonCover } from "./use-graph-person-camera";

import { isNetworkClusterId } from "../../model/workspace/graph-network-index";
import { toGraphPersonBounds } from "../../model/workspace/graph-person-camera";
import { GRAPH_NODE_BOX } from "../../model/workspace/graph-workspace-layout";
import {
  fitsGraphNetworkArea,
  toGraphNetworkArea,
  toGraphNetworkCameraLevel,
} from "./use-graph-network-camera";

export function fitsNetworkPane({
  cover,
  pane,
  positions,
}: {
  cover: GraphPersonCover;
  pane: GraphPersonPaneSize;
  positions: GraphWorkspacePositions;
}): boolean {
  const boxes = [...positions].map(([id, point]): GraphPersonBox => {
    const box = isNetworkClusterId(id) ? GRAPH_NODE_BOX.cluster : GRAPH_NODE_BOX.character;
    return { ...box, hop: null, x: point.x - box.width / 2, y: point.y - box.height / 2 };
  });
  const bounds = toGraphPersonBounds({ boxes, ring: null });
  if (bounds === null) return true;
  return fitsGraphNetworkArea({
    area: toGraphNetworkArea({ cover, ...pane }),
    bounds,
    level: toGraphNetworkCameraLevel(positions.keys()),
  });
}
