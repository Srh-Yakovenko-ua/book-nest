"use client";

import type { CharacterGraphViewport, Nullable } from "@app/shared";

import { createContext, use } from "react";

import type {
  NetworkAggregateLink,
  NetworkBucketLabel,
  NetworkIndex,
} from "../../model/workspace/graph-network-index";
import type { GraphPersonPaneSize } from "../../model/workspace/graph-person-camera";
import type { GraphPersonEmphasis } from "../../model/workspace/graph-person-emphasis";
import type { GraphNetworkConnectionsList } from "./graph-connections-list";
import type { NetworkHighlightTarget } from "./graph-network-selection";
import type { GraphPersonMiniMapState } from "./graph-person-scene-context";
import type { GraphGenealogyFocusRequest } from "./graph-tree-scene-context";
import type { GraphPersonCover } from "./use-graph-person-camera";

export type GraphNetworkCanvasScene = {
  aggregates: ReadonlyMap<string, NetworkAggregateLink>;
  badgeSpots: ReadonlyMap<string, number>;
  connectionsList: Nullable<GraphNetworkConnectionsList>;
  cover: GraphPersonCover;
  emphasis: Nullable<GraphPersonEmphasis>;
  focusRequest: Nullable<GraphGenealogyFocusRequest>;
  focusZone: Nullable<GraphNetworkFocusZoneScene>;
  index: NetworkIndex;
  miniMap: Nullable<GraphPersonMiniMapState>;
  onCameraChange: (viewport: CharacterGraphViewport) => void;
  onFocusSelected: Nullable<() => void>;
  onHoverChange: (target: Nullable<NetworkHighlightTarget>) => void;
  onPaneSizeChange: (size: GraphPersonPaneSize) => void;
  onResetMap: Nullable<() => void>;
  selectedEdgeIds: ReadonlySet<string>;
  statusId: string;
};

export type GraphNetworkFocusZoneScene = {
  label: NetworkBucketLabel;
  memberCount: number;
};

export const GraphNetworkSceneContext = createContext<Nullable<GraphNetworkCanvasScene>>(null);

export function useGraphNetworkScene(): GraphNetworkCanvasScene {
  const value = use(GraphNetworkSceneContext);
  if (value === null) throw new Error("GraphNetworkSceneContext is not provided");
  return value;
}
