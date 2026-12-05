"use client";

import type { Nullable } from "@app/shared";

import { useReactFlow, useStoreApi } from "@xyflow/react";

import type {
  GraphPersonArea,
  GraphPersonViewport,
} from "../../model/workspace/graph-person-camera";
import type { GraphNetworkCanvasScene } from "./graph-network-scene-context";
import type { GraphSceneFlowEdge, GraphSceneFlowNode } from "./graph-scene-context";
import type { GraphPersonCover } from "./use-graph-person-camera";

import { isNetworkClusterId } from "../../model/workspace/graph-network-index";
import { toNetworkZoneBounds } from "../../model/workspace/graph-network-layout";
import {
  fitGraphPersonBounds,
  toGraphPersonRevealViewport,
} from "../../model/workspace/graph-person-camera";
import { NETWORK_ZOOM } from "./graph-network-zoom";
import { withGraphPersonMiniMapCover } from "./graph-person-mini-map";

const NETWORK_CAMERA = {
  edgeGap: 8,
  padding: 0.06,
  start: {
    focus: { maxZoom: 0.9, minZoom: NETWORK_ZOOM.explorationFrom },
    overview: { maxZoom: 0.9, minZoom: 0.8 },
  },
} as const;

export type NetworkCameraCard = { box: GraphPersonArea; isMember: boolean };

type AxisSpan = { size: number; start: number };

type GraphNetworkCameraLevel = keyof typeof NETWORK_CAMERA.start;

type NetworkStartFrame = {
  bounds: GraphPersonArea;
  isComplete: boolean;
  level: GraphNetworkCameraLevel;
};

export function fitsGraphNetworkArea({
  area,
  bounds,
  level,
}: {
  area: GraphPersonArea;
  bounds: GraphPersonArea;
  level: GraphNetworkCameraLevel;
}): boolean {
  const { minZoom } = NETWORK_CAMERA.start[level];
  const gap = 2 * NETWORK_CAMERA.edgeGap;
  return bounds.width * minZoom <= area.width - gap && bounds.height * minZoom <= area.height - gap;
}

export function isNetworkPaneMeasured({
  domNode,
  height,
  width,
}: {
  domNode: Nullable<Pick<HTMLElement, "offsetHeight" | "offsetWidth">>;
  height: number;
  width: number;
}): boolean {
  return domNode === null || (domNode.offsetWidth === width && domNode.offsetHeight === height);
}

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

export function toGraphNetworkBounds(boxes: readonly GraphPersonArea[]): Nullable<GraphPersonArea> {
  if (boxes.length === 0) return null;
  const x = Math.min(...boxes.map((box) => box.x));
  const y = Math.min(...boxes.map((box) => box.y));
  return {
    height: Math.max(...boxes.map((box) => box.y + box.height)) - y,
    width: Math.max(...boxes.map((box) => box.x + box.width)) - x,
    x,
    y,
  };
}

export function toGraphNetworkCover({
  cover,
  miniMap,
}: Pick<GraphNetworkCanvasScene, "cover" | "miniMap">): GraphPersonCover {
  return miniMap?.isOpen ? withGraphPersonMiniMapCover(cover) : cover;
}

export function toGraphNetworkStartFrame({
  area,
  cards,
}: {
  area: GraphPersonArea;
  cards: readonly NetworkCameraCard[];
}): Nullable<NetworkStartFrame> {
  const boxes = cards.map((card) => card.box);
  const members = cards.filter((card) => card.isMember).map((card) => card.box);
  const zone = toGraphNetworkZone(members);
  const scene = toGraphNetworkBounds(zone === null ? boxes : [...boxes, zone]);
  if (scene === null) return null;
  if (zone === null) {
    const isComplete = fitsGraphNetworkArea({ area, bounds: scene, level: "overview" });
    return { bounds: scene, isComplete, level: "overview" };
  }
  const memberBounds = toGraphNetworkBounds(members) ?? zone;
  const isMembersOnly = members.length === boxes.length;
  const candidates = [
    { bounds: scene, isComplete: true },
    { bounds: toGraphNetworkBounds(boxes) ?? scene, isComplete: true },
    { bounds: zone, isComplete: isMembersOnly },
    { bounds: memberBounds, isComplete: isMembersOnly },
  ];
  const fitting = candidates.find((candidate) =>
    fitsGraphNetworkArea({ area, bounds: candidate.bounds, level: "focus" }),
  );
  return fitting === undefined
    ? { bounds: memberBounds, isComplete: false, level: "focus" }
    : { ...fitting, level: "focus" };
}

