"use client";

import { useStore } from "@xyflow/react";

const REACT_FLOW_NODE_DESCRIPTION = { idPrefix: "react-flow__node-desc" } as const;

export function useGraphNodeDescriptionId(): string {
  const rfId = useStore((state) => state.rfId);
  return `${REACT_FLOW_NODE_DESCRIPTION.idPrefix}-${rfId}`;
}
