"use client";

import type { Nullable } from "@app/shared";

import { useReactFlow, useStoreApi } from "@xyflow/react";
import { use } from "react";

import type {
  GraphPersonArea,
  GraphPersonViewport,
} from "../../model/workspace/graph-person-camera";
import type { TreeCameraBox } from "../../model/workspace/graph-tree-camera";
import type { GraphSceneFlowEdge, GraphSceneFlowNode } from "./graph-scene-context";
import type { GraphPersonCover } from "./use-graph-person-camera";

import {
  toGraphPersonRevealTargets,
  toGraphPersonRevealViewport,
} from "../../model/workspace/graph-person-camera";
import {
  toTreeCenterViewport,
  toTreeFitViewport,
  toTreeInitialViewport,
  TREE_CAMERA,
} from "../../model/workspace/graph-tree-camera";
import { GRAPH_CAMERA_STATE, GraphCameraStateContext } from "./graph-camera-state-context";

const TREE_CAMERA_VIEW = {
  revealMargin: 12,
} as const;

export function useGraphTreeCamera() {
  const flow = useReactFlow<GraphSceneFlowNode, GraphSceneFlowEdge>();
  const store = useStoreApi<GraphSceneFlowNode, GraphSceneFlowEdge>();
  const cameraStateRef = use(GraphCameraStateContext);

  function move(viewport: GraphPersonViewport, duration: number) {
    if (cameraStateRef !== null) {
      cameraStateRef.current = {
        ...cameraStateRef.current,
        target:
          duration > 0
            ? { until: performance.now() + duration + GRAPH_CAMERA_STATE.targetSlackMs, viewport }
            : null,
      };
    }
    void flow.setViewport(viewport, { duration });
  }

  function toBoxes(ids: Nullable<ReadonlySet<string>>): TreeCameraBox[] {
    return [...store.getState().nodeLookup.values()].flatMap((node) => {
      if (ids !== null && !ids.has(node.id)) return [];
      const { height, width } = node.measured;
      if (height === undefined || width === undefined) return [];
      const { x, y } = node.internals.positionAbsolute;
      return [{ height, id: node.id, width, x, y }];
    });
  }

  function toArea(cover: GraphPersonCover): GraphPersonArea {
    const { height, width } = store.getState();
    return {
      height: Math.max(height - cover.top - cover.bottom, 1),
      width: Math.max(width - cover.left - cover.right, 1),
      x: cover.left,
      y: cover.top,
    };
  }

  function toZoomRange() {
    const { maxZoom, minZoom } = store.getState();
    return { maxZoom, minZoom };
  }

  function initialize({
    cover,
    duration,
    focusIds,
    rootId,
  }: {
    cover: GraphPersonCover;
    duration: number;
    focusIds: ReadonlySet<string>;
    rootId: string;
  }) {
    const viewport = toTreeInitialViewport({
      area: toArea(cover),
      boxes: toBoxes(null),
      focusIds,
      rootId,
      zoom: toZoomRange(),
    });
    if (viewport !== null) move(viewport, duration);
  }

  function fitBoxes({
    boxes,
    cover,
    duration,
    withRail,
  }: {
    boxes: readonly TreeCameraBox[];
    cover: GraphPersonCover;
    duration: number;
    withRail: boolean;
  }) {
    const viewport = toTreeFitViewport({
      area: toArea(cover),
      boxes,
      withRail,
      zoom: { maxZoom: TREE_CAMERA.maxZoom, minZoom: TREE_CAMERA.fitFloor },
    });
    if (viewport === null) return;
    const { minZoom, setMinZoom } = store.getState();
    if (viewport.zoom < minZoom) setMinZoom(viewport.zoom);
    move(viewport, duration);
  }

  function fitAll({ cover, duration }: { cover: GraphPersonCover; duration: number }) {
    fitBoxes({ boxes: toBoxes(null), cover, duration, withRail: true });
  }

  function center({
    cover,
    duration,
    rootId,
  }: {
    cover: GraphPersonCover;
    duration: number;
    rootId: string;
  }) {
    const [root] = toBoxes(new Set([rootId]));
    if (root === undefined) return;
    move(
      toTreeCenterViewport({
        area: toArea(cover),
        box: root,
        zoom: Math.max(flow.getZoom(), TREE_CAMERA.focusZoom),
      }),
      duration,
    );
  }

  function centerAt({ cover, id, zoom }: { cover: GraphPersonCover; id: string; zoom: number }) {
    const [box] = toBoxes(new Set([id]));
    if (box === undefined) return;
    move(toTreeCenterViewport({ area: toArea(cover), box, zoom }), 0);
  }

  function focus({
    cover,
    duration,
    ids,
    zoom,
  }: {
    cover: GraphPersonCover;
    duration: number;
    ids: ReadonlySet<string>;
    zoom: number;
  }): boolean {
    const boxes = toBoxes(ids);
    const [single] = boxes;
    if (single === undefined) return false;
    if (boxes.length === 1) {
      move(
        toTreeCenterViewport({
          area: toArea(cover),
          box: single,
          zoom: Math.max(flow.getZoom(), zoom),
        }),
        duration,
      );
      return true;
    }
    fitBoxes({ boxes, cover, duration, withRail: false });
    return true;
  }

  function toReveal({
    cover,
    ids,
    viewport,
  }: {
    cover: GraphPersonCover;
    ids: ReadonlySet<string>;
    viewport: GraphPersonViewport;
  }): Nullable<GraphPersonViewport> {
    const margin = TREE_CAMERA_VIEW.revealMargin;
    return toGraphPersonRevealViewport({
      area: toArea({
        bottom: cover.bottom + margin,
        left: cover.left + margin,
        right: cover.right + margin,
        top: cover.top + margin,
      }),
      targets: toGraphPersonRevealTargets(
        toBoxes(ids).map((box) => ({ box: { ...box, hop: null }, label: null })),
      ),
      viewport,
    });
  }

  return { center, centerAt, fitAll, focus, initialize, move, toReveal };
}
