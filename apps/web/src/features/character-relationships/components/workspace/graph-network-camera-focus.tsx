"use client";

import type { Nullable } from "@app/shared";

import {
  type InternalNode,
  useNodesInitialized,
  useReactFlow,
  useStore,
  useStoreApi,
} from "@xyflow/react";
import { useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";

import type { GraphSceneFlowEdge, GraphSceneFlowNode } from "./graph-scene-context";

import { useGraphCameraState } from "./graph-camera-state-context";
import { useGraphNetworkScene } from "./graph-network-scene-context";
import { useGraphScene } from "./graph-scene-context";
import {
  toGraphNetworkArea,
  toGraphNetworkCover,
  useGraphNetworkCamera,
} from "./use-graph-network-camera";

const NETWORK_FOCUS = {
  durationMs: 350,
  maxZoom: 1,
  zoom: 0.9,
} as const;

type NetworkLayoutCheck = { isPending: boolean; layoutKey: string; sceneKey: string };

type NetworkRevealFrame = {
  frameKey: string;
  sceneKey: string;
  selectedNodeId: Nullable<string>;
};

export function GraphNetworkCameraFocus({
  layoutKey,
  sceneKey,
}: {
  layoutKey: string;
  sceneKey: string;
}) {
  const { characters, clusters, selection } = useGraphScene();
  const networkScene = useGraphNetworkScene();
  const { focusRequest, onCameraChange } = networkScene;
  const flow = useReactFlow<GraphSceneFlowNode, GraphSceneFlowEdge>();
  const store = useStoreApi<GraphSceneFlowNode, GraphSceneFlowEdge>();
  const camera = useGraphNetworkCamera();
  const cameraStateRef = useGraphCameraState();
  const initialized = useNodesInitialized();
  const prefersReducedMotion = useReducedMotion();
  const width = useStore((state) => state.width);
  const height = useStore((state) => state.height);
  const handled = useRef<Nullable<number>>(null);
  const settling = useRef<Nullable<{ hasRelaid: boolean; nonce: number }>>(null);
  const lastFrame = useRef<Nullable<NetworkRevealFrame>>(null);
  const layoutCheck = useRef<Nullable<NetworkLayoutCheck>>(null);
  const focusCover = toGraphNetworkCover(networkScene);
  const frameKey = [
    focusCover.top,
    focusCover.right,
    focusCover.bottom,
    focusCover.left,
    width,
    height,
  ].join(":");
  const selectedNodeId =
    selection !== null && (characters.has(selection.id) || clusters.has(selection.id))
      ? selection.id
      : null;

  useEffect(() => {
    if (!initialized) return;
    const previous = lastFrame.current;
    const next = { frameKey, sceneKey, selectedNodeId };
    lastFrame.current = next;
    if (previous === null || !isRevealDue({ next, previous })) return;
    if (selectedNodeId === null) {
      const isFrameChanged = previous.frameKey !== frameKey;
      const isFocusPending = focusRequest !== null && handled.current !== focusRequest.nonce;
      if (!isFrameChanged || isFocusPending || !isPaneMeasured(store.getState())) return;
      const framed =
        cameraStateRef.current.mode === "auto"
          ? camera.start(focusCover)
          : camera.keepInView({ cover: focusCover, viewport: flow.getViewport() });
      if (framed !== null) onCameraChange(framed);
      return;
    }
    const isAwaitingFocus =
      focusRequest !== null &&
      handled.current !== focusRequest.nonce &&
      focusRequest.ids.includes(selectedNodeId);
    if (isAwaitingFocus) return;
    const revealed = camera.reveal({ cover: focusCover, id: selectedNodeId });
    if (revealed === null) return;
    cameraStateRef.current = { mode: "manual", target: null };
    onCameraChange(revealed);
  }, [
    camera,
    cameraStateRef,
    flow,
    focusCover,
    focusRequest,
    frameKey,
    initialized,
    onCameraChange,
    sceneKey,
    selectedNodeId,
    store,
  ]);

  useEffect(() => {
    const previous = layoutCheck.current;
    if (previous === null || previous.sceneKey !== sceneKey) {
      layoutCheck.current = { isPending: false, layoutKey, sceneKey };
      return;
    }
    const isPending = previous.isPending || previous.layoutKey !== layoutKey;
    layoutCheck.current = { isPending, layoutKey, sceneKey };
    if (!isPending || !initialized || !store.getState().nodesInitialized) return;
    layoutCheck.current = { isPending: false, layoutKey, sceneKey };
    if (focusRequest !== null && handled.current !== focusRequest.nonce) return;
    const framed =
      cameraStateRef.current.mode === "auto"
        ? camera.start(focusCover)
        : camera.keepInView({ cover: focusCover, viewport: flow.getViewport() });
    if (framed !== null) onCameraChange(framed);
  }, [
    camera,
    cameraStateRef,
    flow,
    focusCover,
    focusRequest,
    initialized,
    layoutKey,
    onCameraChange,
    sceneKey,
    store,
  ]);

  useEffect(() => {
    if (focusRequest === null || handled.current === focusRequest.nonce) return;
    const { nonce } = focusRequest;
    const hasRelaid = settling.current?.nonce === nonce && settling.current.hasRelaid;
    if (!initialized) {
      settling.current = { hasRelaid: true, nonce };
      return;
    }
    settling.current = { hasRelaid, nonce };
    if (!focusRequest.ids.some((id) => characters.has(id) || clusters.has(id))) {
      if (hasRelaid) handled.current = nonce;
      return;
    }
    const frame = requestAnimationFrame(() => {
      const center = toMeasuredCenter({
        ids: new Set(focusRequest.ids),
        nodes: store.getState().nodeLookup.values(),
      });
      if (center === null) return;
      const { height: paneHeight, width: paneWidth } = store.getState();
      const area = toGraphNetworkArea({ cover: focusCover, height: paneHeight, width: paneWidth });
      const zoom = Math.min(Math.max(flow.getZoom(), NETWORK_FOCUS.zoom), NETWORK_FOCUS.maxZoom);
      void flow.setViewport(
        {
          x: area.x + area.width / 2 - center.x * zoom,
          y: area.y + area.height / 2 - center.y * zoom,
          zoom,
        },
        { duration: prefersReducedMotion ? 0 : NETWORK_FOCUS.durationMs },
      );
      handled.current = nonce;
      cameraStateRef.current = { mode: "manual", target: null };
    });
    return () => cancelAnimationFrame(frame);
  }, [
    cameraStateRef,
    characters,
    clusters,
    flow,
    focusCover,
    focusRequest,
    initialized,
    prefersReducedMotion,
    store,
  ]);

  return null;
}

function isPaneMeasured({
  domNode,
  height,
  width,
}: {
  domNode: Nullable<HTMLDivElement>;
  height: number;
  width: number;
}): boolean {
  return domNode === null || (domNode.offsetWidth === width && domNode.offsetHeight === height);
}

function isRevealDue({
  next,
  previous,
}: {
  next: NetworkRevealFrame;
  previous: NetworkRevealFrame;
}): boolean {
  if (previous.sceneKey !== next.sceneKey) return false;
  return previous.frameKey !== next.frameKey || previous.selectedNodeId !== next.selectedNodeId;
}

function toMeasuredCenter({
  ids,
  nodes,
}: {
  ids: ReadonlySet<string>;
  nodes: Iterable<InternalNode<GraphSceneFlowNode>>;
}): Nullable<{ x: number; y: number }> {
  const bounds = { maxX: -Infinity, maxY: -Infinity, minX: Infinity, minY: Infinity };
  let found = 0;
  for (const node of nodes) {
    if (!ids.has(node.id)) continue;
    const { height, width } = node.measured;
    if (height === undefined || width === undefined) return null;
    const { x, y } = node.internals.positionAbsolute;
    bounds.minX = Math.min(bounds.minX, x);
    bounds.minY = Math.min(bounds.minY, y);
    bounds.maxX = Math.max(bounds.maxX, x + width);
    bounds.maxY = Math.max(bounds.maxY, y + height);
    found += 1;
  }
  if (found === 0) return null;
  return { x: (bounds.minX + bounds.maxX) / 2, y: (bounds.minY + bounds.maxY) / 2 };
}
