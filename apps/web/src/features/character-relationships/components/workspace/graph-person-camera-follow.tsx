"use client";

import type { Nullable } from "@app/shared";

import { useNodesInitialized, useReactFlow, useStore, useStoreApi } from "@xyflow/react";
import { useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";

import type { GraphPersonPaneFrame } from "../../model/workspace/graph-person-camera";
import type { GraphSceneFlowEdge, GraphSceneFlowNode } from "./graph-scene-context";
import type { GraphPersonCover } from "./use-graph-person-camera";

import { toGraphPersonSafeInsets } from "../../model/workspace/graph-person-camera";
import { useGraphPersonScene } from "./graph-person-scene-context";
import { useGraphScene } from "./graph-scene-context";
import { toGraphPersonSelectionIds, useGraphPersonCamera } from "./use-graph-person-camera";

const CAMERA_FOLLOW = {
  interpolate: "linear",
  overlays: ".react-flow__panel, [data-graph-person-overlay]",
  revealMs: 300,
  stage: "[data-graph-person-stage]",
} as const;

export function GraphPersonCameraFollow({ cover }: { cover: GraphPersonCover }) {
  const { connections, selection } = useGraphScene();
  const { labels, rootId } = useGraphPersonScene();
  const flow = useReactFlow<GraphSceneFlowNode, GraphSceneFlowEdge>();
  const store = useStoreApi<GraphSceneFlowNode, GraphSceneFlowEdge>();
  const camera = useGraphPersonCamera();
  const initialized = useNodesInitialized();
  const prefersReducedMotion = useReducedMotion();
  const width = useStore((state) => state.width);
  const height = useStore((state) => state.height);
  const lastPane = useRef<Nullable<GraphPersonPaneFrame>>(null);
  const revealedKey = useRef<Nullable<string>>(null);
  const selectionKey = selection === null ? null : `${selection.kind}:${selection.id}`;

  useEffect(() => {
    if (!initialized) return;
    const previous = lastPane.current;
    const { domNode } = store.getState();
    const next =
      previous === null || previous.width !== width || previous.height !== height
        ? toPaneFrame({ element: domNode, height, width })
        : previous;
    lastPane.current = next;
    const resized = previous !== null && next !== previous;
    if (!resized && revealedKey.current === selectionKey) return;
    revealedKey.current = selectionKey;
    const safeCover = toSafeCover({ cover, element: domNode });
    const current = flow.getViewport();
    const selectedIds =
      selection === null ? null : toGraphPersonSelectionIds({ connections, selection });
    const anchored =
      previous !== null && resized
        ? camera.keepAnchor({
            cover: safeCover,
            ids: selectedIds === null || selectedIds.size === 0 ? new Set([rootId]) : selectedIds,
            next,
            previous,
            viewport: current,
          })
        : current;
    const revealed =
      selectedIds === null
        ? null
        : camera.toReveal({ cover: safeCover, ids: selectedIds, labels, viewport: anchored });
    if (revealed !== null) {
      void flow.setViewport(revealed, {
        duration: prefersReducedMotion ? 0 : CAMERA_FOLLOW.revealMs,
        interpolate: CAMERA_FOLLOW.interpolate,
      });
      return;
    }
    if (resized) void flow.setViewport(anchored);
  }, [
    camera,
    connections,
    cover,
    flow,
    height,
    initialized,
    labels,
    prefersReducedMotion,
    rootId,
    selection,
    selectionKey,
    store,
    width,
  ]);

  return null;
}

function toOffsetParent(element: HTMLElement): Nullable<HTMLElement> {
  return element.offsetParent instanceof HTMLElement ? element.offsetParent : null;
}

function toPaneFrame({
  element,
  height,
  width,
}: {
  element: Nullable<HTMLElement>;
  height: number;
  width: number;
}): GraphPersonPaneFrame {
  let left = 0;
  let top = 0;
  for (let node = element; node !== null; node = toOffsetParent(node)) {
    left += node.offsetLeft;
    top += node.offsetTop;
  }
  return { height, left, top, width };
}

function toSafeCover({
  cover,
  element,
}: {
  cover: GraphPersonCover;
  element: Nullable<HTMLElement>;
}): GraphPersonCover {
  if (element === null) return cover;
  const stage = element.closest(CAMERA_FOLLOW.stage) ?? element;
  return toGraphPersonSafeInsets({
    minimum: cover,
    overlays: [...stage.querySelectorAll(CAMERA_FOLLOW.overlays)].map((overlay) =>
      overlay.getBoundingClientRect(),
    ),
    pane: element.getBoundingClientRect(),
  });
}
