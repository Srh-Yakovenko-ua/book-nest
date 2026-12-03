"use client";

import type { Nullable } from "@app/shared";

import { useReactFlow } from "@xyflow/react";
import { useEffect, useRef } from "react";

import type { RelationshipGraphPoint } from "../../model/relationship-graph-layout";
import type { GraphSceneFlowEdge, GraphSceneFlowNode } from "./graph-scene-context";

export function GraphGenealogyCameraAnchor({ shift }: { shift: Nullable<RelationshipGraphPoint> }) {
  const flow = useReactFlow<GraphSceneFlowNode, GraphSceneFlowEdge>();
  const applied = useRef<Nullable<RelationshipGraphPoint>>(null);

  useEffect(() => {
    if (shift === null || applied.current === shift) return;
    applied.current = shift;
    const { x, y, zoom } = flow.getViewport();
    void flow.setViewport({ x: x - shift.x * zoom, y: y - shift.y * zoom, zoom });
  }, [flow, shift]);

  return null;
}

export function toGenealogyAnchorShift({
  anchorIds,
  next,
  previous,
}: {
  anchorIds: readonly Nullable<string>[];
  next: readonly GraphSceneFlowNode[];
  previous: readonly GraphSceneFlowNode[];
}): Nullable<RelationshipGraphPoint> {
  for (const anchorId of anchorIds) {
    const before = previous.find((node) => node.id === anchorId)?.position;
    const after = next.find((node) => node.id === anchorId)?.position;
    if (before === undefined || after === undefined) continue;
    if (before.x === after.x && before.y === after.y) return null;
    return { x: after.x - before.x, y: after.y - before.y };
  }
  return null;
}
