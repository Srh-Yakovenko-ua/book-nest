"use client";

import type { CharacterGraphView, CharacterGraphViewport, Nullable } from "@app/shared";

import { useState } from "react";

import type { RelationshipGraphCanvasProps } from "./relationship-graph-canvas";

import { RelationshipGraphCanvasLazy } from "./relationship-graph-canvas-lazy";

export type RelationshipGraphCameraScopeProps = Pick<
  RelationshipGraphCanvasProps,
  "graph" | "savedLayout"
> & {
  canvas: Omit<
    RelationshipGraphCanvasProps,
    "graph" | "initialViewport" | "onCameraChange" | "savedLayout"
  >;
  shownCriteriaKey: Nullable<string>;
};

type RelationshipGraphCamera = {
  nodeSignature: string;
  shownCriteriaKey: Nullable<string>;
  viewport: Nullable<CharacterGraphViewport>;
};

export function RelationshipGraphCameraScope({
  canvas,
  graph,
  savedLayout,
  shownCriteriaKey,
}: RelationshipGraphCameraScopeProps) {
  const nodeSignature = graphNodeSignature(graph);
  const [camera, setCamera] = useState<RelationshipGraphCamera>({
    nodeSignature,
    shownCriteriaKey,
    viewport: null,
  });

  if (camera.nodeSignature !== nodeSignature || camera.shownCriteriaKey !== shownCriteriaKey) {
    const isCriteriaRemount =
      camera.nodeSignature !== nodeSignature && camera.shownCriteriaKey !== shownCriteriaKey;
    setCamera({
      nodeSignature,
      shownCriteriaKey,
      viewport: isCriteriaRemount ? null : camera.viewport,
    });
  }

  return (
    <RelationshipGraphCanvasLazy
      {...canvas}
      graph={graph}
      initialViewport={camera.viewport}
      key={nodeSignature}
      onCameraChange={(viewport) => setCamera((current) => ({ ...current, viewport }))}
      savedLayout={savedLayout}
    />
  );
}

function graphNodeSignature(graph: CharacterGraphView): string {
  return graph.nodes.map((node) => node.id).join(" ");
}