export function toGraphNetworkZone(members: readonly GraphPersonArea[]): Nullable<GraphPersonArea> {
  const bounds = toGraphNetworkBounds(members);
  if (bounds === null) return null;
  const zone = toNetworkZoneBounds({
    maxX: bounds.x + bounds.width,
    maxY: bounds.y + bounds.height,
    minX: bounds.x,
    minY: bounds.y,
  });
  return {
    height: zone.maxY - zone.minY,
    width: zone.maxX - zone.minX,
    x: zone.minX,
    y: zone.minY,
  };
}

export function useGraphNetworkCamera() {
  const flow = useReactFlow<GraphSceneFlowNode, GraphSceneFlowEdge>();
  const store = useStoreApi<GraphSceneFlowNode, GraphSceneFlowEdge>();

  function start(cover: GraphPersonCover): Nullable<GraphPersonViewport> {
    const { height, nodeLookup, width } = store.getState();
    const cards = [...nodeLookup.values()].flatMap((node): NetworkCameraCard[] => {
      const { height: boxHeight, width: boxWidth } = node.measured;
      if (boxHeight === undefined || boxWidth === undefined) return [];
      const { x, y } = node.internals.positionAbsolute;
      const box: GraphPersonArea = { height: boxHeight, width: boxWidth, x, y };
      return [{ box, isMember: !isNetworkClusterId(node.id) }];
    });
    const viewport = toGraphNetworkStartViewport({
      area: toGraphNetworkArea({ cover, height, width }),
      cards,
    });
    if (viewport !== null) void flow.setViewport(viewport);
    return viewport;
  }

  function keepInView({
    cover,
    viewport,
  }: {
    cover: GraphPersonCover;
    viewport: GraphPersonViewport;
  }): Nullable<GraphPersonViewport> {
    const { height, nodeLookup, width } = store.getState();
    const area = toGraphNetworkArea({ cover, height, width });
    const { x, y, zoom } = viewport;
    const isAnyCardHalfVisible = [...nodeLookup.values()].some((node) => {
      const { height: boxHeight, width: boxWidth } = node.measured;
      if (boxHeight === undefined || boxWidth === undefined) return false;
      const { x: boxX, y: boxY } = node.internals.positionAbsolute;
      return (
        isAxisHalfVisible({
          area: { size: area.width, start: area.x },
          box: { size: boxWidth * zoom, start: boxX * zoom + x },
        }) &&
        isAxisHalfVisible({
          area: { size: area.height, start: area.y },
          box: { size: boxHeight * zoom, start: boxY * zoom + y },
        })
      );
    });
    return isAnyCardHalfVisible ? null : start(cover);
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
      targets: [{ height: boxHeight, width: boxWidth, x, y }],
      viewport: flow.getViewport(),
    });
    if (viewport !== null) void flow.setViewport(viewport);
    return viewport;
  }

  return { keepInView, reveal, start };
}

function isAxisHalfVisible({ area, box }: { area: AxisSpan; box: AxisSpan }): boolean {
  const overlap =
    Math.min(box.start + box.size, area.start + area.size) - Math.max(box.start, area.start);
  return overlap > 0 && overlap >= Math.min(box.size, area.size) / 2;
}

function toGraphNetworkStartViewport({
  area,
  cards,
}: {
  area: GraphPersonArea;
  cards: readonly NetworkCameraCard[];
}): Nullable<GraphPersonViewport> {
  const frame = toGraphNetworkStartFrame({ area, cards });
  return frame === null
    ? null
    : toStartViewport({ area, bounds: frame.bounds, level: frame.level });
}

function toStartViewport({
  area,
  bounds,
  level,
}: {
  area: GraphPersonArea;
  bounds: GraphPersonArea;
  level: GraphNetworkCameraLevel;
}): GraphPersonViewport {
  const fitted = fitGraphPersonBounds({
    area,
    bounds,
    padding: NETWORK_CAMERA.padding,
    zoom: NETWORK_CAMERA.start[level],
  });
  if (bounds.height * fitted.zoom <= area.height) return fitted;
  return { ...fitted, y: area.y + NETWORK_CAMERA.edgeGap - bounds.y * fitted.zoom };
}
