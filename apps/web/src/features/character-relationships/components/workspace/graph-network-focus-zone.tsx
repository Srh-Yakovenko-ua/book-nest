"use client";

import { useNodes, useViewport } from "@xyflow/react";

import type { GraphSceneFlowNode } from "./graph-scene-context";

import { toNetworkMemberZone } from "../../model/workspace/graph-network-layout";
import { useGraphScene } from "./graph-scene-context";

const NETWORK_FOCUS_ZONE = {
  radius: 32,
  strokeWidth: 1.5,
} as const;

export function GraphNetworkFocusZone() {
  const { characters } = useGraphScene();
  const nodes = useNodes<GraphSceneFlowNode>();
  const { x, y, zoom } = useViewport();
  const zone = toNetworkMemberZone(
    nodes.flatMap((node) => (characters.has(node.id) ? [node.position] : [])),
  );
  if (zone === null) return null;

  return (
    <svg aria-hidden className="pointer-events-none absolute inset-0 z-0 size-full">
      <rect
        className="fill-accent/20 stroke-accent-border"
        height={(zone.maxY - zone.minY) * zoom}
        rx={NETWORK_FOCUS_ZONE.radius * zoom}
        strokeWidth={NETWORK_FOCUS_ZONE.strokeWidth}
        width={(zone.maxX - zone.minX) * zoom}
        x={zone.minX * zoom + x}
        y={zone.minY * zoom + y}
      />
    </svg>
  );
}
