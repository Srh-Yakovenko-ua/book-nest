"use client";

import type { Nullable } from "@app/shared";

import { useReactFlow, useStoreApi } from "@xyflow/react";

import type {
  GraphPersonArea,
  GraphPersonBox,
  GraphPersonViewport,
} from "../../model/workspace/graph-person-camera";
import type { GraphSceneFlowEdge, GraphSceneFlowNode } from "./graph-scene-context";
import type { GraphPersonCover } from "./use-graph-person-camera";

import { isNetworkClusterId } from "../../model/workspace/graph-network-index";
import {
  fitGraphPersonBounds,
  toGraphPersonBounds,
  toGraphPersonRevealTargets,
  toGraphPersonRevealViewport,
} from "../../model/workspace/graph-person-camera";

export const NETWORK_CAMERA = {
  padding: 0.06,
  start: { maxZoom: 0.9, minZoom: 0.8 },
  topGap: 8,
} as const;

export function toGraphNetworkArea({
  cover,
  height,
  width,
}: {
  cover: GraphPersonCover;
  height: number;
  width: number;
}): GraphPersonArea {
  return {
    height: Math.max(height - cover.top - cover.bottom, 1),
    width: Math.max(width - cover.left - cover.right, 1),
    x: cover.left,
    y: cover.top,
  };
}

export function useGraphNetworkCamera() {
  const flow = useReactFlow<GraphSceneFlowNode, GraphSceneFlowEdge>();
  const store = useStoreApi<GraphSceneFlowNode, GraphSceneFlowEdge>();

  function start(cover: GraphPersonCover): Nullable<GraphPersonViewport> {
    const { height, nodeLookup, width } = store.getState();
    const boxes = [...nodeLookup.values()].flatMap((node) => {
      const { height: boxHeight, width: boxWidth } = node.measured;
      if (boxHeight === undefined || boxWidth === undefined) return [];
      const { x, y } = node.internals.positionAbsolute;
      const box: GraphPersonBox = { height: boxHeight, hop: null, width: boxWidth, x, y };
      return [{ box, isMember: !isNetworkClusterId(node.id) }];
    });
    const members = boxes.filter((entry) => entry.isMember).map((entry) => entry.box);
    const isOverview = members.length === 0;
    const bounds = toGraphPersonBounds({
      boxes: isOverview ? boxes.map((entry) => entry.box) : members,
      ring: null,
    });
    if (bounds === null) return null;
    const area = toGraphNetworkArea({ cover, height, width });
    const fitted = fitGraphPersonBounds({
      area,
      bounds,
      padding: NETWORK_CAMERA.padding,
      zoom: NETWORK_CAMERA.start,
    });
    const isTopAligned = isOverview && bounds.height * fitted.zoom > area.height;
    const viewport = isTopAligned
      ? { ...fitted, y: area.y + NETWORK_CAMERA.topGap - bounds.y * fitted.zoom }
      : fitted;
    void flow.setViewport(viewport);
    return viewport;
  }

  function reveal({
    cover,
    id,
  }: {
    cover: GraphPersonCover;
    id: string;
  }): Nullable<GraphPersonViewport> {
    const { height, nodeLookup, width } = store.getState();
    const node = nodeLookup.get(id);
    if (node === undefined) return null;
    const { height: boxHeight, width: boxWidth } = node.measured;
    if (boxHeight === undefined || boxWidth === undefined) return null;
    const { x, y } = node.internals.positionAbsolute;
    const viewport = toGraphPersonRevealViewport({
      area: toGraphNetworkArea({ cover, height, width }),
      targets: toGraphPersonRevealTargets([
        { box: { height: boxHeight, hop: null, width: boxWidth, x, y }, label: null },
      ]),
      viewport: flow.getViewport(),
    });
    if (viewport !== null) void flow.setViewport(viewport);
    return viewport;
  }

  return { reveal, start };
}
